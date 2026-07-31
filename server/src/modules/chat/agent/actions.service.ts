import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogRepo } from '../repos/catalog.repo';
import { OrderRepo } from '../repos/order.repo';
import { DecisionArgs } from './decider.service';
import {
  Action,
  Candidate,
  CartLine,
  ConversationState,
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

export interface ActionResult {
  state: ConversationState;
  view: View;
  /** Hint for the narrator when the outcome differs from the request. */
  note?: string;
  logIds?: string[];
}

type Handler = (ctx: ActionContext) => Promise<ActionResult>;

const textView: View = { type: 'text', food: null, order: null };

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
  ) {}

  execute(action: Action, ctx: ActionContext): Promise<ActionResult> {
    return this.handlers[action](ctx);
  }

  private num(key: string, fallback: number): number {
    return this.config.get<number>(key) ?? fallback;
  }

  private async search(ctx: ActionContext): Promise<ActionResult> {
    const limit = this.num('chat.candidateLimit', 10);
    const query = ctx.args.query ?? ctx.state.query ?? undefined;
    const terms = searchTerms(query);
    // Three tries, each one looser: what they asked for minus what they have
    // already seen → same words, repeats allowed → anything at all. Without
    // the first two a re-search just re-serves the dish they just refused.
    const candidates =
      (await this.pick(ctx, limit, terms, ctx.state.shown, query)) ??
      (await this.pick(ctx, limit, terms, [], query)) ??
      (await this.pick(ctx, limit, [], ctx.state.shown, query)) ??
      (await this.catalog.rank(ctx.userId, limit, { query }));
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
      shown: this.mergeShown(ctx.state.shown, candidates),
      skips: 0,
    };
    return { state, view: this.foodView(state), logIds };
  }

  private async pick(
    ctx: ActionContext,
    limit: number,
    terms: string[],
    exclude: string[],
    query?: string,
  ): Promise<Candidate[] | null> {
    const found = await this.catalog.rank(ctx.userId, limit, {
      terms,
      exclude,
      query,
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

    // Three refusals in a row means the query missed, not that the pool is
    // short. Asking one question is cheaper than paging through a search that
    // was already wrong.
    const skips = ctx.state.skips + 1;
    if (skips >= this.num('chat.maxSkips', 3)) {
      return {
        state: { ...ctx.state, skips: 0 },
        view: textView,
        note: 'too_many_skips',
      };
    }

    if (ctx.state.cursor + 1 < ctx.state.candidates.length) {
      const state: ConversationState = {
        ...ctx.state,
        phase: 'VIEWING_RECOMMENDATION',
        cursor: ctx.state.cursor + 1,
        skips,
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
      { exclude: [...known], query: ctx.state.query ?? undefined },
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
      shown: this.mergeShown(ctx.state.shown, fresh),
      skips,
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
      ? ((await this.catalog.findByName(ctx.args.item)) ??
        currentCandidate(ctx.state))
      : currentCandidate(ctx.state);
    if (!target) {
      return { state: ctx.state, view: textView, note: 'nothing_shown' };
    }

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
      skips: 0,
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
    if (!ctx.state.cart.length) {
      return { state: ctx.state, view: textView, note: 'empty_cart' };
    }
    const money = this.money(ctx.state.cart);
    const eta = this.eta();
    const orderId = await this.orders.create({
      userId: ctx.userId,
      restaurantId: ctx.state.restaurant_id,
      cart: ctx.state.cart,
      money,
      estimatedDelivery: eta,
    });
    for (const line of ctx.state.cart) {
      await this.catalog.setOutcome(ctx.userId, line.menu_item_id, 'ordered');
    }
    const view: View = {
      type: 'order_confirmation',
      food: null,
      order: toOrderView(ctx.state.cart, money, orderId, 'placed', eta),
    };
    const state: ConversationState = {
      ...ctx.state,
      phase: 'ORDER_COMPLETED',
      cart: [],
      restaurant_id: null,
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

  private mergeShown(shown: string[], candidates: Candidate[]): string[] {
    return [
      ...new Set([...shown, ...candidates.map((c) => c.menu_item_id)]),
    ].slice(-50);
  }

  private money(cart: CartLine[]) {
    return priceCart(
      cart,
      this.num('chat.taxRate', 0.1),
      this.num('chat.deliveryFee', 2.99),
    );
  }

  private foodView(state: ConversationState): View {
    const shown = currentCandidate(state);
    if (!shown) return textView;
    return { type: 'food_card', food: toFoodView(shown), order: null };
  }

  private eta(): Date {
    return new Date(Date.now() + this.num('chat.etaMinutes', 35) * 60_000);
  }

  private orderView(state: ConversationState, status: string): View {
    return {
      type: 'order_details',
      food: null,
      order: toOrderView(
        state.cart,
        this.money(state.cart),
        state.order_id ?? 'draft',
        status,
        this.eta(),
      ),
    };
  }
}
