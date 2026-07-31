import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// A pgvector literal — '[0.1,-0.2,…]'. Returned as a string because that is
// what both the ranker and the backfill hand to Postgres; nothing in TypeScript
// ever does arithmetic on it.
export type VectorLiteral = string;

// ponytail: Map as the LRU, evicting insertion-order. "fried chicken" arrives
// again three messages later and re-searching costs another round trip
// otherwise. Swap for a real cache only if multiple server instances make the
// per-process hit rate too low to matter.
const CACHE_MAX = 500;

@Injectable()
export class EmbeddingService {
  private readonly logger = new Logger(EmbeddingService.name);
  private readonly cache = new Map<string, VectorLiteral>();

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string | null>('embedding.apiKey'));
  }

  /**
   * The query as a pgvector literal, or null when embeddings are off or the
   * call failed. Null is a first-class answer: rank_menu_items drops the
   * semantic term entirely rather than ranking everything as dissimilar, so
   * search keeps working on tags alone.
   */
  async embed(text: string): Promise<VectorLiteral | null> {
    const key = text.trim().toLowerCase();
    if (!key) return null;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const vector = await this.fetchVector(key);
    if (!vector) return null;
    this.remember(key, vector);
    return vector;
  }

  private async fetchVector(input: string): Promise<VectorLiteral | null> {
    const apiKey = this.config.get<string | null>('embedding.apiKey');
    if (!apiKey) return null;
    const base =
      this.config.get<string>('embedding.baseUrl') ??
      'https://api.openai.com/v1';
    const model =
      this.config.get<string>('embedding.model') ?? 'text-embedding-3-small';
    const dims = this.config.get<number>('embedding.dims') ?? 1536;
    try {
      const res = await fetch(`${base}/embeddings`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model, input }),
        signal: AbortSignal.timeout(
          this.config.get<number>('embedding.timeoutMs') ?? 8000,
        ),
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      const data = (await res.json()) as {
        data?: { embedding?: number[] }[];
      };
      const values = data.data?.[0]?.embedding;
      if (!Array.isArray(values)) throw new Error('no embedding in response');
      // menu_items.embedding is vector(1536); a mismatch would make Postgres
      // reject every search. Refuse here instead, with a message that says
      // which knob is wrong.
      if (values.length !== dims) {
        throw new Error(
          `model returned ${values.length} dims, EMBEDDING_DIMS is ${dims} — ` +
            'the migration and this setting must agree',
        );
      }
      return `[${values.join(',')}]`;
    } catch (e) {
      this.logger.error(`embedding call failed: ${String(e)}`);
      return null;
    }
  }

  private remember(key: string, value: VectorLiteral): void {
    if (this.cache.size >= CACHE_MAX) {
      const [oldest] = this.cache.keys();
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, value);
  }
}
