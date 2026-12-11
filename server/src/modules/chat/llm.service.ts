import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Transport only. Prompts belong to the services that own the decision
// (DeciderService) or the wording (NarratorService).
@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);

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
    const model =
      this.config.get<string>('llm.model') ?? 'google/gemma-4-26b-a4b-it:free';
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
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
        signal: AbortSignal.timeout(
          this.config.get<number>('llm.timeoutMs') ?? 12000,
        ),
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const content = String(data.choices?.[0]?.message?.content ?? '');
      return content || null;
    } catch (e) {
      this.logger.error(`llm call failed: ${String(e)}`);
      return null;
    }
  }
}
