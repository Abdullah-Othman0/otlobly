import { ConfigService } from '@nestjs/config';
import { ActionsService } from './actions.service';
import {
  DeciderService,
  pendingAnswer,
  readAdd,
  readGroup,
} from './decider.service';
import { LlmService } from '../llm.service';
import { CatalogRepo } from '../repos/catalog.repo';
import { OrderRepo } from '../repos/order.repo';
import { DeliveryRepo } from '../repos/delivery.repo';
import { dishRequest, readMood } from './mood';
import { Candidate, ConversationState, Quote, initialState } from './state';
import { chatTitle } from '../chat.service';

const dish = (
  id: string,
  name: string,
  price: number,
  restaurant = 'r1',
  kitchen = 'شام 24',
): Candidate => ({
  menu_item_id: id,
  restaurant_id: restaurant,
  restaurant_name: kitchen,
  name,
  description: '',
  image_url: '',
  price,
  category: 'Mains',
  tags: [],
  score: 50,
  reasons: {},
  distance_km: 1,
  delivery_fee: 20,
});

const fatta = dish('fatta', 'فتة شاورما', 90);
const koshary = dish('kosh', 'كشري كبير', 75, 'r2', 'مصر 24');
const hummus = dish('hum', 'حمص', 40);

const quoteFor = (kitchen: string): Quote => ({
  restaurant_name: kitchen,
  in_range: true,
  open: true,
  distance_km: 1,
  delivery_fee: 20,
  min_order: 0,
  eta_minutes: 30,
});

const delivery = {
  quote: (_u: string, rid: string) =>
    Promise.resolve(quoteFor(rid === 'r2' ? 'مصر 24' : 'شام 24')),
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

const byName: Record<string, Candidate> = { كشري: koshary, حمص: hummus };
const calls: Array<{ words: string[]; restaurantId?: string | null }> = [];
const catalog = {
  rank: () => Promise.resolve([fatta]),
  findByName: (
    _u: string,
    words: string[],
    opts: { restaurantId?: string | null },
  ) => {
    calls.push({ words, restaurantId: opts.restaurantId });
    return Promise.resolve(byName[words[0]] ?? null);
  },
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

/** A fatta already in the cart from شام 24, with a budget. */
const withFatta = (budget: number | null = null): ConversationState => ({
  ...initialState(),
  phase: 'BUILDING_ORDER',
  candidates: [fatta],
  cursor: 0,
  cart: [
    {
      menu_item_id: 'fatta',
      name: fatta.name,
      price: 90,
      qty: 1,
      image_url: '',
      category: 'Mains',
    },
  ],
  restaurant_id: 'r1',
  quote: quoteFor('شام 24'),
  max_price: budget,
});

describe('reading "زود X"', () => {
  it('reads the dish and drops the size and filler words', () => {
    expect(readAdd('زود كشري ميديم')).toEqual({ item: 'كشري ميديم' });
    expect(dishRequest('كشري ميديم').words).toEqual(['كشري']);
    expect(dishRequest('كشري ميديم').sizeWord).toBe('ميديم');
    expect(readAdd('ضيف 2 حمص')).toEqual({ item: '2 حمص', qty: 2 });
    expect(readAdd('زود')).toBeNull();
  });

  it('routes "زود كشري" to adding koshary, not the dish on screen', async () => {
    const d = await decider.decide({
      message: 'زود كشري ميديم',
      state: withFatta(),
      history: [],
    });
    expect(d?.action).toBe('ADD_ITEM');
    expect(d?.args.item).toBe('كشري ميديم');
  });

  it('reads yes and no to a held dish', () => {
    expect(pendingAnswer('أيوه', 'كشري كبير')).toBe('yes');
    expect(pendingAnswer('ملكش دعوة زود الكشري', 'كشري كبير')).toBe('yes');
    expect(pendingAnswer('لا خلاص', 'كشري كبير')).toBe('no');
    expect(pendingAnswer('لا عايز برجر', 'كشري كبير')).not.toBe('yes');
  });
});

describe('adding a dish to an open order', () => {
  it('never adds the shown dish when the named one is missing', async () => {
    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'ملوخية' },
    });
    expect(r.note).toBe('item_not_found');
    expect(r.state.cart).toHaveLength(1);
    expect(r.state.cart[0].qty).toBe(1);
  });

  it('looks in the open order kitchen first', async () => {
    calls.length = 0;
    await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'حمص' },
    });
    expect(calls[0].restaurantId).toBe('r1');
  });

  it('adds a dish from the same kitchen', async () => {
    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'حمص' },
    });
    expect(r.state.cart.map((l) => l.menu_item_id)).toEqual(['fatta', 'hum']);
  });

  it('asks before taking a dish from another kitchen, then starts over there on yes', async () => {
    const asked = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'كشري ميديم' },
    });
    expect(asked.note).toBe('other_kitchen');
    expect(asked.detail?.itemKitchen).toBe('مصر 24');
    expect(asked.detail?.orderKitchen).toBe('شام 24');
    expect(asked.state.cart).toHaveLength(1);
    expect(asked.state.pending?.reason).toBe('other_kitchen');

    const yes = await decider.decide({
      message: 'أيوه',
      state: asked.state,
      history: [],
    });
    expect(yes?.action).toBe('ADD_ITEM');
    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: asked.state,
      args: yes.args,
    });
    expect(r.state.cart.map((l) => l.menu_item_id)).toEqual(['kosh']);
    expect(r.state.restaurant_id).toBe('r2');
    expect(r.state.pending).toBeNull();
  });

  it('flags a size the kitchen does not have', async () => {
    byName['كشري'] = dish('kosh1', 'كشري كبير', 75);
    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'كشري ميديم' },
    });
    byName['كشري'] = koshary;
    expect(r.note).toBe('size_missing');
    expect(r.detail?.sizeAsked).toBe('ميديم');
  });
});

describe('going past the budget', () => {
  it('says by how much and asks, then adds on yes', async () => {
    const asked = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(120),
      args: { item: 'حمص' },
    });
    expect(asked.note).toBe('over_budget');
    expect(asked.detail?.total).toBe(150);
    expect(asked.detail?.over).toBe(30);
    expect(asked.state.cart).toHaveLength(1);

    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: asked.state,
      args: { confirm: true },
    });
    expect(r.state.cart).toHaveLength(2);
    expect(r.state.budget_waived).toBe(true);
  });

  it('leaves the order as it was on no', async () => {
    const asked = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(120),
      args: { item: 'حمص' },
    });
    const no = await decider.decide({
      message: 'لا خلاص',
      state: asked.state,
      history: [],
    });
    const r = await actions.execute(no.action, {
      userId: 'u',
      state: asked.state,
      args: no.args,
    });
    expect(r.state.cart).toHaveLength(1);
    expect(r.state.pending).toBeNull();
  });
});

describe('moods', () => {
  it('"جعان" alone is hunger, not a dish', () => {
    expect(readMood('جعان').hungryOnly).toBe(true);
    expect(readMood('جعان عايز برجر').hungryOnly).toBe(false);
  });
});

describe('chat titles', () => {
  it('names an order by its dishes and kitchen', () => {
    expect(chatTitle(withFatta(), 'ar')).toBe('طلب فتة شاورما من شام 24');
  });

  it('names a search by cuisine and budget', () => {
    const s = { ...initialState(), query: 'عايز اكل سوري', max_price: 200 };
    expect(chatTitle(s, 'ar')).toBe('أكل سوري في حدود 200');
  });

  it('keeps the old title when there is nothing to name', () => {
    expect(chatTitle(initialState(), 'ar')).toBeNull();
  });
});

/** Fatta on screen, nothing ordered yet. */
const viewingFatta = (): ConversationState => ({
  ...initialState(),
  phase: 'VIEWING_RECOMMENDATION',
  candidates: [fatta],
  cursor: 0,
});

describe('adding with nothing ordered yet', () => {
  it('puts the dish on screen in with a side from its kitchen', async () => {
    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: viewingFatta(),
      args: { item: 'حمص' },
    });
    expect(r.state.cart.map((l) => l.menu_item_id)).toEqual(['fatta', 'hum']);
    expect(r.detail?.alsoAdded).toBe(fatta.name);
  });

  it('adds only the named dish when it is from another kitchen', async () => {
    const r = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: viewingFatta(),
      args: { item: 'كشري' },
    });
    expect(r.state.cart.map((l) => l.menu_item_id)).toEqual(['kosh']);
  });
});

describe('done with nothing ordered', () => {
  const said = (message: string, state: ConversationState) =>
    decider.decide({ message, state, history: [], lang: 'ar' } as never);

  it('"لا خلاص" with an empty order ends politely, no search', async () => {
    const d = await said('لا خلاص', initialState());
    expect(d.action).toBe('NO_ACTION');
    expect(d.args.done).toBe(true);
  });

  it('a bare "لا" to a dish on screen is not "done"', async () => {
    const d = await said('لا', viewingFatta());
    expect(d.args.done).toBeUndefined();
  });
});

describe('taking a dish out', () => {
  it('never takes out a dish they did not name', async () => {
    const r = await actions.execute('REMOVE_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'البيبسي' },
    });
    expect(r.note).toBe('not_in_order');
    expect(r.state.cart).toHaveLength(1);
  });

  it('takes out the named dish and says which', async () => {
    const two = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'حمص' },
    });
    const r = await actions.execute('REMOVE_ITEM', {
      userId: 'u',
      state: two.state,
      args: { item: 'الحمص' },
    });
    expect(r.state.cart.map((l) => l.menu_item_id)).toEqual(['fatta']);
    expect(r.detail?.item).toBe('حمص');
  });
});

describe('quantities and groups', () => {
  it('"add it" and "زود ده" mean the dish on screen', () => {
    expect(readAdd('add it')).toEqual({ item: '' });
    expect(readAdd('زود ده')).toEqual({ item: '' });
    expect(readAdd('زود 2')).toEqual({ item: '', qty: 2 });
  });

  it('reads how many are eating', () => {
    expect(readGroup('احنا 4 أشخاص')).toBe(4);
    expect(readGroup("we're three")).toBe(3);
    expect(readGroup('عايز بيتزا')).toBeNull();
  });

  it('changes only the named line', async () => {
    const two = await actions.execute('ADD_ITEM', {
      userId: 'u',
      state: withFatta(),
      args: { item: 'حمص' },
    });
    const r = await actions.execute('UPDATE_ITEM', {
      userId: 'u',
      state: two.state,
      args: { item: 'الحمص', qty: 3 },
    });
    expect(r.state.cart.map((l) => l.qty)).toEqual([1, 3]);
    expect(r.detail).toMatchObject({ item: 'حمص', qty: 3 });
  });
});
