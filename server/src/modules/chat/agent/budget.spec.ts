import { DeciderService } from './decider.service';
import { asksOffers, readMood } from './mood';
import { initialState } from './state';
import { LlmService } from '../llm.service';

describe('budgets and offers', () => {
  it('reads "معايا ٢٠٠ جنيه" as a budget, not a dish', () => {
    const mood = readMood('معايا ٢٠٠ جنيه');
    expect(mood.maxPrice).toBe(200);
    expect(mood.food).toEqual([]);
  });

  it('reads a bare amount as a budget', () => {
    const mood = readMood('٢٢٠ ومش مزود');
    expect(mood.maxPrice).toBe(220);
    expect(mood.food).toEqual([]);
  });

  it('keeps the dish next to a budget', () => {
    const mood = readMood('عايز سمك في حدود 200');
    expect(mood.maxPrice).toBe(200);
    expect(mood.food).toEqual(['سمك']);
  });

  it('never reads a small number as a budget', () => {
    expect(readMood('2').maxPrice).toBeNull();
  });

  it('knows an offers question and keeps "عروض" out of dish names', () => {
    expect(asksOffers('عروض عندك؟')).toBe(true);
    expect(asksOffers('any offers?')).toBe(true);
    expect(asksOffers('عايز بيتزا')).toBe(false);
    expect(readMood('عروض عندك؟').food).toEqual([]);
  });

  it.each(['معايا ٢٠٠ جنيه', '٢٢٠ ومش مزود', 'عروض عندك؟'])(
    'routes "%s" by rules, not the model',
    async (message) => {
      const json = jest
        .fn()
        .mockResolvedValue({ action: 'NO_ACTION', args: {} });
      const llm = { enabled: true, json } as unknown as LlmService;
      const decision = await new DeciderService(llm).decide({
        message,
        state: initialState(),
        history: [],
      });
      expect(decision.action).toBe('SEARCH_FOOD');
      expect(json).not.toHaveBeenCalled();
    },
  );
});
