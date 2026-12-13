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
    expect(calls[0].terms).toEqual(['spicy']);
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

  it('loosens the filter instead of coming back empty', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), shown: ['a', 'b'] },
      args: { query: 'sushi' },
    });
    expect(calls.length).toBeGreaterThan(1);
    expect(result.view.food).not.toBeNull();
    // The stand-in dish is flagged so the reply says sushi wasn't found.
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
