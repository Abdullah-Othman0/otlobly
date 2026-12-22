import { eitherOr, readMood } from './mood';
import { NarratorService } from './narrator.service';
import { LlmService } from '../llm.service';
import { Candidate, View } from './state';

const dish = (name: string, price: number): Candidate => ({
  menu_item_id: name,
  restaurant_id: 'r',
  restaurant_name: 'بحر 24',
  name,
  description: '',
  image_url: '',
  price,
  category: '',
  tags: ['sharing'],
  score: 0,
  reasons: {},
  distance_km: 1,
  delivery_fee: 20,
});

describe('"X ولا Y"', () => {
  it('reads a choice between two kinds of food', () => {
    const pair = eitherOr('عندي عزومة وعايز صنية حلوة، سي فود ولا مشويات؟');
    expect(pair).not.toBeNull();
    expect(pair?.[1]).toContain('مشويات');
    expect(eitherOr('pizza or burger')).not.toBeNull();
  });

  it('is not a choice when both are refused or one side names nothing', () => {
    expect(eitherOr('مش عايز سمك ولا فراخ')).toBeNull();
    expect(eitherOr('عايز بيتزا ولا لا')).toBeNull();
    expect(eitherOr('عايز سي فود')).toBeNull();
    expect(eitherOr(null)).toBeNull();
  });

  it('keeps the head count from "بتاع ٨"', () => {
    expect(readMood('بتاع ٨').people).toBe(8);
  });

  it('compares both, counted for the crowd, with each name as given', async () => {
    const narrator = new NarratorService({
      enabled: false,
    } as unknown as LlmService);
    const food = dish('طبق سي فود عائلي يكفي 4-5', 1100);
    const text = await narrator.speak({
      message: 'سي فود ولا مشويات؟',
      action: 'SEARCH_FOOD',
      view: { type: 'food_card', food, order: null } as unknown as View,
      note: 'compare',
      lang: 'ar',
      detail: {
        people: 8,
        serves: 5,
        need: 2,
        planTotal: 2200,
        other: {
          name: 'مشويات مشكلة عائلي تكفي 4-5',
          price: 1250,
          restaurant: 'فحم 24',
          serves: 5,
          need: 2,
          planTotal: 2500,
        },
      },
    });
    expect(text).toContain('طبق سي فود عائلي يكفي 4-5');
    expect(text).toContain('مشويات مشكلة عائلي تكفي 4-5');
    expect(text).toContain('2200');
    expect(text).toContain('2500');
    expect(text).toContain('أنهي');
  });

  it('asks how many when no count is given', async () => {
    const narrator = new NarratorService({
      enabled: false,
    } as unknown as LlmService);
    const text = await narrator.speak({
      message: 'سي فود ولا مشويات؟',
      action: 'SEARCH_FOOD',
      view: {
        type: 'food_card',
        food: dish('طبق سي فود عائلي', 1100),
        order: null,
      } as unknown as View,
      note: 'compare',
      lang: 'ar',
      detail: {
        serves: 5,
        other: {
          name: 'مشويات مشكلة عائلي',
          price: 1250,
          restaurant: 'x',
          serves: 5,
        },
      },
    });
    expect(text).toContain('كام واحد');
    expect(text).toContain('ويكفي 5');
  });
});
