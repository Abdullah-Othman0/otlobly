import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const OPENROUTER_FREE = 'openrouter/free';
// A free model that says 429 usually stays limited for a while; skipping it
// saves a wasted call and a second of waiting on every message.
const COOL_DOWN_MS = 10 * 60_000;
// Reasoning models spend max_tokens on thinking before they write, and come
// back empty when it runs out. Free models behind openrouter/free often
// reason, and Gemini's and Groq's models always do, so all get this much room
// on top and low effort.
const REASONING_ROOM = 600;

type Kind = 'openrouter' | 'gemini' | 'groq' | 'other';

interface Provider {
  name: string;
  kind: Kind;
  base: string;
  apiKey: string;
  models: string[];
}

/** What one provider's chain came to. `next`: try the next provider. */
type Outcome = { content: string } | 'next' | 'stop';

const list = (raw: string | null | undefined): string[] =>
  (raw ?? '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

// Transport only. Prompts belong to the services that own the decision
// (DeciderService) or the wording (NarratorService).
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly coolUntil = new Map<string, number>();

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return this.providers().length > 0;
  }

  /** Free text, or null when the LLM is off or failed — callers template it. */
  async text(
    system: string,
    user: string,
    opts: { maxTokens?: number; temperature?: number } = {},
  ): Promise<string | null> {
    const raw = await this.complete(
      system,
      user,
      opts.temperature ?? 0.6,
      opts.maxTokens ?? 160,
    );
    const trimmed = raw?.trim();
    return trimmed ? trimmed : null;
  }

  /** Parsed JSON object, or null on any failure — callers fall back to rules. */
  async json(
    system: string,
    user: string,
    maxTokens = 300,
  ): Promise<Record<string, unknown> | null> {
    const raw = await this.complete(system, user, 0, maxTokens);
    if (!raw) return null;
    const cleaned = raw.replace(/```json\n?|\n?```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end < start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<
        string,
        unknown
      >;
    } catch (e) {
      this.logger.warn(`llm json parse failed: ${String(e)}`);
      return null;
    }
  }

  /** Providers in the order to try them; one without a key is left out. */
  private providers(): Provider[] {
    const out: Provider[] = [];
    const apiKey = this.config.get<string | null>('llm.apiKey');
    const gemini = this.backup(
      'gemini',
      'https://generativelanguage.googleapis.com/v1beta/openai',
    );
    let freeRouter: Provider | null = null;
    if (apiKey) {
      const base =
        this.config.get<string>('llm.baseUrl') ??
        'https://openrouter.ai/api/v1';
      const kind: Kind = base.includes('openrouter.ai')
        ? 'openrouter'
        : 'other';
      let models = this.primaryModels(kind);
      // openrouter/free hands the prompt to whichever free model has room,
      // often a small one that writes broken Arabic. With Gemini set, it goes
      // after every Gemini model instead of before.
      if (gemini && models.length > 1 && models.includes(OPENROUTER_FREE)) {
        models = models.filter((m) => m !== OPENROUTER_FREE);
        freeRouter = {
          name: 'openrouter',
          kind: 'openrouter',
          base,
          apiKey,
          models: [OPENROUTER_FREE],
        };
      }
      // Gemini's first model (Flash Lite: 15 a minute, 500 a day free) goes
      // ahead of the free OpenRouter model, which is often rate-limited.
      if (gemini) out.push({ ...gemini, models: gemini.models.slice(0, 1) });
      out.push({
        name: kind === 'openrouter' ? 'openrouter' : 'primary',
        kind,
        base,
        apiKey,
        models,
      });
    }
    // Backups, each left out until its key is set. Without a primary key,
    // Gemini is tried whole here; with one, only its later models are left.
    if (gemini) {
      const later = apiKey ? gemini.models.slice(1) : gemini.models;
      if (later.length) out.push({ ...gemini, models: later });
    }
    if (freeRouter) out.push(freeRouter);
    const groq = this.backup('groq', 'https://api.groq.com/openai/v1');
    if (groq) out.push(groq);
    return out;
  }

  private backup(kind: 'gemini' | 'groq', fallbackBase: string) {
    const key = this.config.get<string | null>(`llm.${kind}.apiKey`);
    const models = list(this.config.get<string>(`llm.${kind}.models`));
    if (!key || !models.length) return null;
    const base = (
      this.config.get<string>(`llm.${kind}.baseUrl`) ?? fallbackBase
    ).replace(/\/+$/, '');
    return { name: kind, kind, base, apiKey: key, models } as Provider;
  }

  /** Model ids for the first provider, in the order to try them. */
  private primaryModels(kind: Kind): string[] {
    const primary =
      this.config.get<string>('llm.model') ?? 'google/gemma-4-26b-a4b-it:free';
    const raw = this.config.get<string | null>('llm.fallbackModels');
    // Free models on OpenRouter get rate-limited upstream at busy hours; its
    // free router picks whichever free model has room, at no cost.
    const fallbacks =
      raw == null
        ? kind === 'openrouter'
          ? [OPENROUTER_FREE]
          : []
        : raw.trim().toLowerCase() === 'none'
          ? []
          : list(raw);
    return [...new Set([primary, ...fallbacks].filter(Boolean))];
  }

  private async complete(
    system: string,
    user: string,
    temperature: number,
    maxTokens: number,
  ): Promise<string | null> {
    // A provider whose every model just said 429 is skipped while it cools
    // down, unless all of them are cooling, so a call is always made.
    const now = Date.now();
    const all = this.providers();
    const warm = all.filter((p) =>
      p.models.some((m) => (this.coolUntil.get(`${p.name}:${m}`) ?? 0) <= now),
    );
    for (const provider of warm.length ? warm : all) {
      const outcome = await this.tryProvider(
        provider,
        system,
        user,
        temperature,
        maxTokens,
      );
      if (outcome === 'stop') return null;
      if (outcome !== 'next') return outcome.content;
    }
    return null;
  }

  private async tryProvider(
    p: Provider,
    system: string,
    user: string,
    temperature: number,
    maxTokens: number,
  ): Promise<Outcome> {
    // A model that just said 429 is skipped for a minute, so every turn does
    // not pay for a refusal before reaching the one that works.
    const key = (m: string) => `${p.name}:${m}`;
    const now = Date.now();
    const ready = p.models.filter(
      (m) => (this.coolUntil.get(key(m)) ?? 0) <= now,
    );
    const order = ready.length ? ready : p.models;

    for (const [i, model] of order.entries()) {
      const last = i === order.length - 1;
      let res: Response;
      try {
        res = await fetch(`${p.base}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${p.apiKey}`,
            'Content-Type': 'application/json',
            ...(p.kind === 'openrouter'
              ? {
                  'HTTP-Referer':
                    this.config.get<string>('llm.referer') ??
                    'https://otlobly.app',
                  'X-Title': this.config.get<string>('llm.title') ?? 'Otlobly',
                }
              : {}),
          },
          body: JSON.stringify(
            this.body(p.kind, model, system, user, temperature, maxTokens),
          ),
          signal: AbortSignal.timeout(
            this.config.get<number>('llm.timeoutMs') ?? 12000,
          ),
        });
      } catch (e) {
        // A timeout already cost the customer the full wait; do not stack a
        // second one on top. Fall back to the rules instead.
        this.logger.error(`llm ${p.name} ${model} failed: ${String(e)}`);
        return 'stop';
      }

      if (!res.ok) {
        const body = (await res.text().catch(() => '')).slice(0, 300);
        // Busy, down or out of free calls: the next model, or the next
        // provider, may answer. A bad key or a bad request fails the same
        // way on every model of this provider, so leave it for the next one.
        const busy = res.status === 429 || res.status >= 500;
        if (res.status === 429) {
          this.coolUntil.set(key(model), Date.now() + COOL_DOWN_MS);
        }
        if (busy && !last) {
          this.logger.warn(`llm ${p.name} ${model} ${res.status}, trying next`);
          continue;
        }
        this.logger.warn(`llm ${p.name} ${model} ${res.status} ${body}`);
        return 'next';
      }

      let content = '';
      let finish = 'no finish_reason';
      try {
        const data = (await res.json()) as {
          choices?: {
            message?: { content?: string };
            finish_reason?: string;
          }[];
        };
        content = String(data.choices?.[0]?.message?.content ?? '');
        finish = data.choices?.[0]?.finish_reason ?? finish;
      } catch (e) {
        this.logger.warn(`llm ${p.name} ${model} bad body: ${String(e)}`);
      }
      if (content.trim()) {
        this.logger.log(`llm answered by ${p.name} ${model}`);
        return { content };
      }
      // An empty answer used to fall back to the rules without a trace.
      this.logger.warn(
        `llm ${p.name} ${model} empty reply (${finish})${last ? '' : ', trying next'}`,
      );
      if (!last) continue;
      return 'next';
    }
    return 'next';
  }

  private body(
    kind: Kind,
    model: string,
    system: string,
    user: string,
    temperature: number,
    maxTokens: number,
  ): Record<string, unknown> {
    const reasoning =
      kind === 'openrouter'
        ? { reasoning: { effort: 'low', exclude: true } }
        : kind === 'groq' || kind === 'gemini'
          ? { reasoning_effort: 'low' }
          : {};
    return {
      model,
      temperature,
      max_tokens: kind === 'other' ? maxTokens : maxTokens + REASONING_ROOM,
      ...reasoning,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
  }
}
