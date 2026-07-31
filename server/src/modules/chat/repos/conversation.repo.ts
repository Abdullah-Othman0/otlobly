import { Injectable } from '@nestjs/common';
import { DbService } from '../db.service';
import { Preferences } from '../agent/decider.service';
import { ConversationState, ViewType, parseState } from '../agent/state';

export interface HistoryTurn {
  role: string;
  content: string;
}

@Injectable()
export class ConversationRepo {
  constructor(private readonly db: DbService) {}

  /**
   * The pg connection is the postgres role, so RLS does not apply here.
   * Loading the state doubles as the ownership check: no row, no session.
   */
  async loadState(
    userId: string,
    sessionId: string,
  ): Promise<ConversationState | null> {
    const res = await this.db.query<{ state: unknown }>(
      `select state from public.chat_sessions where id = $1 and user_id = $2`,
      [sessionId, userId],
    );
    if (!res.rowCount) return null;
    return parseState(res.rows[0].state);
  }

  async saveState(sessionId: string, state: ConversationState): Promise<void> {
    await this.db.query(
      `update public.chat_sessions set state = $2::jsonb where id = $1`,
      [sessionId, JSON.stringify(state)],
    );
  }

  /**
   * Coordinates are optional and only overwrite when present — a client that
   * stops sending them (permission revoked mid-session) leaves the last known
   * point rather than blanking it, which is the better guess of the two.
   */
  async ensureUser(
    userId: string,
    email?: string,
    lat?: number,
    lng?: number,
  ): Promise<void> {
    const point =
      lat === undefined || lng === undefined ? null : `POINT(${lng} ${lat})`;
    await this.db.query(
      `insert into public.users (id, email, location)
       values ($1, $2, st_geogfromtext($3::text))
       on conflict (id) do update
         set location = excluded.location
         where excluded.location is not null`,
      [userId, email ?? null, point],
    );
  }

  async appendMessage(args: {
    userId: string;
    sessionId: string;
    role: 'user' | 'assistant';
    content: string;
    type?: ViewType;
    payload?: Record<string, unknown> | null;
  }): Promise<void> {
    await this.db.query(
      `insert into public.chat_messages (user_id, session_id, role, content, type, payload)
       values ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        args.userId,
        args.sessionId,
        args.role,
        args.content.slice(0, 1000),
        args.type ?? 'text',
        args.payload ? JSON.stringify(args.payload) : null,
      ],
    );
  }

  async recentTurns(sessionId: string, limit: number): Promise<HistoryTurn[]> {
    const res = await this.db.query<HistoryTurn>(
      `select role, content
       from public.chat_messages
       where session_id = $1
       order by created_at desc
       limit $2`,
      [sessionId, limit],
    );
    return res.rows.reverse();
  }

  // upsert_taste_tag/write_memory use auth.uid(), which is NULL over the
  // pooler; write the same rows directly with an explicit user_id.
  async savePreferences(userId: string, prefs: Preferences): Promise<void> {
    for (const tag of prefs.tags) {
      await this.db.query(
        `insert into public.taste_tags (user_id, tag, weight, parent_tag, updated_at)
         values ($1, lower(trim($2)), 1, null, now())
         on conflict (user_id, tag) do update
           set weight = public.taste_tags.weight + excluded.weight,
               updated_at = now()`,
        [userId, tag],
      );
    }
    for (const mem of prefs.memory) {
      await this.db.query(
        `insert into public.conversation_memory (user_id, type, value, source, expires_at)
         values ($1, $2, $3, 'chat', $4)`,
        [userId, mem.type, mem.value, mem.expires_at ?? null],
      );
    }
  }
}
