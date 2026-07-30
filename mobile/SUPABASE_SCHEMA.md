# Zawq — Supabase (real architecture)

**Source of truth:** `../supabase/schema.sql`

## Setup

1. Create Supabase project.
2. SQL Editor → paste & run `supabase/schema.sql` (PostGIS + 7 core tables + chat UI + `rank_menu_items`).
3. Auth → Providers → disable **Confirm email** for MVP.
4. Deploy functions:
   ```bash
   supabase functions deploy recommend
   supabase functions deploy ingest-vector
   ```
5. Optional LLM: set secrets `OPENAI_API_KEY` (and optional `OPENAI_BASE_URL`, `OPENAI_MODEL`). Without them, rule-based extract/explain still ranks real menu rows.
6. Put project URL + anon key in `lib/core/constants/supabase_config.dart`.

## If you had the old thin schema

Drop old tables first (destroys data), then run `schema.sql`:

```sql
drop table if exists order_items, orders, chat_messages, chat_sessions, menu_items cascade;
```

## Core loop

`Flutter` → Edge `recommend` → extract (memory/tags) → RPC `rank_menu_items` → explain → `recommendation_log` → Flutter cards.

Outcomes: accept → `opened`, deny → `rejected`, place order → `ordered`.

## Ranking weights

Edit row `ranking_config.id = 1` in dashboard — no redeploy.
