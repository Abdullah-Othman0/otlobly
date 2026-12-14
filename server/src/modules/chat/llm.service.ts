import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const OPENROUTER_FREE = 'openrouter/free';
const COOL_DOWN_MS = 60_000;
// Reasoning models spend max_tokens on thinking before they write, and come
// back empty when it runs out. Free models behind openrouter/free often
// reason, so OpenRouter calls get this much room on top and low effort.
const REASONING_ROOM = 600;

// Transport only. Prompts belong to the services that own the decision
// (DeciderService) or the wording (NarratorService).
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);
  private readonly coolUntil = new Map<string, number>();

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string | null>('llm.apiKey'));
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

  /** Model ids in the order to try them. */
  private models(base: string): string[] {
    const primary =
      this.config.get<string>('llm.model') ?? 'google/gemma-4-26b-a4b-it:free';
    const raw = this.config.get<string | null>('llm.fallbackModels');
    // Free models on OpenRouter get rate-limited upstream at busy hours; its
    // free router picks whichever free model has room, at no cost.
    const fallbacks =
      raw == null
        ? base.includes('openrouter.ai')
          ? [OPENROUTER_FREE]
          : []
        : raw.trim().toLowerCase() === 'none'
          ? []
          : raw.split(',').map((m) => m.trim());
    return [...new Set([primary, ...fallbacks].filter(Boolean))];
  }

  private async complete(
    system: string,
    user: string,
    temperature: number,
    maxTokens: number,
  ): Promise<string | null> {
    const apiKey = this.config.get<string | null>('llm.apiKey');
    if (!apiKey) return null;
    const base =
      this.config.get<string>('llm.baseUrl') ?? 'https://openrouter.ai/api/v1';
    const models = this.models(base);
    const openRouter = base.includes('openrouter.ai');
    // A model that just said 429 is skipped for a minute, so every turn does
    // not pay for a refusal before reaching the one that works.
    const now = Date.now();
    const ready = models.filter((m) => (this.coolUntil.get(m) ?? 0) <= now);
    const order = ready.length ? ready : models;

    for (const [i, model] of order.entries()) {
      const last = i === order.length - 1;
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer':
              this.config.get<string>('llm.referer') ?? 'https://otlobly.app',
            'X-Title': this.config.get<string>('llm.title') ?? 'Otlobly',
          },
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: openRouter ? maxTokens + REASONING_ROOM : maxTokens,
            ...(openRouter
              ? { reasoning: { effort: 'low', exclude: true } }
              : {}),
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
          }),
          signal: AbortSignal.timeout(
            this.config.get<number>('llm.timeoutMs') ?? 12000,
          ),
        });
        if (!res.ok) {
          const body = await res.text();
          // Busy or down: the next model may answer. A bad key or a bad
          // request fails the same way on every model, so stop there.
          if (res.status === 429 || res.status >= 500) {
            if (res.status === 429) {
              this.coolUntil.set(model, Date.now() + COOL_DOWN_MS);
            }
            if (!last) {
              this.logger.warn(`llm ${model} ${res.status}, trying next`);
              continue;
            }
          }
          throw new Error(`${res.status} ${body}`);
        }
        const data = (await res.json()) as {
          choices?: {
            message?: { content?: string };
            finish_reason?: string;
          }[];
        };
        const content = String(data.choices?.[0]?.message?.content ?? '');
        if (content.trim()) return content;
        // An empty answer used to fall back to the rules without a trace.
        this.logger.warn(
          `llm ${model} empty reply (${data.choices?.[0]?.finish_reason ?? 'no finish_reason'})${last ? '' : ', trying next'}`,
        );
        if (!last) continue;
        return null;
      } catch (e) {
        // A timeout already cost the customer the full wait; do not stack a
        // second one on top. Fall back to the rules instead.
        this.logger.error(`llm call failed (${model}): ${String(e)}`);
        return null;
      }
    }
    return null;
  }
}
