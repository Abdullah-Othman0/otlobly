import { servesOf, sortForGroup } from './actions.service';
import { readMood } from './mood';
import { NarratorService } from './narrator.service';
import { LlmService } from '../llm.service';
import { chatTitle } from '../chat.service';
import { Candidate, initialState, View } from './state';

const dish = (
  name: string,
  tags: string[],
  price = 100,
  description = '',
): Candidate => ({
  menu_item_id: name,
  restaurant_id: 'r',
  restaurant_name: 'بحر 24',
  name,
  description,
  image_url: '',
  price,
  category: '',
  tags,
  score: 0,
  reasons: {},
  distance_km: 1,
  delivery_fee: 20,
});

describe('a crowd ("عزومة")', () => {
  it('reads عزومة and صنية as a group, never as a food', () => {
    for (const t of [
      'عندي عزومة',
      'يسطا عزومة عايز اجيب اكل كتير لناس كتير',
      'مفيش صنية ١٠ افراد تبقا جمبري وسي فود',
    ]) {
      const m = readMood(t);
      expect(m.group).toBe(true);
      expect(m.food).not.toContain('عزومة');
      expect(m.food).not.toContain('صنية');
      expect(m.food).not.toContain('اجيب');
      expect(m.food).not.toContain('مفيش');
    }
    expect(readMood('مفيش صنية ١٠ افراد تبقا جمبري وسي فود').people).toBe(10);
    expect(readMood('عزومة لـ 12 مشويات').people).toBe(12);
    expect(readMood('عايز برجر').group).toBe(false);
  });

  it('reads how many a dish feeds', () => {
    expect(servesOf(dish('Seafood Family Platter (serves 4-5)', []))).toBe(5);
    expect(servesOf(dish('طبق سي فود عائلي يكفي 4-5', []))).toBe(5);
    expect(
      servesOf(dish('Egyptian Breakfast Box', [], 1, 'bread for two.')),
    ).toBe(2);
    expect(servesOf(dish('مشويات مشكلة لفردين', []))).toBe(2);
    expect(servesOf(dish('Fried Shrimp', []))).toBeNull();
  });

  it('puts the platter that covers the crowd in fewest units first', () => {
    const shrimp = dish('Fried Shrimp', ['seafood']);
    const forTwo = dish('Mixed Grill for Two', ['sharing']);
    const platter = dish('Seafood Family Platter (serves 4-5)', [
      'sharing',
      'family',
    ]);
    const sorted = sortForGroup([shrimp, forTwo, platter], 10);
    expect(sorted.map((c) => c.name)).toEqual([
      platter.name,
      forTwo.name,
      shrimp.name,
    ]);
  });

  it('titles the chat by the gathering, not the words typed', () => {
    const s = {
      ...initialState(),
      query: 'مفيش صنية ١٠ افراد تبقا جمبري وسي فود',
      people: 10,
      group: true,
    };
    expect(chatTitle(s, 'ar')).toBe('عزومة سي فود لـ 10');
    expect(chatTitle({ ...s, people: null, query: 'عندي عزومة' }, 'ar')).toBe(
      'عزومة',
    );
  });

  it('plans two platters for ten in its own words', async () => {
    const narrator = new NarratorService({
      enabled: false,
    } as unknown as LlmService);
    const food = dish('طبق سي فود عائلي يكفي 4-5', ['sharing'], 1100);
    const text = await narrator.speak({
      message: 'صنية ١٠ افراد',
      action: 'SEARCH_FOOD',
      view: { type: 'food_card', food, order: null } as unknown as View,
      note: 'group_plan',
      lang: 'ar',
      detail: { people: 10, serves: 5, need: 2, planTotal: 2200 },
    });
    expect(text).toContain('2 منه');
    expect(text).toContain('2200');
    expect(text).not.toMatch(/مفيش|مالناش/);
  });

  it('never mixes Arabic and Latin digits in a model reply', async () => {
    const narrator = new NarratorService({
      enabled: true,
      text: () => Promise.resolve('عندنا جمبري مقلي بـ ٢٩0 جنيه'),
    } as unknown as LlmService);
    const text = await narrator.speak({
      message: 'جمبري',
      action: 'SEARCH_FOOD',
      view: { type: 'text', food: null, order: null },
      lang: 'ar',
    });
    expect(text).toBe('عندنا جمبري مقلي بـ 290 جنيه');
  });
});
