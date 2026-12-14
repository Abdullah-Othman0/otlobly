import { DeciderService } from './decider.service';
import { readMood } from './mood';
import { initialState } from './state';
import { LlmService } from '../llm.service';

describe('cuisines', () => {
  it('maps a cuisine to its dishes and drops the cuisine word itself', () => {
    const mood = readMood('اكل سوري يبأف');
    expect(mood.cuisine).toEqual(
      expect.arrayContaining(['shawarma', 'manakish']),
    );
    expect(mood.food).toEqual([]);
    expect(mood.signal).toBe(true);
  });

  it('reads Arabic and English names of the same cuisine', () => {
    expect(readMood('مأكولات سورية').cuisine).toContain('shawarma');
    expect(readMood('something italian').cuisine).toContain('pizza');
    expect(readMood('عايز اكل مصري').cuisine).toContain('koshary');
  });

  it('avoids a cuisine they refused', () => {
    const mood = readMood('مش عايز سوري، عايز حاجة ايطالي');
    expect(mood.avoid).toContain('shawarma');
    expect(mood.cuisine).toContain('pizza');
    expect(mood.cuisine).not.toContain('shawarma');
  });

  it('sends a cuisine to search even when the model reads it as small talk', async () => {
    const json = jest.fn().mockResolvedValue({ action: 'NO_ACTION', args: {} });
    const llm = { enabled: true, json } as unknown as LlmService;
    const decision = await new DeciderService(llm).decide({
      message: 'سوري',
      state: initialState(),
      history: [],
    });
    expect(decision.action).toBe('SEARCH_FOOD');
    expect(json).not.toHaveBeenCalled();
  });
});
