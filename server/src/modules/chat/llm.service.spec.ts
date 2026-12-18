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
  let urls: string[] = [];

  const make = (llm: Record<string, unknown>, statuses: number[]) => {
    tried = [];
    bodies = [];
    urls = [];
    let i = 0;
    global.fetch = (url: string, init: { body: string }) => {
      urls.push(url);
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

  describe('Groq as second provider', () => {
    const groq = {
      apiKey: 'g',
      baseUrl: 'https://api.groq.com/openai/v1',
      models: 'openai/gpt-oss-120b,openai/gpt-oss-20b',
    };

    it('takes over when OpenRouter is out of free calls', async () => {
      const llm = make({ groq }, [429, 429, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual([
        'a:free',
        'openrouter/free',
        'openai/gpt-oss-120b',
      ]);
      expect(urls[2]).toBe('https://api.groq.com/openai/v1/chat/completions');
    });

    it('tries its second model when the first is busy', async () => {
      const llm = make({ groq, fallbackModels: 'none' }, [429, 429, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual([
        'a:free',
        'openai/gpt-oss-120b',
        'openai/gpt-oss-20b',
      ]);
    });

    it('takes over after a bad OpenRouter key or an empty answer', async () => {
      let llm = make({ groq, fallbackModels: 'none' }, [401, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      llm = make({ groq, fallbackModels: 'none' }, [204, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['a:free', 'openai/gpt-oss-120b']);
    });

    it('is not called when OpenRouter answers', async () => {
      const llm = make({ groq }, [200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['a:free']);
    });

    it('is skipped cleanly without a key', async () => {
      const llm = make({ groq: { ...groq, apiKey: null } }, [429, 429, 200]);
      expect(await llm.text('s', 'u')).toBeNull();
      expect(tried).toEqual(['a:free', 'openrouter/free']);
    });

    it('works alone when only the Groq key is set', async () => {
      const llm = make({ apiKey: null, groq }, [200]);
      expect(llm.enabled).toBe(true);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['openai/gpt-oss-120b']);
    });

    it('sends Groq its own reasoning setting and nothing of OpenRouter', async () => {
      const llm = make({ groq, fallbackModels: 'none' }, [429, 200]);
      await llm.text('s', 'u', { maxTokens: 100 });
      expect(bodies[1]).toMatchObject({
        max_tokens: 700,
        reasoning_effort: 'low',
      });
      expect(bodies[1].reasoning).toBeUndefined();
    });
  });

  describe('Gemini Flash Lite first, then OpenRouter, then the rest', () => {
    const gemini = {
      apiKey: 'm',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      models: 'gemini-3.5-flash-lite,gemini-3.8-flash',
    };
    const groq = {
      apiKey: 'g',
      baseUrl: 'https://api.groq.com/openai/v1',
      models: 'openai/gpt-oss-120b',
    };

    it('asks Flash Lite first', async () => {
      const llm = make({ gemini, groq }, [200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['gemini-3.5-flash-lite']);
      expect(urls[0]).toBe(
        'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      );
      expect(bodies[0]).toMatchObject({ reasoning_effort: 'low' });
      expect(bodies[0].reasoning).toBeUndefined();
    });

    it('goes to the OpenRouter model when Flash Lite is busy', async () => {
      const llm = make({ gemini, groq }, [429, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['gemini-3.5-flash-lite', 'a:free']);
      expect(urls[1]).toBe('https://openrouter.ai/api/v1/chat/completions');
    });

    it('then Gemini Flash, then the random free model, then Groq', async () => {
      const llm = make({ gemini, groq }, [429, 429, 429, 429, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual([
        'gemini-3.5-flash-lite',
        'a:free',
        'gemini-3.8-flash',
        'openrouter/free',
        'openai/gpt-oss-120b',
      ]);
    });

    it('goes on after an empty Flash Lite reply', async () => {
      const llm = make({ gemini }, [204, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['gemini-3.5-flash-lite', 'a:free']);
    });

    it('skips a rate-limited Flash Lite on the next call', async () => {
      const llm = make({ gemini, fallbackModels: 'none' }, [429, 200, 200]);
      await llm.text('s', 'u');
      await llm.text('s', 'u');
      expect(tried).toEqual(['gemini-3.5-flash-lite', 'a:free', 'a:free']);
    });

    it('hands over to Groq when its key is bad', async () => {
      const llm = make(
        { gemini, groq, fallbackModels: 'none' },
        [401, 429, 401, 200],
      );
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual([
        'gemini-3.5-flash-lite',
        'a:free',
        'gemini-3.8-flash',
        'openai/gpt-oss-120b',
      ]);
    });

    it('tries both Gemini models in order when it is the only provider', async () => {
      const llm = make({ apiKey: null, gemini }, [429, 200]);
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['gemini-3.5-flash-lite', 'gemini-3.8-flash']);
    });

    it('is skipped cleanly without a key', async () => {
      const llm = make(
        { gemini: { ...gemini, apiKey: null }, groq, fallbackModels: 'none' },
        [429, 200],
      );
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(tried).toEqual(['a:free', 'openai/gpt-oss-120b']);
    });

    it('accepts a base URL with a trailing slash', async () => {
      const llm = make(
        {
          apiKey: null,
          gemini: { ...gemini, baseUrl: `${gemini.baseUrl}/` },
        },
        [200],
      );
      expect(await llm.text('s', 'u')).toBe('answer');
      expect(urls[0]).toBe(
        'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      );
    });
  });
});
