import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface Extracted {
  tags: string[];
  memory: { type: string; value: string; expires_at?: string | null }[];
}

export interface RankRow {
  menu_item_id: string;
  restaurant_id: string;
  name: string;
  description: string;
  image_url: string;
  price: number;
  category: string;
  tags: string[];
  final_score: number;
  reasons: Record<string, number>;
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name);

  constructor(private readonly config: ConfigService) {}

  async extract(message: string): Promise<Extracted> {
    const apiKey = this.config.get<string | null>('llm.apiKey');
    if (apiKey) {
      try {
        return await this.llmExtract(message);
      } catch (e) {
        this.logger.error(`llm extract failed, rules fallback: ${String(e)}`);
      }
    }
    return this.ruleExtract(message);
  }

  ruleExtract(message: string): Extracted {
    const lower = message.toLowerCase();
    const tags: string[] = [];
    const memory: Extracted['memory'] = [];

    const tagWords = [
      'spicy',
      'vegetarian',
      'vegan',
      'burger',
      'beef',
      'chicken',
      'healthy',
      'comfort',
      'korean',
      'egyptian',
      'premium',
      'budget',
      'light',
      'grill',
    ];
    for (const t of tagWords) if (lower.includes(t)) tags.push(t);

    const avoid = lower.match(
      /(?:no|don't|dont|avoid|allergic to|hate)\s+([a-z]+)/,
    );
    if (avoid?.[1])
      memory.push({ type: 'avoid', value: avoid[1], expires_at: null });

    const budget = lower.match(/(?:under|below|max|budget)\s*\$?\s*(\d+)/);
    if (budget?.[1]) memory.push({ type: 'budget', value: budget[1] });

    if (lower.includes('hungry') || lower.includes('starving')) {
      memory.push({
        type: 'hungry',
        value: 'true',
        expires_at: new Date(Date.now() + 4 * 3600_000).toISOString(),
      });
    }

    if (tags.length === 0 && !/another|else|no|different/.test(lower)) {
      tags.push('comfort');
    }
    return { tags, memory };
  }

  private llmConfig() {
    return {
      base:
        this.config.get<string>('llm.baseUrl') ??
        'https://openrouter.ai/api/v1',
      model:
        this.config.get<string>('llm.model') ??
        'google/gemma-4-26b-a4b-it:free',
      headers: {
        Authorization: `Bearer ${this.config.get<string | null>('llm.apiKey') ?? ''}`,
        'Content-Type': 'application/json',
        'HTTP-Referer':
          this.config.get<string>('llm.referer') ?? 'https://zawq.app',
        'X-Title': this.config.get<string>('llm.title') ?? 'Zawq',
      },
    };
  }

  private parseJsonObject(raw: string): Record<string, unknown> {
    const cleaned = raw.replace(/```json\n?|\n?```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end < start) return {};
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  }

  async llmExtract(message: string): Promise<Extracted> {
    const { base, model, headers } = this.llmConfig();
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 200,
        messages: [
          {
            role: 'system',
            content:
              'You extract food ordering intent. Reply with ONLY valid JSON, no markdown: {"tags":["spicy"],"memory":[{"type":"budget|avoid|hungry|with_friends|adventurous_hint","value":"string"}]}. tags = taste keywords (spicy, burger, vegetarian…). Empty arrays ok.',
          },
          { role: 'user', content: message },
        ],
      }),
      signal: AbortSignal.timeout(
        this.config.get<number>('llm.timeoutMs') ?? 12000,
      ),
    });
    if (!res.ok)
      throw new Error(`llm extract ${res.status} ${await res.text()}`);
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = String(data.choices?.[0]?.message?.content ?? '{}');
    const parsed = this.parseJsonObject(raw);
    const tags = parsed.tags;
    const memory = parsed.memory;
    return {
      tags: Array.isArray(tags) ? (tags as unknown[]).map(String) : [],
      memory: Array.isArray(memory)
        ? (memory as unknown[]).map((m) => {
            const row = m as { type: string; value: string };
            return { type: String(row.type), value: String(row.value) };
          })
        : [],
    };
  }

  async explain(
    message: string,
    top: RankRow | null,
    topN: RankRow[],
  ): Promise<string> {
    if (!top) {
      return "I couldn't find a match right now. Tell me a cuisine, mood, or budget and I'll try again.";
    }
    const apiKey = this.config.get<string | null>('llm.apiKey');
    if (apiKey) {
      try {
        return await this.llmExplain(message, top, topN);
      } catch (e) {
        this.logger.error(
          `llm explain failed, template fallback: ${String(e)}`,
        );
      }
    }
    const why = Object.entries(top.reasons ?? {})
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 2)
      .map(([k]) => k)
      .join(' + ');
    return `How about **${top.name}** ($${Number(top.price).toFixed(2)})? Picked for ${why || 'your taste'}.`;
  }

  private async llmExplain(
    message: string,
    top: RankRow,
    topN: RankRow[],
  ): Promise<string> {
    const { base, model, headers } = this.llmConfig();
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.7,
        max_tokens: 120,
        messages: [
          {
            role: 'system',
            content:
              'You are Zo, a food concierge. Reply ONLY with the customer-facing message. Never restate instructions. 1-2 short casual sentences. Name the dish and price, one why. Plain text only.',
          },
          {
            role: 'user',
            content: `Customer said: "${message}"\nRecommend: ${top.name} ($${Number(top.price).toFixed(2)}) — ${top.description}\nTags: ${(top.tags ?? []).join(', ')}\nAlso ranked: ${topN.map((r) => r.name).join(', ')}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(
        this.config.get<number>('llm.timeoutMs') ?? 12000,
      ),
    });
    if (!res.ok)
      throw new Error(`llm explain ${res.status} ${await res.text()}`);
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    let text = String(data.choices?.[0]?.message?.content ?? '').trim();
    if (
      /we need to|as zo|instructions|system prompt/i.test(text) &&
      text.includes(top.name)
    ) {
      const lines = text
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      text = lines.find((l) => l.includes(top.name) && l.length < 280) ?? text;
    }
    if (!text || /we need to respond|must not use/i.test(text)) {
      text = `I'd go with ${top.name} at $${Number(top.price).toFixed(2)} — fits what you asked for.`;
    }
    return text;
  }
}
