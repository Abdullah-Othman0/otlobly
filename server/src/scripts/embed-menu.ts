// npm run embed — fills menu_items.embedding for every dish that has none.
// Run it after seeding the catalog and after a vendor adds dishes; until a
// dish is embedded it simply scores 0 on the semantic term, so a half-finished
// run leaves search working, just less clever about the rows it missed.

import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import configuration from '../config/configuration';
import { DbService } from '../modules/chat/db.service';
import { EmbeddingService } from '../modules/chat/embedding.service';

interface DishRow {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[] | null;
}

const BATCH = 50;

// What the customer types is a sentence, so give the model a sentence back
// rather than a column dump.
const describe = (d: DishRow): string =>
  [d.name, d.description, d.category, (d.tags ?? []).join(' ')]
    .filter(Boolean)
    .join('. ');

async function main(): Promise<void> {
  const config = new ConfigService(configuration());
  const embeddings = new EmbeddingService(config);
  if (!embeddings.enabled) {
    console.error('EMBEDDING_API_KEY is not set — nothing to do.');
    process.exit(1);
  }
  const db = new DbService(config);
  let done = 0;

  try {
    for (;;) {
      const batch = await db.query<DishRow>(
        `select id, name, description, category, tags
         from public.menu_items
         where embedding is null
         limit $1`,
        [BATCH],
      );
      if (!batch.rowCount) break;

      for (const dish of batch.rows) {
        const vector = await embeddings.embed(describe(dish));
        // Bailing beats looping: the same rows come back with embedding still
        // null, so a swallowed failure here would spin forever.
        if (!vector) {
          console.error(`failed to embed ${dish.name} (${dish.id}) — stopping`);
          process.exit(1);
        }
        await db.query(
          `update public.menu_items set embedding = $2::vector where id = $1`,
          [dish.id, vector],
        );
        done += 1;
      }
      console.log(`embedded ${done}…`);
    }
    console.log(done ? `done — ${done} dishes embedded` : 'nothing to embed');
  } finally {
    await db.onModuleDestroy();
  }
}

void main();
