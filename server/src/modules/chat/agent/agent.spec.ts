import { ConfigService } from '@nestjs/config';
import { ActionsService, searchTerms } from './actions.service';
import { DeciderService } from './decider.service';
import { LlmService } from '../llm.service';
import { CatalogRepo } from '../repos/catalog.repo';
import { OrderRepo } from '../repos/order.repo';
import { Candidate, ConversationState, initialState } from './state';

const offlineLlm = { enabled: false } as unknown as LlmService;
const decider = new DeciderService(offlineLlm);

const candidate = (id: string, name: string, price = 20): Candidate => ({
  menu_item_id: id,
  restaurant_id: 'r1',
  restaurant_name: 'Zawq Kitchen',
  name,
  description: 'd',
  image_url: '',
  price,
  category: 'Mains',
  tags: [],
  score: 50,
  reasons: {},
});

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
});

describe('ActionsService transitions', () => {
  const config = new ConfigService({
    chat: {
      candidateLimit: 10,
      taxRate: 0.1,
      deliveryFee: 2.99,
      etaMinutes: 35,
    },
  });
  const catalog = {
    rank: () => Promise.resolve([candidate('a', 'Koshari', 12)]),
    findByName: () => Promise.resolve(null),
    logRecommendations: () => Promise.resolve(['log1']),
    setOutcome: () => Promise.resolve(),
  } as unknown as CatalogRepo;
  const orders = {
    create: () => Promise.resolve('order-1'),
  } as unknown as OrderRepo;
  const actions = new ActionsService(config, catalog, orders);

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
    // 12 + 10% tax + 2.99 delivery
    expect(result.view.order?.total).toBeCloseTo(16.19, 2);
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
  const actions = new ActionsService(config, catalog, {} as OrderRepo);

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

  it('loosens the filter instead of coming back empty', async () => {
    const result = await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), shown: ['a', 'b'] },
      args: { query: 'sushi' },
    });
    expect(calls.length).toBeGreaterThan(1);
    expect(result.view.food).not.toBeNull();
  });
});
