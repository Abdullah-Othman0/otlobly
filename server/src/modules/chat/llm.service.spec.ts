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
  let bodies: Record<string, unknown>[] = [];

  const make = (llm: Record<string, unknown>, statuses: number[]) => {
    tried = [];
    bodies = [];
    let i = 0;
    global.fetch = (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as { model: string };
      tried.push(body.model);
      bodies.push(body);
      const status = statuses[i++] ?? 200;
      // 204 stands for a 200 whose answer is empty.
      return status === 204 ? reply(200, '') : reply(status, 'answer');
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

  it('moves on when a model answers with nothing', async () => {
    const llm = make({}, [204, 200]);
    expect(await llm.text('s', 'u')).toBe('answer');
    expect(tried).toEqual(['a:free', 'openrouter/free']);
  });

  it('gives OpenRouter models room to reason', async () => {
    const llm = make({}, [200]);
    await llm.text('s', 'u', { maxTokens: 100 });
    expect(bodies[0]).toMatchObject({
      max_tokens: 700,
      reasoning: { effort: 'low', exclude: true },
    });
  });

  it('sends no reasoning settings to another provider', async () => {
    const llm = make({ baseUrl: 'https://api.openai.com/v1' }, [200]);
    await llm.text('s', 'u', { maxTokens: 100 });
    expect(bodies[0].max_tokens).toBe(100);
    expect(bodies[0].reasoning).toBeUndefined();
  });
});
