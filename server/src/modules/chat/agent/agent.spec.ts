import { ConfigService } from '@nestjs/config';
import { ActionsService, searchTerms } from './actions.service';
import { DeciderService } from './decider.service';
import { LlmService } from '../llm.service';
import { CatalogRepo } from '../repos/catalog.repo';
import { OrderRepo } from '../repos/order.repo';
import {
  Coverage,
  DeliveryProfile,
  DeliveryRepo,
} from '../repos/delivery.repo';
import { readMood } from './mood';
import { Candidate, ConversationState, Quote, initialState } from './state';

const offlineLlm = { enabled: false } as unknown as LlmService;
const decider = new DeciderService(offlineLlm);

const candidate = (id: string, name: string, price = 20): Candidate => ({
  menu_item_id: id,
  restaurant_id: 'r1',
  restaurant_name: 'Otlobly Kitchen',
  name,
  description: 'd',
  image_url: '',
  price,
  category: 'Mains',
  tags: [],
  score: 50,
  reasons: {},
  distance_km: 1,
  delivery_fee: 25,
});

const okQuote: Quote = {
  restaurant_name: 'Otlobly Kitchen',
  in_range: true,
  open: true,
  distance_km: 2,
  delivery_fee: 25,
  min_order: 0,
  eta_minutes: 30,
};

const okProfile: DeliveryProfile = {
  has_location: true,
  phone: '01001234567',
  address_line: '12 Road 9',
  gps_gap_m: 20,
  mocked: false,
  prior_orders: 3,
};

// A customer with a pin, inside a kitchen's range, unless told otherwise.
const fakeDelivery = (
  over: {
    coverage?: Coverage;
    quote?: Partial<Quote> | null;
    profile?: Partial<DeliveryProfile>;
  } = {},
) =>
  ({
    coverage: () => Promise.resolve(over.coverage ?? 'ok'),
    nextOpening: () => Promise.resolve('11:00'),
    quote: () =>
      Promise.resolve(
        over.quote === null ? null : { ...okQuote, ...over.quote },
      ),
    profile: () => Promise.resolve({ ...okProfile, ...over.profile }),
  }) as unknown as DeliveryRepo;

const viewing = (): ConversationState => ({
  ...initialState(),
  phase: 'VIEWING_RECOMMENDATION',
  candidates: [candidate('a', 'Koshari'), candidate('b', 'Kofta')],
  cursor: 0,
});

describe('DeciderService rules (no LLM)', () => {
  const decide = (message: string, state: ConversationState) =>
    decider.rules({ message, state, history: [] });

  it('confirms the current recommendation on "اعتمد" instead of searching', () => {
    expect(decide('اعتمد', viewing()).action).toBe('ADD_ITEM');
  });

  it('walks to the next result on "غيره"', () => {
    expect(decide('غيره', viewing()).action).toBe('SHOW_NEXT_RECOMMENDATION');
  });

  it('treats "تمام" as an acknowledgement, not a new search', () => {
    expect(decide('تمام', viewing()).action).toBe('NO_ACTION');
  });

  it('treats "تمام" as a yes once an order is drafted', () => {
    const state: ConversationState = {
      ...viewing(),
      phase: 'CONFIRMING_ORDER',
      cart: [
        {
          menu_item_id: 'a',
          name: 'Koshari',
          price: 12,
          qty: 1,
          image_url: '',
          category: 'Mains',
        },
      ],
    };
    expect(decide('تمام', state).action).toBe('CONFIRM_ORDER');
  });

  it('still searches when the customer describes a craving', () => {
    const d = decide('I want something spicy', initialState());
    expect(d.action).toBe('SEARCH_FOOD');
    expect(d.preferences.tags).toContain('spicy');
  });

  it('searches when asked for another option but nothing was shown yet', () => {
    expect(decide('another one', initialState()).action).toBe('SEARCH_FOOD');
  });

  const drafting = (): ConversationState => ({
    ...viewing(),
    phase: 'BUILDING_ORDER',
    cart: [
      {
        menu_item_id: 'a',
        name: 'Koshari',
        price: 12,
        qty: 1,
        image_url: '',
        category: 'Mains',
      },
    ],
  });

  it('does not place the order on "عايز اطلب كمان بيبسي"', () => {
    expect(decide('عايز اطلب كمان بيبسي', drafting()).action).not.toBe(
      'CONFIRM_ORDER',
    );
  });

  it('places the order on "اطلبه" or a bare "اطلب"', () => {
    expect(decide('اطلبه', drafting()).action).toBe('CONFIRM_ORDER');
    expect(decide('اطلب', drafting()).action).toBe('CONFIRM_ORDER');
  });

  it('does not cancel the order on "بلاش بصل"', () => {
    expect(decide('بلاش بصل', drafting()).action).not.toBe('CANCEL_ORDER');
  });

  it('cancels on "بلاش" alone or "الغي الطلب"', () => {
    expect(decide('بلاش', drafting()).action).toBe('CANCEL_ORDER');
    expect(decide('الغي الطلب', drafting()).action).toBe('CANCEL_ORDER');
  });
});

describe('ActionsService transitions', () => {
  const config = new ConfigService({
    chat: { candidateLimit: 10, taxRate: 0 },
  });
  const catalog = {
    rank: () => Promise.resolve([candidate('a', 'Koshari', 12)]),
    menuLines: (ids: string[]) =>
      Promise.resolve(
        ids.map((id) => ({
          id,
          name: 'Koshari',
          price: 12,
          restaurant_id: 'r1',
        })),
      ),
    findByName: () => Promise.resolve(null),
    logRecommendations: () => Promise.resolve(['log1']),
    setOutcome: () => Promise.resolve(),
  } as unknown as CatalogRepo;
  const orders = {
    create: () => Promise.resolve('order-1'),
  } as unknown as OrderRepo;
  const actions = new ActionsService(config, catalog, orders, fakeDelivery());

  it('SHOW_NEXT moves the cursor without re-ranking', async () => {
    const result = await actions.execute('SHOW_NEXT_RECOMMENDATION', {
      userId: 'u1',
      state: viewing(),
      args: {},
    });
    expect(result.state.cursor).toBe(1);
    expect(result.view.food?.name).toBe('Kofta');
  });

  it('SHOW_PREVIOUS at the first result stays put and flags it', async () => {
    const result = await actions.execute('SHOW_PREVIOUS_RECOMMENDATION', {
      userId: 'u1',
      state: viewing(),
      args: {},
    });
    expect(result.state.cursor).toBe(0);
    expect(result.note).toBe('at_start');
  });

  it('ADD_ITEM drafts an order card priced by the server', async () => {
    const result = await actions.execute('ADD_ITEM', {
      userId: 'u1',
      state: { ...viewing(), candidates: [candidate('a', 'Koshari', 12)] },
      args: {},
    });
    expect(result.state.phase).toBe('BUILDING_ORDER');
    expect(result.view.type).toBe('order_details');
    // 12 + the kitchen's own 25 EGP fee; menu prices already include VAT
    expect(result.view.order?.total).toBe(37);
    expect(result.view.order?.payment_method).toBe('cash');
  });

  it('CONFIRM_ORDER places the order and clears the cart', async () => {
    const drafted = await actions.execute('ADD_ITEM', {
      userId: 'u1',
      state: { ...viewing(), candidates: [candidate('a', 'Koshari', 12)] },
      args: {},
    });
    const placed = await actions.execute('CONFIRM_ORDER', {
      userId: 'u1',
      state: drafted.state,
      args: {},
    });
    expect(placed.state.phase).toBe('ORDER_COMPLETED');
    expect(placed.state.cart).toHaveLength(0);
    expect(placed.view.type).toBe('order_confirmation');
    expect(placed.view.order?.order_id).toBe('order-1');
  });

  it('CONFIRM_ORDER on an empty cart places nothing', async () => {
    const result = await actions.execute('CONFIRM_ORDER', {
      userId: 'u1',
      state: initialState(),
      args: {},
    });
    expect(result.note).toBe('empty_cart');
    expect(result.state.order_id).toBeNull();
  });

  it('SHOW_NEXT with no candidates falls back to a search', async () => {
    const result = await actions.execute('SHOW_NEXT_RECOMMENDATION', {
      userId: 'u1',
      state: initialState(),
      args: {},
    });
    expect(result.state.phase).toBe('VIEWING_RECOMMENDATION');
    expect(result.view.food?.name).toBe('Koshari');
  });

  it('SHOW_NEXT past the last option shows no card instead of repeating it', async () => {
    const state: ConversationState = {
      ...viewing(),
      cursor: 1,
      shown: ['a', 'b'],
    };
    const result = await actions.execute('SHOW_NEXT_RECOMMENDATION', {
      userId: 'u1',
      state,
      args: {},
    });
    expect(result.note).toBe('exhausted');
    expect(result.view.type).toBe('text');
    expect(result.view.food).toBeNull();
  });
});

describe('search stops repeating itself', () => {
  const config = new ConfigService({ chat: { candidateLimit: 10 } });
  const menu = [candidate('a', 'Koshari'), candidate('b', 'Spicy Kofta')];
  const calls: { terms: string[]; exclude: string[] }[] = [];
  const catalog = {
    rank: (_u: string, limit: number, opts: Record<string, string[]> = {}) => {
      const terms = opts.terms ?? [];
      const exclude = opts.exclude ?? [];
      calls.push({ terms, exclude });
      return Promise.resolve(
        menu
          .filter((c) => !exclude.includes(c.menu_item_id))
          .filter(
            (c) =>
              !terms.length ||
              terms.some((t) => c.name.toLowerCase().includes(t)),
          )
          .slice(0, limit),
      );
    },
    logRecommendations: () => Promise.resolve([]),
    setOutcome: () => Promise.resolve(),
  } as unknown as CatalogRepo;
  const actions = new ActionsService(
    config,
    catalog,
    {} as OrderRepo,
    fakeDelivery(),
  );

  beforeEach(() => (calls.length = 0));

  it('drops filler words and keeps the food words', () => {
    expect(searchTerms('I want something spicy')).toEqual(['spicy']);
    expect(searchTerms('عايز حاجة تانية')).toEqual([]);
  });

  it('searches for what was asked for, not the whole sentence', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'I want something spicy' },
    });
    expect(calls[0].terms).toContain('spicy');
    expect(calls[0].terms).not.toContain('want');
    expect(result.view.food?.name).toBe('Spicy Kofta');
  });

  it('skips a dish already shown rather than serving it again', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), shown: ['a'] },
      args: { query: 'anything' },
    });
    expect(calls[0].exclude).toEqual(['a']);
    expect(result.view.food?.name).toBe('Spicy Kofta');
  });

  it('remembers only the dish on screen, not every fetched candidate', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'anything' },
    });
    expect(result.state.candidates.length).toBe(2);
    expect(result.state.shown).toEqual(['a']);

    const next = await actions.execute('SHOW_NEXT_RECOMMENDATION', {
      userId: 'u1',
      state: result.state,
      args: {},
    });
    expect(next.state.shown).toEqual(['a', 'b']);
  });

  it('says so instead of a stand-in when a named food is not there', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), shown: ['a', 'b'] },
      args: { query: 'sushi' },
    });
    expect(result.view.food).toBeNull();
    expect(result.note).toBe('not_found');
    expect(result.state.candidates).toEqual([]);
  });

  it('says there are no offers instead of searching for a dish called offers', async () => {
    const state = { ...initialState(), mood_asked: true };
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state,
      args: { query: 'عروض عندك؟' },
    });
    expect(result.note).toBe('no_offers');
    expect(result.state).toBe(state);
  });

  it('shows a dish for a budget alone and keeps the budget', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'معايا ٢٠٠ جنيه' },
    });
    expect(result.note).not.toBe('not_found');
    expect(result.view.food).not.toBeNull();
    expect(result.state.max_price).toBe(200);
  });

  it('loosens the filter when only a mood found nothing', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'حاجة خفيفة' },
    });
    expect(calls.length).toBeGreaterThan(1);
    expect(result.view.food).not.toBeNull();
    expect(result.note).toBe('no_match');
  });

  it('does not flag a search that found what was asked for', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'kofta' },
    });
    expect(result.note).toBeUndefined();
  });
});

describe('delivery rules', () => {
  const config = new ConfigService({ chat: { candidateLimit: 10 } });
  let rankCalls = 0;
  const catalog = {
    rank: () => {
      rankCalls += 1;
      return Promise.resolve([candidate('a', 'Koshari', 60)]);
    },
    // The menu says: dish 'a' is Koshari at 60 from r1; 'x' is from r2.
    menuLines: (ids: string[]) =>
      Promise.resolve(
        ids
          .filter((id) => id === 'a' || id === 'x')
          .map((id) =>
            id === 'a'
              ? { id, name: 'Koshari', price: 60, restaurant_id: 'r1' }
              : { id, name: 'Other', price: 50, restaurant_id: 'r2' },
          ),
      ),
    findByName: () => Promise.resolve(null),
    logRecommendations: () => Promise.resolve([]),
    setOutcome: () => Promise.resolve(),
  } as unknown as CatalogRepo;
  const created: { flags: string[]; distanceKm: number }[] = [];
  const orders = {
    create: (args: { flags: string[]; distanceKm: number }) => {
      created.push(args);
      return Promise.resolve('order-1');
    },
  } as unknown as OrderRepo;
  const make = (delivery: DeliveryRepo) =>
    new ActionsService(config, catalog, orders, delivery);

  const drafted = (): ConversationState => ({
    ...viewing(),
    phase: 'CONFIRMING_ORDER',
    cart: [
      {
        menu_item_id: 'a',
        name: 'Koshari',
        price: 60,
        qty: 1,
        image_url: '',
        category: 'Mains',
      },
    ],
    restaurant_id: 'r1',
    quote: okQuote,
  });

  beforeEach(() => {
    rankCalls = 0;
    created.length = 0;
  });

  it('asks for a pin before searching, and does not search', async () => {
    const result = await make(fakeDelivery({ coverage: 'missing' })).execute(
      'SEARCH_FOOD',
      { userId: 'u1', state: initialState(), args: { query: 'koshary' } },
    );
    expect(result.note).toBe('need_location');
    expect(result.prompt).toBe('delivery_details');
    expect(rankCalls).toBe(0);
  });

  it('says "we do not deliver there" instead of "no results"', async () => {
    const result = await make(
      fakeDelivery({ coverage: 'out_of_zone' }),
    ).execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'koshary' },
    });
    expect(result.note).toBe('out_of_zone');
    expect(result.view.food).toBeNull();
  });

  it('"next" on old dishes says every kitchen is closed', async () => {
    const result = await make(fakeDelivery({ coverage: 'all_closed' })).execute(
      'SHOW_NEXT_RECOMMENDATION',
      {
        userId: 'u1',
        state: viewing(),
        args: {},
      },
    );
    expect(result.note).toBe('all_closed');
    expect(result.opensAt).toBe('11:00');
    expect(result.view.food).toBeNull();
  });

  it('a vague message while every kitchen is closed says closed, not "what mood?"', async () => {
    const result = await make(fakeDelivery({ coverage: 'all_closed' })).execute(
      'ASK_CLARIFICATION',
      { userId: 'u1', state: initialState(), args: {} },
    );
    expect(result.note).toBe('all_closed');
    expect(result.opensAt).toBe('11:00');
    expect(result.state.mood_asked).toBe(false);
  });

  it('will not add a dish from a kitchen that cannot reach the pin', async () => {
    const result = await make(
      fakeDelivery({ quote: { in_range: false } }),
    ).execute('ADD_ITEM', { userId: 'u1', state: viewing(), args: {} });
    expect(result.note).toBe('out_of_zone');
    expect(result.state.cart).toHaveLength(0);
  });

  it('will not add a dish from a closed kitchen', async () => {
    const result = await make(fakeDelivery({ quote: { open: false } })).execute(
      'ADD_ITEM',
      { userId: 'u1', state: viewing(), args: {} },
    );
    expect(result.note).toBe('restaurant_closed');
  });

  it('asks for phone and address before placing, and places nothing', async () => {
    const result = await make(
      fakeDelivery({ profile: { phone: null } }),
    ).execute('CONFIRM_ORDER', { userId: 'u1', state: drafted(), args: {} });
    expect(result.note).toBe('need_details');
    expect(result.prompt).toBe('delivery_details');
    expect(created).toHaveLength(0);
  });

  it('re-checks range at confirm time (the pin may have moved)', async () => {
    const result = await make(
      fakeDelivery({ quote: { in_range: false } }),
    ).execute('CONFIRM_ORDER', { userId: 'u1', state: drafted(), args: {} });
    expect(result.note).toBe('out_of_zone');
    expect(created).toHaveLength(0);
  });

  it('refuses an order under the kitchen minimum', async () => {
    const result = await make(
      fakeDelivery({ quote: { min_order: 100 } }),
    ).execute('CONFIRM_ORDER', { userId: 'u1', state: drafted(), args: {} });
    expect(result.note).toBe('below_minimum');
    expect(result.view.order?.min_order).toBe(100);
    expect(created).toHaveLength(0);
  });

  it('flags a far pin, fake GPS and a first order for the restaurant', async () => {
    const result = await make(
      fakeDelivery({
        profile: { gps_gap_m: 2500, mocked: true, prior_orders: 0 },
      }),
    ).execute('CONFIRM_ORDER', { userId: 'u1', state: drafted(), args: {} });
    expect(result.view.type).toBe('order_confirmation');
    expect(created[0].flags).toEqual([
      'pin_far_from_gps',
      'mock_location',
      'first_order',
    ]);
    expect(created[0].distanceKm).toBe(2);
  });

  it('a tampered cart price is replaced by the menu price, not ordered', async () => {
    const state = drafted();
    state.cart = [{ ...state.cart[0], price: 0.01, qty: 20 }];
    const result = await make(fakeDelivery()).execute('CONFIRM_ORDER', {
      userId: 'u1',
      state,
      args: {},
    });
    expect(result.note).toBe('cart_changed');
    expect(result.state.cart[0].price).toBe(60);
    expect(result.view.order?.subtotal).toBe(1200);
    expect(created).toHaveLength(0);
  });

  it('drops dishes from another kitchen or no longer on the menu', async () => {
    const state = drafted();
    state.cart = [
      ...state.cart,
      { ...state.cart[0], menu_item_id: 'x', name: 'Other' },
      { ...state.cart[0], menu_item_id: 'gone', name: 'Gone' },
    ];
    const result = await make(fakeDelivery()).execute('CONFIRM_ORDER', {
      userId: 'u1',
      state,
      args: {},
    });
    expect(result.note).toBe('cart_changed');
    expect(result.state.cart.map((l) => l.menu_item_id)).toEqual(['a']);
    expect(created).toHaveLength(0);
  });

  it('a normal order carries no flags and the fresh delivery fee', async () => {
    const result = await make(
      fakeDelivery({ quote: { delivery_fee: 30 } }),
    ).execute('CONFIRM_ORDER', { userId: 'u1', state: drafted(), args: {} });
    expect(created[0].flags).toEqual([]);
    expect(result.view.order?.total).toBe(90);
  });
});

describe('mood: ask first, then listen', () => {
  const config = new ConfigService({ chat: { candidateLimit: 10 } });
  const menu = [
    { ...candidate('s', 'Salmon Roll', 400), tags: ['sushi', 'سوشي'] },
    { ...candidate('l', 'Lentil Soup', 120), tags: ['light', 'soup'] },
    { ...candidate('b', 'Mixed Grill', 600), tags: ['comfort', 'grill'] },
    { ...candidate('d', 'Om Ali', 90), tags: ['dessert', 'sweet'] },
  ];
  type Opts = {
    terms?: string[];
    exclude?: string[];
    avoid?: string[];
    maxPrice?: number | null;
    maxTotal?: number | null;
  };
  const calls: Opts[] = [];
  const hit = (c: Candidate, w: string) =>
    c.name.toLowerCase().includes(w) || c.tags.includes(w);
  const catalog = {
    rank: (_u: string, limit: number, opts: Opts = {}) => {
      calls.push(opts);
      return Promise.resolve(
        menu
          .filter((c) => !(opts.exclude ?? []).includes(c.menu_item_id))
          .filter((c) => !(opts.avoid ?? []).some((w) => hit(c, w)))
          .filter((c) => opts.maxPrice == null || c.price <= opts.maxPrice)
          .filter((c) => opts.maxTotal == null || c.price <= opts.maxTotal)
          .filter(
            (c) =>
              !(opts.terms ?? []).length ||
              (opts.terms ?? []).some((w) => hit(c, w)),
          )
          .slice(0, limit),
      );
    },
    logRecommendations: () => Promise.resolve([]),
    setOutcome: () => Promise.resolve(),
  } as unknown as CatalogRepo;
  const actions = new ActionsService(
    config,
    catalog,
    {} as OrderRepo,
    fakeDelivery(),
  );
  const decide = (message: string, state: ConversationState) =>
    decider.rules({ message, state, history: [] });
  const sushiShowing = (): ConversationState => ({
    ...initialState(),
    phase: 'VIEWING_RECOMMENDATION',
    mood_asked: true,
    candidates: [menu[0]],
    shown: ['s'],
  });

  beforeEach(() => (calls.length = 0));

  it('asks about the mood before the first dish when nothing was named', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'عايز اكل' },
    });
    expect(result.note).toBe('ask_mood');
    expect(result.view.food).toBeNull();
    expect(result.state.awaiting_mood).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it('asks only once per conversation', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), mood_asked: true },
      args: { query: 'عايز اكل' },
    });
    expect(result.note).not.toBe('ask_mood');
    expect(result.view.food).not.toBeNull();
  });

  it('does not ask when they named a dish', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'بفكر ف سوشي' },
    });
    expect(result.view.food?.name).toBe('Salmon Roll');
  });

  it('does not ask when they hand the choice over', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: { query: 'اقترح انت' },
    });
    expect(result.note).toBeUndefined();
    expect(result.view.food).not.toBeNull();
  });

  it('a tapped search skips the question', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: initialState(),
      args: {},
      tapped: true,
    });
    expect(result.view.food).not.toBeNull();
  });

  it('turns "خفيفة" into catalog words instead of searching the word itself', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), awaiting_mood: true, mood_asked: true },
      args: { query: 'حاجة خفيفة' },
    });
    expect(calls[0].terms).toContain('light');
    expect(calls[0].terms).not.toContain('خفيفة');
    expect(result.view.food?.name).toBe('Lentil Soup');
    expect(result.note).toBeUndefined();
    expect(result.state.awaiting_mood).toBe(false);
  });

  it('a bare "حلو" answering the mood question means sweet', async () => {
    expect(
      decide('حلو', { ...initialState(), awaiting_mood: true }).action,
    ).toBe('SEARCH_FOOD');
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), awaiting_mood: true, mood_asked: true },
      args: { query: 'حلو' },
    });
    expect(result.view.food?.name).toBe('Om Ali');
  });

  it('never shows a refused food again, even three "غيره" later', async () => {
    const d = decide('قلت مش عايز سوشي', sushiShowing());
    expect(d.action).toBe('SEARCH_FOOD');
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: sushiShowing(),
      args: d.args,
    });
    expect(result.view.food?.name).not.toBe('Salmon Roll');
    expect(result.state.avoid).toContain('سوشي');

    // Off the end of the list, the wider fetch still honours the refusal.
    const next = await actions.execute('SHOW_NEXT_RECOMMENDATION', {
      userId: 'u1',
      state: { ...result.state, shown: ['l', 'b', 'd'] },
      args: {},
    });
    expect(next.view.food?.name).not.toBe('Salmon Roll');
  });

  it('"غيره، عايز حاجة خفيفة" searches the new wish instead of the next card', () => {
    const d = decide('حلو بس غيره، عايز حاجة خفيفة', sushiShowing());
    expect(d.action).toBe('SEARCH_FOOD');
  });

  it('a bare "لا" to the dish on screen shows the next one', () => {
    expect(decide('لا', sushiShowing()).action).toBe(
      'SHOW_NEXT_RECOMMENDATION',
    );
  });

  it('a budget caps the price and sticks for the session', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), mood_asked: true },
      args: { query: 'حاجة تقيلة في حدود ٢٠٠ جنيه' },
    });
    expect(calls[0].maxTotal).toBe(200);
    expect(result.state.max_price).toBe(200);
    // Mixed Grill is 600, so the cap wins over "heavy".
    expect(result.view.food?.name).not.toBe('Mixed Grill');
  });

  it('reads refusals of a mood the other way round', () => {
    expect(readMood('مش عايز حاجة تقيلة').include).toContain('light');
    expect(readMood('حادق').avoid).toContain('dessert');
    expect(readMood('no seafood please').avoid).toContain('seafood');
    expect(readMood('احنا جماعة').include).toContain('sharing');
  });

  it('naming a refused food again takes the refusal back', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...sushiShowing(), avoid: ['سوشي'], shown: [] },
      args: { query: 'خلاص عايز سوشي' },
    });
    expect(result.state.avoid).not.toContain('سوشي');
    expect(result.view.food?.name).toBe('Salmon Roll');
  });
});

describe('what a first real chat ran into', () => {
  const config = new ConfigService({ chat: { candidateLimit: 10 } });
  const menu = [
    { ...candidate('p', 'Margherita Pizza', 180), tags: ['pizza', 'italian'] },
    { ...candidate('q', 'Penne Arrabbiata', 140), tags: ['pasta', 'italian'] },
    { ...candidate('k', 'Kofta', 120), tags: ['grill'] },
    { ...candidate('f', 'Family Platter', 650), tags: ['sharing', 'grill'] },
  ];
  type Opts = {
    terms?: string[];
    exclude?: string[];
    avoid?: string[];
    maxPrice?: number | null;
    maxTotal?: number | null;
  };
  const calls: Opts[] = [];
  const hit = (c: Candidate, w: string) =>
    c.name.toLowerCase().includes(w) || c.tags.includes(w);
  const catalog = {
    rank: (_u: string, limit: number, opts: Opts = {}) => {
      calls.push(opts);
      return Promise.resolve(
        menu
          .filter((c) => !(opts.exclude ?? []).includes(c.menu_item_id))
          .filter((c) => !(opts.avoid ?? []).some((w) => hit(c, w)))
          .filter((c) => opts.maxPrice == null || c.price <= opts.maxPrice)
          .filter((c) => opts.maxTotal == null || c.price <= opts.maxTotal)
          .filter(
            (c) =>
              !(opts.terms ?? []).length ||
              (opts.terms ?? []).some((w) => hit(c, w)),
          )
          .slice(0, limit),
      );
    },
    logRecommendations: () => Promise.resolve([]),
    setOutcome: () => Promise.resolve(),
  } as unknown as CatalogRepo;
  const actions = new ActionsService(
    config,
    catalog,
    {} as OrderRepo,
    fakeDelivery(),
  );
  const decide = (message: string, state: ConversationState) =>
    decider.rules({ message, state, history: [] });
  const drafting = (qty = 1): ConversationState => ({
    ...initialState(),
    phase: 'BUILDING_ORDER',
    mood_asked: true,
    restaurant_id: 'r1',
    quote: okQuote,
    cart: [
      {
        menu_item_id: 'k',
        name: 'Kofta',
        price: 120,
        qty,
        image_url: '',
        category: 'Mains',
      },
    ],
  });

  beforeEach(() => (calls.length = 0));

  it.each(['اهلا', 'السلام عليكم', 'hello'])(
    'answers "%s" with the mood question, not "not found"',
    async (query) => {
      const result = await actions.execute('SEARCH_FOOD', {
        userId: 'u1',
        state: initialState(),
        args: { query },
      });
      expect(result.note).toBe('ask_mood');
    },
  );

  it.each(['اقترح', 'اقترح عليا'])(
    'asks the mood before suggesting on "%s"',
    async (query) => {
      const result = await actions.execute('SEARCH_FOOD', {
        userId: 'u1',
        state: initialState(),
        args: { query },
      });
      expect(result.note).toBe('ask_mood');
    },
  );

  it('keeps a family platter out of a first guess for one person', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), mood_asked: true },
      args: { query: 'انت اختار' },
    });
    expect(result.view.food?.name).not.toBe('Family Platter');
  });

  it('reads "خصومات على البيتزا" as offers plus pizza', () => {
    const mood = readMood('عندكم خصومات على البيتزا؟');
    expect(mood.food).toEqual(['بيتزا']);
  });

  it('"مش عايز بيتزا" after Italian keeps the Italian search', async () => {
    const italian = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), mood_asked: true },
      args: { query: 'ايطالي' },
    });
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: italian.state,
      args: { query: 'no pizza' },
    });
    expect(result.view.food?.name).toBe('Penne Arrabbiata');
  });

  it('"أرخص" looks below the dish on screen, within the same ask', async () => {
    const italian = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), mood_asked: true },
      args: { query: 'italian' },
    });
    expect(italian.view.food?.price).toBe(180);
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: italian.state,
      args: { query: 'في حاجة أرخص؟' },
    });
    expect(result.view.food?.name).toBe('Penne Arrabbiata');
    expect(calls.at(-1)?.avoid).toContain('dessert');
    // Nothing Italian is cheaper than the penne: say so, no Kofta.
    const last = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: result.state,
      args: { query: 'أرخص' },
    });
    expect(last.note).toBe('no_cheaper');
    expect(last.view.food?.name).toBe('Penne Arrabbiata');
    expect(last.state.max_price).toBeNull();
  });

  it.each([
    ['عايز اتنين', 2],
    ['خليهم 3', 3],
    ['٤', 4],
    ['كمان واحد', 2],
    ['make it two', 2],
  ])('"%s" on a one-dish order sets the count to %i', (message, qty) => {
    const d = decide(message, drafting());
    expect(d.action).toBe('UPDATE_ITEM');
    expect(d.args.qty).toBe(qty);
  });

  it('a budget is not a quantity', () => {
    expect(decide('معايا 200', drafting()).action).not.toBe('UPDATE_ITEM');
  });

  it('"اتنين" with a dish on screen adds two', () => {
    const state: ConversationState = {
      ...initialState(),
      phase: 'VIEWING_RECOMMENDATION',
      candidates: [menu[2]],
    };
    const d = decide('عايز اتنين', state);
    expect(d.action).toBe('ADD_ITEM');
    expect(d.args.qty).toBe(2);
  });

  it('"تمام" on an open order shows it again', async () => {
    const result = await actions.execute('NO_ACTION', {
      userId: 'u1',
      state: drafting(2),
      args: {},
    });
    expect(result.note).toBe('ack_draft');
    expect(result.view.order?.items).toHaveLength(1);
  });

  it('"no kofta" while kofta waits in the order takes it out', async () => {
    const d = decide('no kofta', drafting());
    expect(d.action).toBe('SEARCH_FOOD');
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: drafting(),
      args: { query: 'no kofta' },
    });
    expect(result.state.cart).toHaveLength(0);
    expect(result.state.restaurant_id).toBeNull();
    expect(result.note).toBe('dropped');
    expect(result.view.food?.name).not.toBe('Kofta');
  });

  it.each(['الطلب', 'طلبي فين', 'my order'])(
    '"%s" with an empty order is a review, not a search',
    (message) => {
      expect(decide(message, initialState()).action).toBe('REVIEW_ORDER');
    },
  );

  it('refusing something else leaves the order alone', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: drafting(),
      args: { query: 'no pizza' },
    });
    expect(result.state.cart).toHaveLength(1);
    expect(result.note).not.toBe('dropped');
  });

  it('"حلو" with a dish on screen asks what next', async () => {
    const result = await actions.execute('NO_ACTION', {
      userId: 'u1',
      state: {
        ...initialState(),
        phase: 'VIEWING_RECOMMENDATION',
        candidates: [menu[2]],
      },
      args: {},
    });
    expect(result.note).toBe('ack_viewing');
  });
});
