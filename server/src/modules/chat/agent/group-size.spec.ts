import { ConfigService } from '@nestjs/config';
import { ActionsService } from './actions.service';
import { DeciderService, readSizeSwap } from './decider.service';
import { LlmService } from '../llm.service';
import { CatalogRepo } from '../repos/catalog.repo';
import { OrderRepo } from '../repos/order.repo';
import { DeliveryRepo } from '../repos/delivery.repo';
import { readMood, readPeople } from './mood';
import { Candidate, ConversationState, initialState } from './state';

const koshary: Candidate = {
  menu_item_id: 'kosh',
  restaurant_id: 'r2',
  restaurant_name: 'مصر 24',
  name: 'كشري كبير',
  description: '',
  image_url: '',
  price: 75,
  category: 'Mains',
  tags: ['koshary'],
  score: 50,
  reasons: {},
  distance_km: 1,
  delivery_fee: 20,
};

const delivery = {
  quote: () =>
    Promise.resolve({
      restaurant_name: 'مصر 24',
      in_range: true,
      open: true,
      distance_km: 1,
      delivery_fee: 20,
      min_order: 0,
      eta_minutes: 30,
    }),
  coverage: () => Promise.resolve('ok'),
  nextOpening: () => Promise.resolve(null),
  profile: () =>
    Promise.resolve({
      has_location: true,
      phone: '01001234567',
      address_line: 'x',
      gps_gap_m: 1,
      mocked: false,
      prior_orders: 2,
    }),
} as unknown as DeliveryRepo;

const catalog = {
  rank: () => Promise.resolve([koshary]),
  // Only a large koshary on this menu, whatever size is asked for.
  findByName: () => Promise.resolve(koshary),
  variants: () => Promise.resolve([{ name: 'كشري كبير', price: 75 }]),
  menuLines: () => Promise.resolve([]),
  logRecommendations: () => Promise.resolve([]),
  setOutcome: () => Promise.resolve(),
} as unknown as CatalogRepo;

const actions = new ActionsService(
  new ConfigService({ chat: { candidateLimit: 10, taxRate: 0 } }),
  catalog,
  { create: () => Promise.resolve('o1') } as unknown as OrderRepo,
  delivery,
);
const decider = new DeciderService({ enabled: false } as unknown as LlmService);
const said = (message: string, state: ConversationState) =>
  decider.decide({ message, state, history: [], lang: 'ar' } as never);

const viewing = (people: number | null): ConversationState => ({
  ...initialState(),
  phase: 'VIEWING_RECOMMENDATION',
  candidates: [koshary],
  cursor: 0,
  people,
});

const ordered = (people: number | null): ConversationState => ({
  ...viewing(people),
  phase: 'BUILDING_ORDER',
  cart: [
    {
      menu_item_id: 'kosh',
      name: 'كشري كبير',
      price: 75,
      qty: 1,
      image_url: '',
      category: 'Mains',
    },
  ],
  restaurant_id: 'r2',
});

describe('how many are eating', () => {
  it('reads "تكفي ٥" as five people, not a dish called تكفي', () => {
    expect(readPeople('عايز وجبة تكفي ٥').people).toBe(5);
    expect(readPeople('احنا 4').people).toBe(4);
    expect(readPeople('for 3 people').people).toBe(3);
    expect(readPeople('عايز كشري').people).toBeNull();
    const mood = readMood('عايز وجبة تكفي ٥');
    expect(mood.people).toBe(5);
    expect(mood.food).toEqual([]);
  });

  it('searches for a group instead of a dish', async () => {
    const d = await said('عايز وجبة تكفي ٥', initialState());
    expect(d.action).toBe('SEARCH_FOOD');
  });

  it('asks whether to make an added dish one each', async () => {
    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: viewing(5),
      args: {},
      message: 'اعتمد',
    });
    expect(r.note).toBe('group_qty');
    expect(r.state.cart[0].qty).toBe(1);
    expect(r.state.pending).toMatchObject({ qty: 5, reason: 'group_qty' });
    const yes = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: r.state,
      args: { confirm: true },
    });
    expect(yes.state.cart[0].qty).toBe(5);
  });
});

describe('asking for another size', () => {
  it('reads "خلي الكشري وسط" as a size change, "زود" as an add', () => {
    expect(readSizeSwap('لا خلي الكشري وسط')).toBe(true);
    expect(readSizeSwap('وسط')).toBe(true);
    expect(readSizeSwap('زود كشري وسط')).toBe(false);
    expect(readSizeSwap('عايز كشري')).toBe(false);
  });

  it('never claims a change when the size does not exist', async () => {
    const d = await said('لا خلي الكشري وسط', ordered(null));
    expect(d.action).toBe('UPDATE_ITEM');
    const r = await actions.execute(d.action, {
      userId: 'u',
      state: ordered(null),
      args: d.args,
    });
    expect(r.note).toBe('size_unavailable');
    expect(r.state.cart).toEqual(ordered(null).cart);
    expect(r.detail?.sizes).toEqual(['كشري كبير (75 جنيه)']);
  });

  it('keeps the question about how many after a size answer', async () => {
    const r = await actions.execute('UPDATE_ITEM', {
      userId: 'u',
      state: ordered(5),
      args: { item: 'خلي الكشري وسط', size: true },
    });
    expect(r.note).toBe('size_unavailable');
    expect(r.state.pending).toMatchObject({ qty: 5, reason: 'group_qty' });
    expect(r.detail).toMatchObject({ people: 5, qty: 1 });
  });
});

describe('questions and answers', () => {
  it('"افهم أنا عايز إيه الأول" asks before picking', async () => {
    const d = await said('مش تفهم انا عايز ايه الاول؟', viewing(null));
    expect(d.action).toBe('ASK_CLARIFICATION');
    expect(d.args.ask).toBe(true);
  });

  it('a bare "اه" to "أأكده؟" places the order, never a search', async () => {
    const d = await said('اه', ordered(null));
    expect(d.action).toBe('CONFIRM_ORDER');
  });

  it('"مش عايز سوري" says it keeps away, not that none was found', async () => {
    const r = await actions.execute('SEARCH_FOOD', {
      userId: 'u',
      state: viewing(null),
      args: { query: 'مش عايز سوري' },
    });
    expect(r.note).toBe('avoiding');
  });

  it('"حادق" refuses nothing', async () => {
    const r = await actions.execute('SEARCH_FOOD', {
      userId: 'u',
      state: initialState(),
      args: { query: 'حادق' },
    });
    expect(r.note).not.toBe('avoiding');
  });
});
