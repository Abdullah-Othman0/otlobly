import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogRepo } from '../repos/catalog.repo';
import { DeliveryRepo } from '../repos/delivery.repo';
import { OrderRepo } from '../repos/order.repo';
import { DecisionArgs } from './decider.service';
import {
  STOP_WORDS,
  asksOffers,
  cuisineExclusions,
  cuisineLabel,
  dishRequest,
  eitherOr,
  readMood,
} from './mood';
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
  /** The customer pressed a button for this action instead of typing. */
  tapped?: boolean;
  /** The app's language; picks dish and restaurant names. */
  lang?: 'ar' | 'en';
  /** What they typed, when they typed it. */
  message?: string;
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
  /** With note all_closed: 'HH:MM' when the first kitchen opens. */
  opensAt?: string | null;
  /** Names and numbers the reply needs for this note. */
  detail?: NoteDetail;
}

/** What the narrator needs to explain an add that didn't simply happen. */
export interface NoteDetail {
  /** The dish they asked for, in their words or as found. */
  item?: string;
  /** Kitchen of that dish, and of the open order. */
  itemKitchen?: string;
  orderKitchen?: string;
  /** Over budget: the new total, their budget and the difference. */
  total?: number;
  budget?: number;
  over?: number;
  /** The size they asked for and the dish that went in instead. */
  sizeAsked?: string;
  /** A dish put in the cart before the one named, e.g. the burger on screen. */
  alsoAdded?: string;
  /** Dishes taken out when the order moved to another kitchen. */
  dropped?: string[];
  /** How many of the dish went in. */
  qty?: number;
  /** How many are eating. */
  people?: number;
  /** A size swap: the dish that went in instead of `item`. */
  to?: string;
  /** The sizes of `item` this kitchen has, with prices. */
  sizes?: string[];
  /** What they refused, in their words ("سوري"). */
  avoided?: string;
  /** How many the dish on screen feeds, from its name or description. */
  serves?: number;
  /** How many of it a crowd needs, and what they come to. */
  need?: number;
  planTotal?: number;
  /** A crowd that has not named a kind of food yet. */
  askKind?: boolean;
  /** "X ولا Y": the best of the second kind, next to the one on screen. */
  other?: {
    name: string;
    price: number;
    restaurant: string;
    serves?: number;
    need?: number;
    planTotal?: number;
  };
}

type Handler = (ctx: ActionContext) => Promise<ActionResult>;

const textView: View = { type: 'text', food: null, order: null };

/** Pin more than this far from the phone's own GPS fix gets flagged. */
const PIN_GAP_FLAG_M = 1000;

export const searchTerms = (query?: string): string[] =>
  [
    ...new Set(
      (query ?? '')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(
          (w) => w.length > 2 && !STOP_WORDS.has(w) && !/^\p{N}+$/u.test(w),
        ),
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

/** Enough of a candidate to hold a question about a line in the order. */
// "مش عايز سوري" / "بلاش سمك": words that rule something out. "حادق" also
// fills the avoid list (no desserts) but refuses nothing.
const REFUSAL =
  /(^|\s)(مش|مش عايز|بلاش|من غير|ماعدا|ما عدا|الا|إلا|ابعد|بعيد|no|not|without|don'?t|except|avoid)(\s|$)/i;

const lineCandidate = (
  l: CartLine,
  restaurantId: string | null,
): Candidate => ({
  menu_item_id: l.menu_item_id,
  restaurant_id: restaurantId ?? '',
  restaurant_name: '',
  name: l.name,
  description: '',
  image_url: l.image_url,
  price: l.price,
  category: l.category,
  tags: [],
  score: 0,
  reasons: {},
  distance_km: null,
  delivery_fee: 0,
});

// Every action is a pure-ish transition: state in, state + view out. The LLM
// picks the name; nothing here trusts it blindly — an action that does not fit
// the state degrades to something that does.
const COUNT_WORDS: Record<string, number> = {
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  eight: 8,
  ten: 10,
};

/** How many one dish feeds, from its own words: "(serves 4-5)", "for two".
 *  The upper end counts: a platter "for four to five" covers five. */
export function servesOf(
  c: Pick<Candidate, 'name' | 'description'>,
): number | null {
  const text = `${c.name} ${c.description ?? ''}`
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase();
  const digits = text.match(
    /(?:serves|feeds|تكفي|يكفي|تكفى|يكفى|لـ?)\s*(\d+)(?:\s*(?:-|–|to|ل)\s*(\d+))?/,
  );
  if (digits) {
    const n = Number(digits[2] ?? digits[1]);
    if (n >= 1 && n <= 30) return n;
  }
  const words = text.match(
    /\bfor (two|three|four|five|six|eight|ten)(?: to (two|three|four|five|six|eight|ten))?\b/,
  );
  if (words) return COUNT_WORDS[words[2] ?? words[1]] ?? null;
  if (/لفردين|لشخصين|لاتنين|لإتنين|لاثنين/.test(text)) return 2;
  return null;
}

const SHARES = /sharing|family/i;

/** Dishes made to share first; among them, the one whose size fits the
 *  crowd best (fewest left over once enough are ordered). The rest keep
 *  their ranking. */
export function sortForGroup(
  found: Candidate[],
  people: number | null,
): Candidate[] {
  const fit = (c: Candidate): number => {
    if (!SHARES.test(c.tags.join(' '))) return 2;
    const serves = servesOf(c);
    if (people === null || serves === null) return serves === null ? 1 : 0;
    return 0;
  };
  // Fewest to order first (two platters beat four plates for two), then the
  // least left over.
  const units = (c: Candidate): number => {
    const serves = servesOf(c);
    if (people === null || serves === null) return 0;
    return Math.ceil(people / serves);
  };
  const waste = (c: Candidate): number => {
    const serves = servesOf(c);
    if (people === null || serves === null) return 0;
    return units(c) * serves - people;
  };
  return found
    .map((c, i) => ({ c, i }))
    .sort(
      (a, b) =>
        fit(a.c) - fit(b.c) ||
        units(a.c) - units(b.c) ||
        waste(a.c) - waste(b.c) ||
        a.i - b.i,
    )
    .map(({ c }) => c);
}

const HANDOVER =
  /انت|إنت|انتا|اي حاجة|أي حاجة|اي حاجه|أي حاجه|ذوقك|مش فارق|اختارلي|anything|whatever|you pick|surprise|up to you/i;

@Injectable()
export class ActionsService {
  private readonly handlers: Record<Action, Handler> = {
    // A tapped search is an explicit "show me": no mood question first.
    SEARCH_FOOD: (ctx) => this.search(ctx, !ctx.tapped),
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
    // Vague with nothing on screen ("جعان"): ask about the mood once.
    ASK_CLARIFICATION: async (ctx) => {
      // "افهم أنا عايز إيه الأول": they asked for the question, so ask it
      // even after a dish was shown.
      if (ctx.args.ask) {
        const stop = await this.coverageStop(ctx);
        if (stop) return stop;
        return this.askMood(ctx);
      }
      if (ctx.state.candidates.length || ctx.state.cart.length) {
        return this.acknowledge(ctx);
      }
      // Asking about their mood is pointless while nobody can deliver.
      const stop = await this.coverageStop(ctx);
      if (stop) return stop;
      return ctx.state.mood_asked ? this.acknowledge(ctx) : this.askMood(ctx);
    },
    NO_ACTION: (ctx) => this.acknowledge(ctx),
  };

  constructor(
    private readonly config: ConfigService,
    private readonly catalog: CatalogRepo,
    private readonly orders: OrderRepo,
    private readonly delivery: DeliveryRepo,
  ) {}

  async execute(action: Action, ctx: ActionContext): Promise<ActionResult> {
    const pending = ctx.state.pending;
    // A question about one dish ("هتعدي الميزانية، متأكد؟") holds for one
    // turn: any other answer moves on and drops it.
    const next =
      pending && action !== 'ADD_ITEM'
        ? { ...ctx, state: { ...ctx.state, pending: null } }
        : ctx;
    const result = await this.handlers[action](next);
    if (ctx.args.decline && pending) {
      return {
        ...result,
        note: 'declined_add',
        detail: { item: pending.candidate.name },
      };
    }
    return result;
  }

  private num(key: string, fallback: number): number {
    return this.config.get<number>(key) ?? fallback;
  }

  /**
   * `ask`: a fresh request with nothing to go on ("اقترح", "جعان") gets one
   * short question about their mood before any dish. Fallbacks from "غيره" or
   * "تفاصيل" with nothing on screen skip it: they asked to see something.
   */
  private async search(ctx: ActionContext, ask = true): Promise<ActionResult> {
    // "No results" must never hide "we can't deliver to you".
    const stop = await this.coverageStop(ctx);
    if (stop) return stop;

    const mood = readMood(ctx.args.query, ctx.state.awaiting_mood);
    // The app has no offers or discounts yet. Say so; don't search for a dish
    // called "عروض".
    const offers = asksOffers(ctx.args.query ?? '');
    if (
      offers &&
      !mood.food.length &&
      !mood.cuisine.length &&
      mood.maxPrice === null
    ) {
      return { state: ctx.state, view: textView, note: 'no_offers' };
    }
    // "اقترح عليا" asks for a suggestion without saying what they feel like:
    // ask once. "انت اختار" / "أي حاجة" really hands the choice over.
    const onlyAnything =
      mood.anything &&
      !HANDOVER.test(ctx.args.query ?? '') &&
      !mood.include.length &&
      !mood.cuisine.length &&
      !mood.avoid.length &&
      mood.maxPrice === null &&
      !mood.cheaper;
    if (
      ask &&
      !ctx.state.mood_asked &&
      !mood.food.length &&
      (!mood.signal || onlyAnything || mood.hungryOnly)
    ) {
      return this.askMood(ctx);
    }

    // "سي فود ولا مشويات؟" shows the best of each, side by side. "احنا 8"
    // right after counts both again for that many.
    const peopleOnly =
      mood.people !== null && !mood.food.length && !mood.cuisine.length;
    const pair =
      eitherOr(ctx.args.query) ??
      (peopleOnly && !ctx.state.cart.length ? eitherOr(ctx.state.query) : null);
    if (pair) {
      const compared = await this.compare(ctx, pair, mood.people);
      if (compared) return compared;
    }
    // "السي فود" after "سي فود ولا مشويات؟": the one of the two they named,
    // counted for them, not a new search that skips it as already seen.
    const chosen = this.chosenSide(ctx, mood);
    if (chosen) return chosen;

    // "احنا 8" with the family platter on screen: count that platter, don't
    // look for another dish.
    const showing = currentCandidate(ctx.state);
    const showingServes =
      showing && SHARES.test(showing.tags.join(' ')) ? servesOf(showing) : null;
    if (
      showing &&
      showingServes !== null &&
      mood.people !== null &&
      !ctx.state.cart.length &&
      !mood.food.length &&
      !mood.cuisine.length &&
      !mood.avoid.length &&
      mood.maxPrice === null &&
      !mood.cheaper
    ) {
      const n = mood.people;
      const need =
        n > showingServes ? Math.min(Math.ceil(n / showingServes), 20) : 1;
      const state = { ...ctx.state, people: n, group: true };
      return {
        state,
        view: this.foodView(state),
        note: need > 1 ? 'group_plan' : 'group_fits',
        detail: {
          people: n,
          serves: showingServes,
          need,
          planTotal: need * showing.price,
        },
      };
    }

    // "مش عايز برجر" while a burger waits in the order takes it out of the
    // order too; the search below then shows something else.
    const prior = this.dropRefused(ctx.state, mood.avoid);
    const dropped = prior.cart.length < ctx.state.cart.length;

    // "مش عايز بيتزا" or "أرخص" right after "ايطالي" narrows that search; it
    // is not a new one. Without a food or cuisine of their own, the last
    // search's carries over.
    const refining =
      !mood.food.length &&
      !mood.cuisine.length &&
      (mood.avoid.length > 0 || mood.maxPrice !== null || mood.cheaper);
    const before = refining ? readMood(ctx.state.query) : null;
    const query =
      before && ctx.state.query
        ? `${ctx.state.query} ${ctx.args.query ?? ''}`.trim()
        : (ctx.args.query ?? ctx.state.query);

    // Refusals and budget last the whole session: "مش عايز سوشي" still holds
    // three "غيره" later. Naming a refused food again takes it back.
    const avoid = [...new Set([...ctx.state.avoid, ...mood.avoid])].filter(
      (w) => !mood.food.includes(w),
    );
    const shownPrice = currentCandidate(ctx.state)?.price ?? null;
    const cheaperThan =
      mood.cheaper && shownPrice !== null ? Math.floor(shownPrice) - 1 : null;
    // Their budget is what they pay in all, delivery included; "أرخص" only
    // caps the dish and is not a new budget.
    // "مش غالية" caps the dish, not the order, and is not remembered.
    const budget = mood.cheap
      ? ctx.state.max_price
      : (mood.maxPrice ?? ctx.state.max_price);
    const maxPrice =
      cheaperThan !== null && cheaperThan > 0
        ? cheaperThan
        : mood.cheap
          ? mood.maxPrice
          : null;

    const people = mood.people ?? ctx.state.people;
    // "عندي عزومة" then "سي فود": still a crowd, so the seafood is the platter.
    const group =
      mood.group || ctx.state.group || (people !== null && people >= 3);
    const asked = [
      ...mood.cuisine,
      ...mood.food,
      ...mood.include,
      ...(before ? [...before.cuisine, ...before.food, ...before.include] : []),
    ].filter((w) => !avoid.includes(w));
    // For a crowd that named a food, "sharing" only orders the results: as a
    // search word it would bring the hawawshi box to a seafood ask.
    const named = asked.filter((w) => w !== 'sharing');
    const terms = (group && named.length ? named : asked).slice(0, 30);
    // A family platter is a poor first guess for one person who named
    // nothing; it stays findable by name or for a group.
    const solo =
      !group &&
      !mood.food.length &&
      !/sharing/.test(mood.include.join(' ')) &&
      !(people !== null && people >= 2)
        ? ['sharing']
        : [];
    // A tray for five is never a first guess for one: "عايز سوشي" is a plate,
    // not the 40-piece platter. Named or asked for a group, it comes back.
    const notFamily =
      !group &&
      !/family|party|عائلي|عائليه|عائلية|عيلة|عيله|بارتي|بوكس|صينية|صينيه|حلة|حله/i.test(
        ctx.args.query ?? '',
      )
        ? ['family']
        : [];
    // "ايطالي" matches koshary through its pasta tag; the cuisine rules it out.
    const notCuisine = cuisineExclusions(
      `${ctx.args.query ?? ''} ${before ? (ctx.state.query ?? '') : ''}`,
    ).filter((w) => !mood.food.includes(w));
    // "أرخص" after a main means a cheaper meal, not a dessert or a drink.
    const shownCategory = currentCandidate(ctx.state)?.category ?? '';
    // "no pizza" after Italian is still a meal, not a tiramisu.
    const refusing =
      REFUSAL.test(ctx.args.query ?? '') && mood.avoid.length > 0;
    const sameKind =
      (cheaperThan !== null || (refusing && shownCategory !== '')) &&
      !/dessert|drink|side/i.test(shownCategory)
        ? ['dessert', 'drink', 'sides']
        : [];
    const filters = {
      avoid: [...avoid, ...solo, ...notFamily, ...sameKind, ...notCuisine],
      maxPrice,
      maxTotal: budget,
    };

    const baseLimit = this.num('chat.candidateLimit', 10);
    // A crowd looks wider, so the one platter of that kind is not cut off.
    const limit = group && terms.length ? Math.max(baseLimit, 60) : baseLimit;
    // Four tries, each one looser: what they asked for minus what they have
    // already seen → same words, repeats allowed → anything not seen → anything.
    // Refusals and budget hold on every try: a dish they said no to is worse
    // than "nothing fits".
    // A budget first counts delivery too; if nothing fits that way, the dish
    // alone may use it ("برجر تحت 150"), and adding it asks about the rest.
    const dishOnly =
      budget !== null
        ? {
            ...filters,
            maxTotal: null,
            maxPrice: Math.min(maxPrice ?? budget, budget),
          }
        : null;
    // "احنا 10" after the platter was shown: the same platter, now counted.
    const seen = group && mood.people !== null ? [] : ctx.state.shown;
    const matched =
      (await this.pick(ctx, limit, terms, seen, filters)) ??
      (await this.pick(ctx, limit, terms, [], filters)) ??
      (dishOnly && terms.length
        ? ((await this.pick(ctx, limit, terms, ctx.state.shown, dishOnly)) ??
          (await this.pick(ctx, limit, terms, [], dishOnly)))
        : null) ??
      // "بيتزا مش غالية" and no pizza is that cheap: the cheapest pizza.
      (mood.cheap && terms.length
        ? ((
            await this.pick(ctx, limit, terms, [], {
              ...filters,
              maxPrice: null,
            })
          )?.sort((a, b) => a.price - b.price) ?? null)
        : null);
    const remembered = {
      mood_asked: true,
      awaiting_mood: false,
      avoid,
      max_price: budget,
      people,
      group,
    };
    // They named a dish or a cuisine and nothing nearby has it: say so and
    // ask, instead of offering mac & cheese to someone who asked for Syrian.
    if (
      !matched &&
      !mood.anything &&
      (mood.food.length || mood.cuisine.length)
    ) {
      return {
        state: {
          ...prior,
          ...remembered,
          phase: 'IDLE',
          query,
          candidates: [],
          cursor: 0,
        },
        view: textView,
        note: 'not_found',
      };
    }
    // "أرخص" and nothing cheaper fits the same ask: keep the dish on screen
    // and say it is the cheapest, instead of jumping to another cuisine.
    const onScreen = currentCandidate(ctx.state);
    if (!matched && cheaperThan !== null && onScreen) {
      return {
        state: { ...ctx.state, ...remembered },
        view: this.foodView(ctx.state),
        note: 'no_cheaper',
      };
    }
    const found =
      matched ??
      (await this.pick(ctx, limit, [], ctx.state.shown, filters)) ??
      (await this.pick(ctx, limit, [], [], filters)) ??
      [];
    // A crowd gets the dishes made to share first, the closest to their
    // number first among those.
    const candidates = group
      ? sortForGroup(found, people).slice(0, baseLimit)
      : found;
    // Only a mood was asked for ("حاجة خفيفة") and nothing is tagged with it:
    // the card is a stand-in, and the reply must say so.
    // "مش عايز سوري" after a vague "اقترح" only rules things out; the dish
    // shown is not a stand-in for anything they asked for.
    const refusalOnly =
      REFUSAL.test(ctx.args.query ?? '') &&
      mood.avoid.length > 0 &&
      !mood.food.length &&
      !mood.cuisine.length &&
      !mood.include.length &&
      mood.maxPrice === null &&
      !mood.cheaper &&
      mood.people === null;
    const askedBefore = Boolean(
      before && (before.cuisine.length || before.include.length),
    );
    const noMatch =
      terms.length > 0 && !matched && !(refusalOnly && !askedBefore);
    // "تكفي ٥" and nothing near them is made to share.
    const familyOnly =
      !mood.food.length &&
      !mood.cuisine.length &&
      terms.every((w) => w === 'sharing');
    if (!candidates.length) {
      return {
        state: {
          ...prior,
          ...remembered,
          phase: 'IDLE',
          candidates: [],
          cursor: 0,
        },
        view: textView,
        note: 'no_results',
      };
    }
    const logIds = await this.catalog.logRecommendations(
      ctx.userId,
      candidates.slice(0, 3),
    );
    const state: ConversationState = {
      ...prior,
      ...remembered,
      phase: 'VIEWING_RECOMMENDATION',
      query,
      candidates,
      cursor: 0,
      // Only the dish on screen counts as seen; the other fetched candidates
      // were never displayed and must stay findable by a later search.
      shown: this.mergeShown(ctx.state.shown, candidates.slice(0, 1)),
    };
    // "عايز كشري وسط" and the kitchen only has a large one: say so, never
    // show the large one as if it were what they asked for.
    const sizeReq = dishRequest(query ?? '');
    const top = candidates[0];
    const sizeMissing =
      Boolean(sizeReq.sizeWord) &&
      !sizeReq.size.some((w) =>
        top.name.toLowerCase().includes(w.toLowerCase()),
      );
    // "صنية لـ 10" and the platter feeds 5: two platters, said plainly.
    const serves = servesOf(top);
    const need =
      group && people !== null && serves !== null && people > serves
        ? Math.min(Math.ceil(people / serves), 20)
        : null;
    const groupNote =
      group && people === null
        ? 'group_ask'
        : need !== null
          ? 'group_plan'
          : undefined;
    return {
      state,
      view: this.foodView(state),
      logIds,
      note:
        sizeMissing && !noMatch
          ? 'size_missing_search'
          : noMatch
            ? familyOnly && people
              ? 'no_family'
              : 'no_match'
            : groupNote
              ? groupNote
              : offers
                ? 'no_offers'
                : dropped
                  ? 'dropped'
                  : refusalOnly
                    ? 'avoiding'
                    : undefined,
      detail: {
        ...(sizeMissing ? { sizeAsked: sizeReq.sizeWord ?? undefined } : {}),
        ...(noMatch && budget ? { budget } : {}),
        ...(people ? { people } : {}),
        ...(serves !== null && group ? { serves } : {}),
        ...(group && people === null && !named.length ? { askKind: true } : {}),
        ...(need !== null ? { need, planTotal: need * top.price } : {}),
        ...(refusalOnly
          ? {
              avoided:
                cuisineLabel(ctx.args.query ?? '', ctx.lang !== 'en') ??
                mood.avoid[0],
            }
          : {}),
      },
    };
  }

  /** The best dish of each kind they are choosing between, the first on
   *  screen and the second beside it, each counted for the crowd. Null when
   *  either side has nothing near them; the plain search then answers. */
  private async compare(
    ctx: ActionContext,
    pair: [string, string],
    peopleNow: number | null,
  ): Promise<ActionResult | null> {
    const whole = pair.join(' ');
    const mood = readMood(whole);
    const people = peopleNow ?? mood.people ?? ctx.state.people;
    const group =
      mood.group || ctx.state.group || (people !== null && people >= 3);
    const budget = mood.maxPrice ?? ctx.state.max_price;
    const avoid = ctx.state.avoid;
    const baseLimit = this.num('chat.candidateLimit', 10);
    const best = async (side: string): Promise<Candidate | null> => {
      const m = readMood(side);
      const terms = [...m.cuisine, ...m.food, ...m.include].filter(
        (w) => w !== 'sharing' && !avoid.includes(w),
      );
      const filters = {
        avoid: [
          ...avoid,
          ...cuisineExclusions(side).filter((w) => !m.food.includes(w)),
          ...(group ? [] : ['family']),
        ],
        maxPrice: null,
        maxTotal: budget,
      };
      const limit = group ? Math.max(baseLimit, 60) : baseLimit;
      const found =
        (await this.pick(ctx, limit, terms, [], filters)) ??
        (budget !== null
          ? await this.pick(ctx, limit, terms, [], {
              ...filters,
              maxTotal: null,
              maxPrice: budget,
            })
          : null);
      if (!found) return null;
      return (group ? sortForGroup(found, people) : found)[0] ?? null;
    };
    const a = await best(pair[0]);
    const b = await best(pair[1]);
    if (!a || !b || a.menu_item_id === b.menu_item_id) return null;
    const count = (c: Candidate) => {
      const serves = servesOf(c);
      const need =
        people !== null && serves !== null
          ? Math.min(Math.max(Math.ceil(people / serves), 1), 20)
          : null;
      return {
        ...(serves !== null ? { serves } : {}),
        ...(need !== null ? { need, planTotal: need * c.price } : {}),
      };
    };
    const ca = count(a);
    const cb = count(b);
    const candidates = [a, b];
    const logIds = await this.catalog.logRecommendations(
      ctx.userId,
      candidates,
    );
    const state: ConversationState = {
      ...ctx.state,
      mood_asked: true,
      awaiting_mood: false,
      max_price: budget,
      people,
      group,
      phase: 'VIEWING_RECOMMENDATION',
      query: pair.join(' ولا '),
      candidates,
      cursor: 0,
      shown: this.mergeShown(ctx.state.shown, [a]),
    };
    return {
      state,
      view: this.foodView(state),
      logIds,
      note: 'compare',
      detail: {
        ...(people !== null ? { people } : {}),
        ...ca,
        other: {
          name: b.name,
          price: b.price,
          restaurant: b.restaurant_name,
          ...cb,
        },
      },
    };
  }

  private chosenSide(
    ctx: ActionContext,
    mood: ReturnType<typeof readMood>,
  ): ActionResult | null {
    const before = eitherOr(ctx.state.query);
    const pair = ctx.state.candidates;
    if (!before || pair.length !== 2 || ctx.state.cart.length) return null;
    if (mood.avoid.length || mood.maxPrice !== null || mood.cheaper) {
      return null;
    }
    const said = new Set([...mood.cuisine, ...mood.food]);
    const kinds = (side: string) => {
      const m = readMood(side);
      return [...m.cuisine, ...m.food].filter((w) => w !== 'sharing');
    };
    const hits = before.map((side) => kinds(side).some((w) => said.has(w)));
    const q = ctx.args.query ?? '';
    const first = /(^|\s)(الأولى|الاولى|الاوله|الأول|الاول|first)(\s|$)/i.test(
      q,
    );
    const second =
      /(^|\s)(التانية|التانيه|الثانية|الثانيه|التاني|second)(\s|$)/i.test(q);
    const index =
      hits[0] && !hits[1]
        ? 0
        : hits[1] && !hits[0]
          ? 1
          : first && !second
            ? 0
            : second && !first
              ? 1
              : null;
    if (index === null) return null;
    const pick = pair[index];
    const people = mood.people ?? ctx.state.people;
    const serves = servesOf(pick);
    const need =
      people !== null && serves !== null
        ? Math.min(Math.max(Math.ceil(people / serves), 1), 20)
        : null;
    const state: ConversationState = {
      ...ctx.state,
      people,
      group: true,
      phase: 'VIEWING_RECOMMENDATION',
      query: ctx.args.query ?? ctx.state.query,
      candidates: [pick, pair[1 - index]],
      cursor: 0,
      shown: this.mergeShown(ctx.state.shown, [pick]),
    };
    return {
      state,
      view: this.foodView(state),
      note:
        need === null || serves === null
          ? people === null
            ? 'group_ask'
            : undefined
          : need > 1
            ? 'group_plan'
            : 'group_fits',
      detail: {
        ...(people !== null ? { people } : {}),
        ...(serves !== null ? { serves } : {}),
        ...(need !== null ? { need, planTotal: need * pick.price } : {}),
      },
    };
  }

  /** The order without the lines they just refused by name or kind. */
  private dropRefused(
    state: ConversationState,
    refused: string[],
  ): ConversationState {
    if (!state.cart.length || !refused.length) return state;
    const words = refused.map((w) => w.toLowerCase());
    const cart = state.cart.filter((l) => {
      const hay = `${l.name} ${l.category ?? ''}`.toLowerCase();
      return !words.some((w) => w.length > 2 && hay.includes(w));
    });
    if (cart.length === state.cart.length) return state;
    return cart.length
      ? { ...state, cart }
      : { ...state, cart: [], restaurant_id: null, quote: null };
  }

  /** One short question before the first dish; asked once per session. */
  private askMood(ctx: ActionContext): Promise<ActionResult> {
    return Promise.resolve({
      state: { ...ctx.state, mood_asked: true, awaiting_mood: true },
      view: textView,
      note: 'ask_mood',
    });
  }

  private async pick(
    ctx: ActionContext,
    limit: number,
    terms: string[],
    exclude: string[],
    filters: {
      avoid: string[];
      maxPrice: number | null;
      maxTotal: number | null;
    } = {
      avoid: ctx.state.avoid,
      maxPrice: null,
      maxTotal: ctx.state.max_price,
    },
  ): Promise<Candidate[] | null> {
    const found = await this.catalog.rank(ctx.userId, limit, {
      terms,
      exclude,
      ...filters,
      lang: ctx.lang,
    });
    return found.length ? found : null;
  }

  /** Why nothing can be shown right now, or null when a kitchen can deliver. */
  private async coverageStop(ctx: ActionContext): Promise<ActionResult | null> {
    const coverage = await this.delivery.coverage(ctx.userId);
    if (coverage === 'missing') {
      return {
        state: ctx.state,
        view: textView,
        note: 'need_location',
        prompt: 'delivery_details',
      };
    }
    if (coverage === 'all_closed') {
      const opensAt = await this.delivery
        .nextOpening(ctx.userId)
        .catch(() => null);
      return { state: ctx.state, view: textView, note: coverage, opensAt };
    }
    if (coverage !== 'ok') {
      return { state: ctx.state, view: textView, note: coverage };
    }
    return null;
  }

  private async next(ctx: ActionContext): Promise<ActionResult> {
    if (!ctx.state.candidates.length) return this.search(ctx, false);
    // Candidates can be hours old: "غيره" the next morning must not offer a
    // dish from a kitchen that has closed since.
    const stop = await this.coverageStop(ctx);
    if (stop) return stop;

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
      {
        exclude: [...known],
        avoid: ctx.state.avoid,
        maxTotal: ctx.state.max_price,
        lang: ctx.lang,
      },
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
    if (!ctx.state.candidates.length) return this.search(ctx, false);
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
    if (!shown) return this.search(ctx, false);
    return Promise.resolve({
      state: ctx.state,
      view: this.foodView(ctx.state),
    });
  }

  private async addItem(ctx: ActionContext): Promise<ActionResult> {
    const pending = ctx.state.pending;
    const state: ConversationState = { ...ctx.state, pending: null };
    // "أيوه" to "هتعدي الميزانية / ده من مطعم تاني، متأكد؟": add the dish we
    // asked about, past the question that held it.
    // "أيوه" to "انتوا 5، أخليه 5؟": the dish is in already, set its count.
    if (ctx.args.confirm && pending?.reason === 'group_qty') {
      const cart = state.cart.map((l) =>
        l.menu_item_id === pending.candidate.menu_item_id
          ? { ...l, qty: pending.qty }
          : l,
      );
      const r = this.afterCartEdit(state, cart, 'updated');
      return {
        ...r,
        detail: { item: pending.candidate.name, qty: pending.qty },
      };
    }
    if (ctx.args.confirm && pending) {
      return this.putInCart(ctx, state, pending.candidate, pending.qty, {
        switchOk: true,
        overBudgetOk: pending.reason === 'over_budget',
      });
    }

    const shown = currentCandidate(state);
    const asked = ctx.args.item ? dishRequest(ctx.args.item) : null;
    let target: Candidate | null = shown;
    let sizeAsked: string | undefined;
    // A dish named by the customer is that dish or nothing. Falling back to
    // the card on screen added a second fatta to "زود كشري".
    if (asked?.words.length && !(shown && this.isDish(shown, asked.words))) {
      target = await this.catalog.findByName(ctx.userId, asked.words, {
        lang: ctx.lang,
        // The open order's kitchen, or else the kitchen of the dish on screen.
        restaurantId: state.cart.length
          ? state.restaurant_id
          : (shown?.restaurant_id ?? null),
        size: asked.size,
      });
      if (!target) {
        return {
          state,
          view: state.cart.length ? this.orderView(state, 'draft') : textView,
          note: 'item_not_found',
          detail: { item: ctx.args.item },
        };
      }
      if (
        asked.sizeWord &&
        !asked.size.some((w) =>
          target!.name.toLowerCase().includes(w.toLowerCase()),
        )
      ) {
        sizeAsked = asked.sizeWord;
      }
    }
    if (!target) {
      return { state, view: textView, note: 'nothing_shown' };
    }
    // "اه" to two platters for ten: two go in, not one.
    const serves = SHARES.test((target.tags ?? []).join(' '))
      ? servesOf(target)
      : null;
    const crowdQty =
      ctx.args.qty == null &&
      state.people !== null &&
      serves !== null &&
      state.people > serves
        ? Math.ceil(state.people / serves)
        : null;
    const qty = Math.min(Math.max(ctx.args.qty ?? crowdQty ?? 1, 1), 20);
    // "عايز برجر" then "زود بطاطس": the burger on screen plus the fries, not
    // the fries alone. Only with no order open yet and the same kitchen.
    if (
      !state.cart.length &&
      shown &&
      target.menu_item_id !== shown.menu_item_id &&
      target.restaurant_id === shown.restaurant_id
    ) {
      const first = await this.putInCart(ctx, state, shown, 1, {
        switchOk: false,
        overBudgetOk: false,
      });
      if (!first.state.cart.length) return first;
      const both = await this.putInCart(ctx, first.state, target, qty, {
        switchOk: false,
        overBudgetOk: false,
        sizeAsked,
      });
      if (both.note === undefined) {
        both.detail = { ...both.detail, alsoAdded: shown.name };
      }
      return both;
    }
    // Tapping "add" again on the same card after we asked is the yes.
    const again =
      ctx.tapped && pending?.candidate.menu_item_id === target.menu_item_id;
    const added = await this.putInCart(ctx, state, target, qty, {
      switchOk: Boolean(again && pending?.reason === 'other_kitchen'),
      overBudgetOk: Boolean(again && pending?.reason === 'over_budget'),
      sizeAsked,
    });
    if (crowdQty !== null && added.note === undefined) {
      return {
        ...added,
        note: 'group_added',
        detail: {
          ...added.detail,
          qty,
          people: state.people!,
          serves: serves!,
        },
      };
    }
    return this.askGroupQty(ctx, added, target);
  }

  /**
   * They said how many are eating and added one dish without a count: it
   * goes in once, and we ask whether to make it one each. A dish made to
   * share, or a count they gave, needs no question.
   */
  private askGroupQty(
    ctx: ActionContext,
    added: ActionResult,
    target: Candidate,
  ): ActionResult {
    const people = added.state.people;
    const line = added.state.cart.find(
      (l) => l.menu_item_id === target.menu_item_id,
    );
    const counted =
      /[0-9٠-٩]|اتنين|اثنين|تلات|ثلاث|اربع|أربع|خمس|ست|two|three|four|five|six/i.test(
        ctx.message ?? '',
      );
    if (
      !people ||
      !line ||
      line.qty >= people ||
      (added.note !== undefined && added.note !== 'size_missing') ||
      counted ||
      (target.tags ?? []).includes('sharing')
    ) {
      return added;
    }
    return {
      ...added,
      state: {
        ...added.state,
        pending: { candidate: target, qty: people, reason: 'group_qty' },
      },
      note: 'group_qty',
      detail: { ...added.detail, item: line.name, qty: line.qty, people },
    };
  }

  /** Every word they named is in the dish shown. */
  private isDish(c: Candidate, words: string[]): boolean {
    const hay =
      `${c.name} ${c.description} ${(c.tags ?? []).join(' ')}`.toLowerCase();
    return words.every((w) => hay.includes(w.toLowerCase()));
  }

  private async putInCart(
    ctx: ActionContext,
    state: ConversationState,
    target: Candidate,
    qty: number,
    opts: { switchOk: boolean; overBudgetOk: boolean; sizeAsked?: string },
  ): Promise<ActionResult> {
    // A dish found by name, or a card left over from before the customer
    // moved their pin, may not be deliverable any more.
    const quote = await this.delivery.quote(
      ctx.userId,
      target.restaurant_id,
      ctx.lang ?? 'ar',
    );
    const blocked = this.blocked(state, quote);
    if (blocked) return blocked;

    // One order, one kitchen: that kitchen cooks and delivers it. A dish from
    // another one is asked about first, never mixed in or swapped silently.
    const otherKitchen =
      state.cart.length > 0 &&
      state.restaurant_id !== null &&
      state.restaurant_id !== target.restaurant_id;
    if (otherKitchen && !opts.switchOk) {
      const asking: ConversationState = {
        ...state,
        phase: 'VIEWING_RECOMMENDATION',
        candidates: [
          target,
          ...state.candidates.filter(
            (c) => c.menu_item_id !== target.menu_item_id,
          ),
        ],
        cursor: 0,
        shown: this.mergeShown(state.shown, [target]),
        pending: { candidate: target, qty, reason: 'other_kitchen' },
      };
      return {
        state: asking,
        view: this.foodView(asking),
        note: 'other_kitchen',
        detail: {
          item: target.name,
          itemKitchen: target.restaurant_name,
          orderKitchen: state.quote?.restaurant_name ?? undefined,
          sizeAsked: opts.sizeAsked,
        },
      };
    }
    const base = otherKitchen ? [] : state.cart;
    const existing = base.find((l) => l.menu_item_id === target.menu_item_id);
    const cart = existing
      ? base.map((l) =>
          l.menu_item_id === target.menu_item_id
            ? { ...l, qty: Math.min(l.qty + qty, 20) }
            : l,
        )
      : [...base, toCartLine(target, qty)];
    const next: ConversationState = {
      ...state,
      phase: 'BUILDING_ORDER',
      cart,
      restaurant_id: target.restaurant_id,
      quote,
      budget_waived: state.budget_waived || opts.overBudgetOk,
    };

    // Going past the budget they gave is their call: say by how much and ask.
    const budget = state.max_price;
    const total = this.money(next).total;
    if (budget && !next.budget_waived && total > budget) {
      const held: ConversationState = {
        ...state,
        pending: { candidate: target, qty, reason: 'over_budget' },
      };
      return {
        state: held,
        view: state.cart.length
          ? this.orderView(held, 'draft')
          : this.foodView(held),
        note: 'over_budget',
        detail: {
          item: target.name,
          total,
          budget,
          over: Math.round((total - budget) * 100) / 100,
        },
      };
    }

    await this.catalog.setOutcome(ctx.userId, target.menu_item_id, 'opened');
    return {
      state: next,
      view: this.orderView(next, 'draft'),
      note: otherKitchen
        ? 'switched_restaurant'
        : opts.sizeAsked
          ? 'size_missing'
          : undefined,
      detail: {
        item: target.name,
        qty,
        sizeAsked: opts.sizeAsked,
        ...(otherKitchen
          ? {
              itemKitchen: target.restaurant_name,
              dropped: state.cart.map((l) => l.name),
            }
          : {}),
      },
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
    const wanted = ctx.args.item ? dishRequest(ctx.args.item).words : [];
    // A dish they named is that dish or nothing: "شيل البيبسي" with no Pepsi in
    // the order used to take out the last line instead.
    const victim = wanted.length
      ? ctx.state.cart.find((l) => this.lineIs(l, wanted))
      : ctx.state.cart[ctx.state.cart.length - 1];
    if (!victim) {
      return Promise.resolve({
        state: ctx.state,
        view: this.orderView(ctx.state, 'draft'),
        note: 'not_in_order',
        detail: { item: ctx.args.item },
      });
    }
    const cart = ctx.state.cart.filter(
      (l) => l.menu_item_id !== victim.menu_item_id,
    );
    const r = this.afterCartEdit(ctx.state, cart, 'removed');
    return Promise.resolve({ ...r, detail: { item: victim.name } });
  }

  /** Every word they named starts a word of the line ("البطاطس" -> بطاطس). */
  private lineIs(line: CartLine, words: string[]): boolean {
    const name = ` ${line.name.toLowerCase()} ${(line.category ?? '').toLowerCase()}`;
    return words.every((w) => {
      const bare = w.toLowerCase().replace(/^(بال|ال)(?=..)/, '');
      return name.includes(` ${bare}`) || name.includes(` ال${bare}`);
    });
  }

  /**
   * They said how many are eating and this line is still fewer than that:
   * a size answer keeps the question about how many, so "for 5" is not
   * lost on the way to the order.
   */
  private stillForGroup(r: ActionResult, line: CartLine): ActionResult {
    const people = r.state.people;
    const now = r.state.cart.find((l) => l.menu_item_id === line.menu_item_id);
    if (!people || !now || now.qty >= people || !r.state.restaurant_id) {
      return r;
    }
    return {
      ...r,
      state: {
        ...r.state,
        pending: {
          candidate: lineCandidate(now, r.state.restaurant_id),
          qty: people,
          reason: 'group_qty',
        },
      },
      detail: { ...r.detail, people, qty: now.qty },
    };
  }

  // Words around "خلي الكشري وسط" that are not part of the dish.
  private static readonly SWAP_WORDS =
    /^(?:خلي|خليه|خليها|خليهم|خليلي|غير|غيره|غيرها|غيرلي|بدل|بدله|بدلها|اعمله|اعملها|يبقى|يبقا|make|change|switch|to|it|them)$/i;

  /**
   * "خلي الكشري وسط": that size of the same dish from the same kitchen, or
   * the sizes it does come in. Never says "changed" when nothing changed.
   */
  private async swapSize(ctx: ActionContext): Promise<ActionResult> {
    const state = ctx.state;
    const req = dishRequest(ctx.args.item ?? '');
    const words = req.words.filter((w) => !ActionsService.SWAP_WORDS.test(w));
    const line = words.length
      ? state.cart.find((l) => this.lineIs(l, words))
      : state.cart[state.cart.length - 1];
    if (!line || !state.restaurant_id) {
      return {
        state,
        view: this.orderView(state, 'draft'),
        note: 'not_in_order',
        detail: { item: ctx.args.item },
      };
    }
    const hasSize = (name: string) =>
      req.size.some((w) => name.toLowerCase().includes(w.toLowerCase()));
    if (hasSize(line.name)) {
      return {
        state,
        view: this.orderView(state, 'draft'),
        note: 'size_same',
        detail: { item: line.name },
      };
    }
    const dish = dishRequest(line.name).words;
    const found = await this.catalog.findByName(ctx.userId, dish, {
      lang: ctx.lang,
      restaurantId: state.restaurant_id,
      size: req.size,
    });
    if (
      found &&
      found.restaurant_id === state.restaurant_id &&
      found.menu_item_id !== line.menu_item_id &&
      hasSize(found.name)
    ) {
      const swapped = toCartLine(found, line.qty);
      const cart = state.cart
        .filter((l) => l.menu_item_id !== found.menu_item_id)
        .map((l) => (l.menu_item_id === line.menu_item_id ? swapped : l));
      const r = this.afterCartEdit(state, cart, 'size_changed');
      return this.stillForGroup(
        { ...r, detail: { item: line.name, to: found.name } },
        swapped,
      );
    }
    const sizes = await this.catalog.variants(
      state.restaurant_id,
      dish,
      ctx.lang ?? 'ar',
    );
    return this.stillForGroup(
      {
        state,
        view: this.orderView(state, 'draft'),
        note: 'size_unavailable',
        detail: {
          item: line.name,
          sizeAsked: req.sizeWord ?? undefined,
          sizes: sizes.map(
            (v) =>
              `${v.name} (${v.price} ${ctx.lang === 'en' ? 'EGP' : 'جنيه'})`,
          ),
        },
      },
      line,
    );
  }

  private updateItem(ctx: ActionContext): Promise<ActionResult> {
    // A size the order doesn't have yet is a swap, whoever routed it.
    const sized = dishRequest(ctx.args.item ?? '');
    const newSize =
      sized.sizeWord !== null &&
      !ctx.state.cart.some((l) =>
        sized.size.some((w) => l.name.toLowerCase().includes(w.toLowerCase())),
      );
    if (ctx.state.cart.length && (ctx.args.size || newSize)) {
      return this.swapSize(ctx);
    }
    if (!ctx.state.cart.length) {
      return Promise.resolve({
        state: ctx.state,
        view: textView,
        note: 'empty_cart',
      });
    }
    const wanted = ctx.args.item ? dishRequest(ctx.args.item).words : [];
    const qty = Math.min(Math.max(ctx.args.qty ?? 1, 0), 20);
    // The named dish, or the last one added; never every line at once.
    const line = wanted.length
      ? ctx.state.cart.find((l) => this.lineIs(l, wanted))
      : ctx.state.cart[ctx.state.cart.length - 1];
    if (!line) {
      return Promise.resolve({
        state: ctx.state,
        view: this.orderView(ctx.state, 'draft'),
        note: 'not_in_order',
        detail: { item: ctx.args.item },
      });
    }
    const cart = ctx.state.cart
      .map((l) => (l.menu_item_id === line.menu_item_id ? { ...l, qty } : l))
      .filter((l) => l.qty > 0);
    const r = this.afterCartEdit(ctx.state, cart, 'updated');
    return Promise.resolve({ ...r, detail: { item: line.name, qty } });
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
      ctx.lang ?? 'ar',
    );
    const blocked = this.blocked(ctx.state, quote);
    if (blocked || !quote) return blocked ?? this.unreachable(ctx.state);

    // Re-price from the menu: a stale or tampered cart must not set the price.
    const cart = await this.repriced(
      ctx.state.cart,
      ctx.state.restaurant_id,
      ctx.lang,
    );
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
    // "تمام" while an order waits must not drop it out of sight: show it again
    // and ask. With a dish on screen, offer the two ways forward.
    // "لا خلاص" with nothing in the order: they want nothing now.
    if (!note && ctx.args.done && !ctx.state.cart.length) {
      return Promise.resolve({
        state: { ...ctx.state, candidates: [], pending: null },
        view: textView,
        note: 'all_done',
      });
    }
    // "احنا 4" with an order open: ask whether to make it 4, show the order.
    if (!note && ctx.args.group && ctx.state.cart.length) {
      const last = ctx.state.cart[ctx.state.cart.length - 1];
      const people = ctx.args.qty ?? 2;
      // "اه" then makes the last dish one each.
      const candidate =
        ctx.state.candidates.find(
          (c) => c.menu_item_id === last.menu_item_id,
        ) ?? lineCandidate(last, ctx.state.restaurant_id);
      const state: ConversationState = {
        ...ctx.state,
        people,
        pending: { candidate, qty: people, reason: 'group_qty' },
      };
      return Promise.resolve({
        state,
        view: this.orderView(state, 'draft'),
        note: 'group_hint',
        detail: { item: last.name, qty: people, people },
      });
    }
    if (!note && ctx.state.cart.length) {
      return Promise.resolve({
        state: ctx.state,
        view: this.orderView(ctx.state, 'draft'),
        note: 'ack_draft',
      });
    }
    if (!note && ctx.state.candidates.length) {
      return Promise.resolve({
        state: ctx.state,
        view: textView,
        note: 'ack_viewing',
      });
    }
    return Promise.resolve({ state: ctx.state, view: textView, note });
  }

  /** Cart lines rebuilt from menu_items: unavailable dishes and dishes from
   *  another kitchen drop out, prices and names come from the DB. */
  private async repriced(
    cart: CartLine[],
    restaurantId: string,
    lang?: 'ar' | 'en',
  ): Promise<CartLine[]> {
    const menu = new Map(
      (
        await this.catalog.menuLines(
          cart.map((l) => l.menu_item_id),
          lang,
        )
      )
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
