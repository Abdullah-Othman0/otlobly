import { LlmService } from '../llm.service';
import { NarratorService, clockTime } from './narrator.service';
import { View } from './state';

describe('every kitchen closed', () => {
  const view = { type: 'text', food: null, order: null } as View;

  it('says when the first kitchen opens, in Egyptian Arabic and English', async () => {
    const narrator = new NarratorService({
      enabled: false,
    } as unknown as LlmService);
    const ar = await narrator.speak({
      message: 'فطار',
      action: 'SEARCH_FOOD',
      view,
      note: 'all_closed',
      opensAt: '11:00',
    });
    expect(ar).toBe(
      'كل المطاعم اللي بتوصلك قافلة دلوقتي، وأول واحد بيفتح الساعة 11 الصبح.',
    );
    const en = await narrator.speak({
      message: 'breakfast',
      action: 'SEARCH_FOOD',
      view,
      note: 'all_closed',
      opensAt: '13:30',
      lang: 'en',
    });
    expect(en).toMatch(/opens at 1:30 PM/);
  });

  it('gives the model the opening time to use', async () => {
    let prompt = '';
    const narrator = new NarratorService({
      enabled: true,
      text: (_s: string, user: string) => {
        prompt = user;
        return Promise.resolve('ok');
      },
    } as unknown as LlmService);
    await narrator.speak({
      message: 'فطار',
      action: 'SEARCH_FOOD',
      view,
      note: 'all_closed',
      opensAt: '12:00',
    });
    expect(prompt).toContain('opens at 12 الضهر');
  });

  it('reads clock times the Egyptian way', () => {
    expect(clockTime('07:00', true)).toBe('7 الصبح');
    expect(clockTime('16:00', true)).toBe('4 العصر');
    expect(clockTime('21:15', true)).toBe('9:15 بالليل');
    expect(clockTime('00:00', false)).toBe('12 AM');
  });
});
