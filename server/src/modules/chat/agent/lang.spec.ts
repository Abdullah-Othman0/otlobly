import { ConfigService } from '@nestjs/config';
import { ActionsService } from './actions.service';
import { NarratorService } from './narrator.service';
import { LlmService } from '../llm.service';
import { CatalogRepo } from '../repos/catalog.repo';
import { OrderRepo } from '../repos/order.repo';
import { DbService } from '../../../db/db.service';
import { DeliveryRepo } from '../repos/delivery.repo';
import { View, initialState } from './state';

const row = {
  menu_item_id: 'm1',
  restaurant_id: 'r1',
  restaurant_name: 'Cairo Grill',
  restaurant_name_ar: 'مشويات القاهرة',
  name: 'Kofta',
  name_ar: 'كفتة',
  description: 'Grilled kofta',
  description_ar: 'كفتة مشوية',
  image_url: '',
  price: '120',
  category: 'Mains',
  tags: [],
  distance_km: '1',
  delivery_fee: '20',
  final_score: '50',
  reasons: {},
};

const catalogWith = (rows: Record<string, unknown>[]) => {
  const params: unknown[][] = [];
  const db = {
    query: (_sql: string, p: unknown[]) => {
      params.push(p);
      return Promise.resolve({ rows });
    },
  } as unknown as DbService;
  return { repo: new CatalogRepo(db), params };
};

describe('app language', () => {
  it('names dishes in Arabic by default and in English on request', async () => {
    const { repo } = catalogWith([row]);
    const [ar] = await repo.rank('u1', 1);
    expect(ar.name).toBe('كفتة');
    expect(ar.restaurant_name).toBe('مشويات القاهرة');
    expect(ar.description).toBe('كفتة مشوية');
    const [en] = await repo.rank('u1', 1, { lang: 'en' });
    expect(en.name).toBe('Kofta');
    expect(en.restaurant_name).toBe('Cairo Grill');
    expect(en.description).toBe('Grilled kofta');
  });

  it('falls back to the other language when one is empty', async () => {
    const { repo } = catalogWith([
      { ...row, name_ar: null, description_ar: null, restaurant_name: null },
    ]);
    const [ar] = await repo.rank('u1', 1);
    expect(ar.name).toBe('Kofta');
    expect(ar.description).toBe('Grilled kofta');
    const [en] = await repo.rank('u1', 1, { lang: 'en' });
    expect(en.restaurant_name).toBe('مشويات القاهرة');
  });

  it('passes the language from the chat to the search', async () => {
    const seen: unknown[] = [];
    const catalog = {
      rank: (_u: string, _l: number, opts: { lang?: string }) => {
        seen.push(opts.lang);
        return Promise.resolve([]);
      },
      logRecommendations: () => Promise.resolve([]),
    } as unknown as CatalogRepo;
    const delivery = {
      coverage: () => Promise.resolve('ok'),
    } as unknown as DeliveryRepo;
    const actions = new ActionsService(
      new ConfigService({ chat: { candidateLimit: 10 } }),
      catalog,
      {} as OrderRepo,
      delivery,
    );
    await actions.execute('SEARCH_FOOD', {
      userId: 'u1',
      state: { ...initialState(), mood_asked: true },
      args: { query: 'kofta' },
      lang: 'en',
    });
    expect(seen).toContain('en');
  });

  it('replies in the switch language even when the message is the other one', async () => {
    const narrator = new NarratorService({
      enabled: false,
    } as unknown as LlmService);
    const view = { type: 'text' } as View;
    const en = await narrator.speak({
      message: 'عايز اكل',
      action: 'SEARCH_FOOD',
      view,
      note: 'all_closed',
      lang: 'en',
    });
    expect(en).toMatch(/closed/);
    const ar = await narrator.speak({
      message: 'I want food',
      action: 'SEARCH_FOOD',
      view,
      note: 'all_closed',
      lang: 'ar',
    });
    expect(ar).toMatch(/قافلة/);
  });

  it('tells the model which language to answer in', async () => {
    let prompt = '';
    const narrator = new NarratorService({
      enabled: true,
      text: (_s: string, user: string) => {
        prompt = user;
        return Promise.resolve('ok');
      },
    } as unknown as LlmService);
    await narrator.speak({
      message: 'عايز اكل',
      action: 'SEARCH_FOOD',
      view: { type: 'text' } as View,
      lang: 'en',
    });
    expect(prompt).toContain('Reply in: English');
  });
});
