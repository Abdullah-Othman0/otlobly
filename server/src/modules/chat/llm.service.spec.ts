import { ConfigService } from '@nestjs/config';
import { LlmService } from './llm.service';

const reply = (status: number, content = 'ok') =>
  Promise.resolve(
    new Response(
      status === 200
        ? JSON.stringify({ choices: [{ message: { content } }] })
        : '{"error":{"message":"busy"}}',
      { status },
    ),
  );

describe('LlmService fallback', () => {
  const realFetch = global.fetch;
  let tried: string[] = [];

  const make = (llm: Record<string, unknown>, statuses: number[]) => {
    tried = [];
    let i = 0;
    global.fetch = (_url: string, init: { body: string }) => {
      tried.push((JSON.parse(init.body) as { model: string }).model);
      return reply(statuses[i++] ?? 200, 'answer');
    };
    return new LlmService(
      new ConfigService({
        llm: {
          apiKey: 'k',
          baseUrl: 'https://openrouter.ai/api/v1',
          model: 'a:free',
          ...llm,
        },
      }),
    );
  };

  afterAll(() => (global.fetch = realFetch));

  it('tries the free router when the free model is rate-limited', async () => {
    const llm = make({}, [429, 200]);
    expect(await llm.text('s', 'u')).toBe('answer');
    expect(tried).toEqual(['a:free', 'openrouter/free']);
  });

  it('skips a rate-limited model on the next call', async () => {
    const llm = make({}, [429, 200, 200]);
    await llm.text('s', 'u');
    tried = [];
    expect(await llm.text('s', 'u')).toBe('answer');
    expect(tried).toEqual(['openrouter/free']);
  });

  it('uses the configured fallbacks in order', async () => {
    const llm = make({ fallbackModels: 'b, c' }, [503, 429, 200]);
    expect(await llm.text('s', 'u')).toBe('answer');
    expect(tried).toEqual(['a:free', 'b', 'c']);
  });

  it('does not retry a bad key on another model', async () => {
    const llm = make({}, [401, 200]);
    expect(await llm.text('s', 'u')).toBeNull();
    expect(tried).toEqual(['a:free']);
  });

  it('"none" turns the fallback off', async () => {
    const llm = make({ fallbackModels: 'none' }, [429, 200]);
    expect(await llm.text('s', 'u')).toBeNull();
    expect(tried).toEqual(['a:free']);
  });

  it('adds no OpenRouter router when talking to another provider', async () => {
    const llm = make({ baseUrl: 'https://api.openai.com/v1' }, [429, 200]);
    expect(await llm.text('s', 'u')).toBeNull();
    expect(tried).toEqual(['a:free']);
  });
});
