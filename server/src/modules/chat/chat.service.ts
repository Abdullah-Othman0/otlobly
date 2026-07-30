import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DbService } from './db.service';
import { LlmService, RankRow } from './llm.service';

interface SendArgs {
  userId: string;
  email?: string;
  sessionId: string;
  content: string;
}

interface FoodResult {
  id: string;
  name: string;
  description: string;
  image_url: string;
  price: number;
  category: string;
  tags: string[];
  restaurant_id: string;
  restaurant_name: string;
  score: number;
}

interface CandidateResult {
  id: string;
  name: string;
  score: number;
  reasons: Record<string, number>;
}

export interface SendMessageResult {
  message: string;
  food: FoodResult | null;
  candidates: CandidateResult[];
  log_ids: string[];
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly db: DbService,
    private readonly llm: LlmService,
    private readonly config: ConfigService,
  ) {}

  async send(args: SendArgs): Promise<SendMessageResult> {
    const { userId, email, sessionId, content } = args;

    await this.db.query(
      `insert into public.users (id, email)
       values ($1, $2)
       on conflict (id) do nothing`,
      [userId, email ?? null],
    );

    await this.db.query(
      `insert into public.chat_messages (user_id, session_id, role, content, type)
       values ($1, $2, 'user', $3, 'text')`,
      [userId, sessionId, content],
    );

    const extracted = await this.llm.extract(content);
    // ponytail: upsert_taste_tag/write_memory RPCs use auth.uid(), which is NULL
    // over the pooler; write the same rows directly with explicit user_id
    for (const tag of extracted.tags) {
      await this.db.query(
        `insert into public.taste_tags (user_id, tag, weight, parent_tag, updated_at)
         values ($1, lower(trim($2)), 1, null, now())
         on conflict (user_id, tag) do update
           set weight = public.taste_tags.weight + excluded.weight,
               updated_at = now()`,
        [userId, tag],
      );
    }
    for (const mem of extracted.memory) {
      await this.db.query(
        `insert into public.conversation_memory (user_id, type, value, source, expires_at)
         values ($1, $2, $3, 'chat', $4)`,
        [userId, mem.type, mem.value, mem.expires_at ?? null],
      );
    }

    const rankRes = await this.db.query<RankRow>(
      `select * from public.rank_menu_items($1, 5)`,
      [userId],
    );
    const rows = rankRes.rows ?? [];
    if (!rows.length) {
      const empty = await this.llm.explain(content, null, []);
      const capMsg = empty.slice(0, 1000);
      await this.db.query(
        `insert into public.chat_messages (user_id, session_id, role, content, type)
         values ($1, $2, 'assistant', $3, 'text')`,
        [userId, sessionId, capMsg],
      );
      return { message: empty, food: null, candidates: [], log_ids: [] };
    }

    const top = rows[0];

    const reply = (
      await this.llm.explain(content, top, rows.slice(0, 3))
    ).slice(0, 1000);

    const logIds: string[] = [];
    for (const row of rows.slice(0, 3)) {
      const lr = await this.db.query<{ id: string }>(
        `insert into public.recommendation_log (user_id, menu_item_id, final_score)
         values ($1, $2, $3)
         returning id`,
        [userId, row.menu_item_id, row.final_score],
      );
      if (lr.rows[0]?.id) logIds.push(String(lr.rows[0].id));
    }

    const food: FoodResult | null = top
      ? {
          id: top.menu_item_id,
          name: top.name,
          description: top.description,
          image_url: top.image_url,
          price: Number(top.price),
          category: top.category,
          tags: top.tags ?? [],
          restaurant_id: top.restaurant_id,
          restaurant_name: 'Zawq',
          score: Number(top.final_score),
        }
      : null;

    await this.db.query(
      `insert into public.chat_messages (user_id, session_id, role, content, type, payload)
       values ($1, $2, 'assistant', $3, $4, $5::jsonb)`,
      [
        userId,
        sessionId,
        reply,
        food ? 'food_card' : 'text',
        food ? JSON.stringify({ food }) : null,
      ],
    );

    return {
      message: reply,
      food,
      candidates: rows.slice(0, 3).map((r) => ({
        id: r.menu_item_id,
        name: r.name,
        score: r.final_score,
        reasons: r.reasons,
      })),
      log_ids: logIds,
    };
  }
}
