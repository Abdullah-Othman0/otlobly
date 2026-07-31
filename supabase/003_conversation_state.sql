-- Agent refactor: the conversation becomes stateful.
-- One column; the server owns its shape (see server/src/modules/chat/agent/state.ts).
-- { phase, query, candidates[], cursor, shown[], cart[], restaurant_id, order_id }

alter table public.chat_sessions
  add column if not exists state jsonb not null default '{}'::jsonb;
