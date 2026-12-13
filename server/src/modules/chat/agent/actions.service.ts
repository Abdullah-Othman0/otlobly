import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogRepo } from '../repos/catalog.repo';
import { DeliveryRepo } from '../repos/delivery.repo';
import { OrderRepo } from '../repos/order.repo';
import { DecisionArgs } from './decider.service';
import {
  Action,
  Candidate,
  CartLine,
  ConversationState,
  Quote,
  View,
  currentCandidate,
  priceCart,
  toFoodView,
  toOrderView,
} from './state';

export interface ActionContext {
  userId: string;
  state: ConversationState;
  args: DecisionArgs;
}

/** Something the app must collect before the conversation can go on. */
export type Prompt = 'delivery_details';

export interface ActionResult {
  state: ConversationState;
  view: View;
  /** Hint for the narrator when the outcome differs from the request. */
  note?: string;
  prompt?: Prompt;
  logIds?: string[];
}

type Handler = (ctx: ActionContext) => Promise<ActionResult>;

const textView: View = { type: 'text', food: null, order: null };

/** Pin more than this far from the phone's own GPS fix gets flagged. */
const PIN_GAP_FLAG_M = 1000;

// The customer types sentences ("عايز حاجة حراق", "I want something spicy"),
// the catalog stores words. Fillers would match dish names by accident, so
// they go — what is left is matched with OR, not AND.
const STOP_WORDS = new Set([
  'and',
  'any',
  'eat',
  'else',
  'food',
  'for',
  'get',
  'give',
  'have',
  'like',
  'me',
  'more',
  'not',
  'now',
  'one',
  'other',
  'please',
  'some',
  'something',
  'the',
  'want',
  'with',
  'you',
  'عايز',
  'عاوز',
  'عايزة',
  'حاجة',
  'حاجه',
  'شيء',
  'اكل',
  'أكل',
  'ياكل',
  'تاني',
  'تانية',
  'غير',
  'ممكن',
  'ابغى',
  'اريد',
  'أريد',
]);

export const searchTerms = (query?: string): string[] =>
  [
    ...new Set(
      (query ?? '')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length > 2 && !STOP_WORDS.has(w)),
    ),
  ].slice(0, 6);

const sameCart = (a: CartLine[], b: CartLine[]): boolean =>
  a.length === b.length &&
  a.every(
    (l, i) =>
      l.menu_item_id === b[i].menu_item_id &&
      l.price === b[i].price &&
      l.qty === b[i].qty,
  );

const toCartLine = (c: Candidate, qty: number): CartLine => ({
  menu_item_id: c.menu_item_id,
  name: c.name,
  price: c.price,
  qty,
  image_url: c.image_url,
  category: c.category,
});

// Every action is a pure-ish transition: state in, state + view out. The LLM
// picks the name; nothing here trusts it blindly — an action that does not fit
// the state degrades to something that does.
@Injectable()
export class ActionsService {
  private readonly handlers: Record<Action, Handler> = {
    SEARCH_FOOD: (ctx) => this.search(ctx),
    SHOW_NEXT_RECOMMENDATION: (ctx) => this.next(ctx),
    SHOW_PREVIOUS_RECOMMENDATION: (ctx) => this.previous(ctx),
    SHOW_DETAILS: (ctx) => this.details(ctx),
    ADD_ITEM: (ctx) => this.addItem(ctx),
    REMOVE_ITEM: (ctx) => this.removeItem(ctx),
    UPDATE_ITEM: (ctx) => this.updateItem(ctx),
    REVIEW_ORDER: (ctx) => this.reviewOrder(ctx),
    CONFIRM_ORDER: (ctx) => this.confirmOrder(ctx),
    CANCEL_ORDER: (ctx) => this.cancelOrder(ctx),
    SAVE_PREFERENCE: (ctx) => this.acknowledge(ctx, 'saved'),
    ASK_CLARIFICATION: (ctx) => this.acknowledge(ctx),
    NO_ACTION: (ctx) => this.acknowledge(ctx),
  };

  constructor(
    private readonly config: ConfigService,
    private readonly catalog: CatalogRepo,
    private readonly orders: OrderRepo,
    private readonly delivery: DeliveryRepo,
  ) {}

  execute(action: Action, ctx: ActionContext): Promise<ActionResult> {
    return this.handlers[action](ctx);
  }

  private num(key: string, fallback: number): number {
    return this.config.get<number>(key) ?? fallback;
  }

  private async search(ctx: ActionContext): Promise<ActionResult> {
    // "No results" must never hide "we can't deliver to you".
    const coverage = await this.delivery.coverage(ctx.userId);
    if (coverage === 'missing') {
      return {
        state: ctx.state,
        view: textView,
        note: 'need_location',
        prompt: 'delivery_details',
      };
    }
    if (coverage !== 'ok') {
      return { state: ctx.state, view: textView, note: coverage };
    }

    const limit = this.num('chat.candidateLimit', 10);
    const terms = searchTerms(ctx.args.query);
    // Three tries, each one looser: what they asked for minus what they have
    // already seen → same words, repeats allowed → anything at all. Without
    // the first two a re-search just re-serves the dish they just refused.
    const matched =
      (await this.pick(ctx, limit, terms, ctx.state.shown)) ??
      (await this.pick(ctx, limit, terms, []));
    const candidates =
      matched ??
      (await this.pick(ctx, limit, [], ctx.state.shown)) ??
      (await this.catalog.rank(ctx.userId, limit));
    // They named a food and nothing nearby has it: the card is a stand-in,
    // and the reply must say so instead of passing it off as what they asked.
    const noMatch = terms.length > 0 && !matched;
    if (!candidates.length) {
      return {
        state: { ...ctx.state, phase: 'IDLE', candidates: [], cursor: 0 },
        view: textView,
        note: 'no_results',
      };
    }
    const logIds = await this.catalog.logRecommendations(
      ctx.userId,
      candidates.slice(0, 3),
    );
    const state: ConversationState = {
      ...ctx.state,
      phase: 'VIEWING_RECOMMENDATION',
      query: ctx.args.query ?? ctx.state.query,
      candidates,
      cursor: 0,
      // Only the dish on screen counts as seen; the other fetched candidates
      // were never displayed and must stay findable by a later search.
      shown: this.mergeShown(ctx.state.shown, candidates.slice(0, 1)),
    };
    return {
      state,
      view: this.foodView(state),
      logIds,
      note: noMatch ? 'no_match' : undefined,
    };
  }

  private async pick(
    ctx: ActionContext,
    limit: number,
    terms: string[],
    exclude: string[],
  ): Promise<Candidate[] | null> {
    const found = await this.catalog.rank(ctx.userId, limit, {
      terms,
      exclude,
    });
    return found.length ? found : null;
  }

  private async next(ctx: ActionContext): Promise<ActionResult> {
    if (!ctx.state.candidates.length) return this.search(ctx);

    const leaving = currentCandidate(ctx.state);
    if (leaving) {
      await this.catalog.setOutcome(
        ctx.userId,
        leaving.menu_item_id,
        'rejected',
      );
    }

    if (ctx.state.cursor + 1 < ctx.state.candidates.length) {
      const state: ConversationState = {
        ...ctx.state,
        phase: 'VIEWING_RECOMMENDATION',
        cursor: ctx.state.cursor + 1,
        shown: this.mergeShown(ctx.state.shown, [
          ctx.state.candidates[ctx.state.cursor + 1],
        ]),
      };
      return { state, view: this.foodView(state) };
    }

    // Ran off the end: pull a wider slice and keep only dishes not shown yet.
    const known = new Set([
      ...ctx.state.shown,
      ...ctx.state.candidates.map((c) => c.menu_item_id),
    ]);
    const wider = await this.catalog.rank(
      ctx.userId,
      this.num('chat.candidateLimit', 10) * 3,
      { exclude: [...known] },
    );
    const fresh = wider.filter((c) => !known.has(c.menu_item_id));
    if (!fresh.length) {
      // Re-sending the card they just rejected is exactly what reads as "it
      // isn't listening" — say there is nothing left and show no card.
      return { state: ctx.state, view: textView, note: 'exhausted' };
    }
    const candidates = [...ctx.state.candidates, ...fresh];
    const logIds = await this.catalog.logRecommendations(
      ctx.userId,
      fresh.slice(0, 1),
    );
    const state: ConversationState = {
      ...ctx.state,
      phase: 'VIEWING_RECOMMENDATION',
      candidates,
      cursor: ctx.state.cursor + 1,
      shown: this.mergeShown(ctx.state.shown, fresh.slice(0, 1)),
    };
    return { state, view: this.foodView(state), logIds };
  }

  private previous(ctx: ActionContext): Promise<ActionResult> {
    if (!ctx.state.candidates.length) return this.search(ctx);
    if (ctx.state.cursor === 0) {
      return Promise.resolve({
        state: ctx.state,
        view: this.foodView(ctx.state),
        note: 'at_start',
      });
    }
    const state: ConversationState = {
      ...ctx.state,
      phase: 'VIEWING_RECOMMENDATION',
      cursor: ctx.state.cursor - 1,
    };
    return Promise.resolve({ state, view: this.foodView(state) });
  }

  private details(ctx: ActionContext): Promise<ActionResult> {
    const shown = currentCandidate(ctx.state);
    if (!shown) return this.search(ctx);
    return Promise.resolve({
      state: ctx.state,
      view: this.foodView(ctx.state),
    });
  }

  private async addItem(ctx: ActionContext): Promise<ActionResult> {
    const target = ctx.args.item
      ? ((await this.catalog.findByName(ctx.userId, ctx.args.item)) ??
        currentCandidate(ctx.state))
      : currentCandidate(ctx.state);
    if (!target) {
      return { state: ctx.state, view: textView, note: 'nothing_shown' };
    }

    // A dish found by name, or a card left over from before the customer
    // moved their pin, may not be deliverable any more.
    const quote = await this.delivery.quote(ctx.userId, target.restaurant_id);
    const blocked = this.blocked(ctx.state, quote);
    if (blocked) return blocked;

    const qty = Math.min(Math.max(ctx.args.qty ?? 1, 1), 20);
    // One order, one restaurant (orders.restaurant_id). Switching kitchens
    // replaces the draft instead of silently mixing them.
    const switched =
      ctx.state.cart.length > 0 &&
      ctx.state.restaurant_id !== null &&
      ctx.state.restaurant_id !== target.restaurant_id;
    const base = switched ? [] : ctx.state.cart;

    const existing = base.find((l) => l.menu_item_id === target.menu_item_id);
    const cart = existing
      ? base.map((l) =>
          l.menu_item_id === target.menu_item_id
            ? { ...l, qty: l.qty + qty }
            : l,
        )
      : [...base, toCartLine(target, qty)];

    await this.catalog.setOutcome(ctx.userId, target.menu_item_id, 'opened');

    const state: ConversationState = {
      ...ctx.state,
      phase: 'BUILDING_ORDER',
      cart,
      restaurant_id: target.restaurant_id,
      quote,
    };
    return {
      state,
      view: this.orderView(state, 'draft'),
      note: switched ? 'switched_restaurant' : undefined,
    };
  }

  private removeItem(ctx: ActionContext): Promise<ActionResult> {
    if (!ctx.state.cart.length) {
      return Promise.resolve({
        state: ctx.state,
        view: textView,
        note: 'empty_cart',
      });
    }
    const wanted = ctx.args.item?.toLowerCase();
    const victim = wanted
      ? (ctx.state.cart.find((l) => l.name.toLowerCase().includes(wanted)) ??
        ctx.state.cart[ctx.state.cart.length - 1])
      : ctx.state.cart[ctx.state.cart.length - 1];
    const cart = ctx.state.cart.filter(
      (l) => l.menu_item_id !== victim.menu_item_id,
    );
    return Promise.resolve(this.afterCartEdit(ctx.state, cart, 'removed'));
  }

  private updateItem(ctx: ActionContext): Promise<ActionResult> {
    if (!ctx.state.cart.length) {
      return Promise.resolve({
        state: ctx.state,
        view: textView,
        note: 'empty_cart',
      });
    }
    const wanted = ctx.args.item?.toLowerCase();
    const qty = Math.min(Math.max(ctx.args.qty ?? 1, 0), 20);
    const cart = ctx.state.cart
      .map((l) =>
        !wanted || l.name.toLowerCase().includes(wanted) ? { ...l, qty } : l,
      )
      .filter((l) => l.qty > 0);
    return Promise.resolve(this.afterCartEdit(ctx.state, cart, 'updated'));
  }

  private afterCartEdit(
    previous: ConversationState,
    cart: CartLine[],
    note: string,
  ): ActionResult {
    if (!cart.length) {
      const state: ConversationState = {
        ...previous,
        cart: [],
        restaurant_id: null,
        quote: null,
        phase: previous.candidates.length ? 'VIEWING_RECOMMENDATION' : 'IDLE',
      };
      return { state, view: textView, note: 'cart_emptied' };
    }
    const state: ConversationState = {
      ...previous,
      cart,
      phase: 'BUILDING_ORDER',
    };
    return { state, view: this.orderView(state, 'draft'), note };
  }

  private reviewOrder(ctx: ActionContext): Promise<ActionResult> {
    if (!ctx.state.cart.length) {
      return Promise.resolve({
        state: ctx.state,
        view: textView,
        note: 'empty_cart',
      });
    }
    const state: ConversationState = {
      ...ctx.state,
      phase: 'CONFIRMING_ORDER',
    };
    return Promise.resolve({ state, view: this.orderView(state, 'draft') });
  }

  private async confirmOrder(ctx: ActionContext): Promise<ActionResult> {
    if (!ctx.state.cart.length || !ctx.state.restaurant_id) {
      return { state: ctx.state, view: textView, note: 'empty_cart' };
    }

    const profile = await this.delivery.profile(ctx.userId);
    if (!profile.has_location || !profile.phone || !profile.address_line) {
      return {
        state: ctx.state,
        view: this.orderView(ctx.state, 'draft'),
        note: 'need_details',
        prompt: 'delivery_details',
      };
    }

    // Re-quote: the pin, the kitchen's hours or its fee may have changed
    // since the draft was shown.
    const quote = await this.delivery.quote(
      ctx.userId,
      ctx.state.restaurant_id,
    );
    const blocked = this.blocked(ctx.state, quote);
    if (blocked || !quote) return blocked ?? this.unreachable(ctx.state);

    // Re-price from the menu: a stale or tampered cart must not set the price.
    const cart = await this.repriced(ctx.state.cart, ctx.state.restaurant_id);
    if (!cart.length) {
      return {
        state: { ...ctx.state, cart: [], restaurant_id: null, quote: null },
        view: textView,
        note: 'cart_emptied',
      };
    }
    const fresh: ConversationState = { ...ctx.state, cart, quote };
    if (!sameCart(cart, ctx.state.cart)) {
      return {
        state: fresh,
        view: this.orderView(fresh, 'draft'),
        note: 'cart_changed',
      };
    }
    const money = this.money(fresh);
    if (money.subtotal < quote.min_order) {
      return {
        state: fresh,
        view: this.orderView(fresh, 'draft'),
        note: 'below_minimum',
      };
    }

    const flags: string[] = [];
    if (profile.gps_gap_m !== null && profile.gps_gap_m > PIN_GAP_FLAG_M) {
      flags.push('pin_far_from_gps');
    }
    if (profile.mocked) flags.push('mock_location');
    if (profile.prior_orders === 0) flags.push('first_order');

    const eta = this.eta(quote);
    const orderId = await this.orders.create({
      userId: ctx.userId,
      restaurantId: ctx.state.restaurant_id,
      cart: ctx.state.cart,
      money,
      estimatedDelivery: eta,
      distanceKm: quote.distance_km,
      flags,
    });
    for (const line of ctx.state.cart) {
      await this.catalog.setOutcome(ctx.userId, line.menu_item_id, 'ordered');
    }
    const view: View = {
      type: 'order_confirmation',
      food: null,
      order: toOrderView(
        ctx.state.cart,
        money,
        orderId,
        'placed',
        eta,
        quote.min_order,
      ),
    };
    const state: ConversationState = {
      ...ctx.state,
      phase: 'ORDER_COMPLETED',
      cart: [],
      restaurant_id: null,
      quote: null,
      order_id: orderId,
      candidates: [],
      cursor: 0,
    };
    return { state, view };
  }

  private cancelOrder(ctx: ActionContext): Promise<ActionResult> {
    const state: ConversationState = {
      ...ctx.state,
      cart: [],
      restaurant_id: null,
      quote: null,
      phase: ctx.state.candidates.length ? 'VIEWING_RECOMMENDATION' : 'IDLE',
    };
    return Promise.resolve({ state, view: textView, note: 'cancelled' });
  }

  private acknowledge(
    ctx: ActionContext,
    note?: string,
  ): Promise<ActionResult> {
    return Promise.resolve({ state: ctx.state, view: textView, note });
  }

  /** Cart lines rebuilt from menu_items: unavailable dishes and dishes from
   *  another kitchen drop out, prices and names come from the DB. */
  private async repriced(
    cart: CartLine[],
    restaurantId: string,
  ): Promise<CartLine[]> {
    const menu = new Map(
      (await this.catalog.menuLines(cart.map((l) => l.menu_item_id)))
        .filter((m) => m.restaurant_id === restaurantId)
        .map((m) => [m.id, m]),
    );
    return cart.flatMap((line) => {
      const m = menu.get(line.menu_item_id);
      if (!m) return [];
      const qty = Math.min(Math.max(Math.floor(Number(line.qty)) || 1, 1), 20);
      return [{ ...line, name: m.name, price: m.price, qty }];
    });
  }

  /** Why this kitchen can't take the order right now, or null if it can. */
  private blocked(
    state: ConversationState,
    quote: Quote | null,
  ): ActionResult | null {
    if (!quote) return this.unreachable(state);
    if (!quote.in_range) {
      return { state, view: textView, note: 'out_of_zone' };
    }
    if (!quote.open) {
      return { state, view: textView, note: 'restaurant_closed' };
    }
    return null;
  }

  // No quote means the customer has no pin yet (or the kitchen is gone).
  private unreachable(state: ConversationState): ActionResult {
    return {
      state,
      view: textView,
      note: 'need_location',
      prompt: 'delivery_details',
    };
  }

  private mergeShown(shown: string[], candidates: Candidate[]): string[] {
    return [
      ...new Set([...shown, ...candidates.map((c) => c.menu_item_id)]),
    ].slice(-50);
  }

  // Egyptian menu prices include VAT, so tax defaults to 0; the fee is the
  // kitchen's own.
  private money(state: ConversationState) {
    return priceCart(
      state.cart,
      this.num('chat.taxRate', 0),
      state.quote?.delivery_fee ?? 0,
    );
  }

  private foodView(state: ConversationState): View {
    const shown = currentCandidate(state);
    if (!shown) return textView;
    return { type: 'food_card', food: toFoodView(shown), order: null };
  }

  private eta(quote: Quote | null): Date {
    return new Date(Date.now() + (quote?.eta_minutes ?? 45) * 60_000);
  }

  private orderView(state: ConversationState, status: string): View {
    return {
      type: 'order_details',
      food: null,
      order: toOrderView(
        state.cart,
        this.money(state),
        state.order_id ?? 'draft',
        status,
        this.eta(state.quote),
        state.quote?.min_order ?? 0,
      ),
    };
  }
}
