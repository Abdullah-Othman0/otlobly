# Otlobly — Backend Plan

**Goal:** move the chat + LLM brain off Supabase onto your own NestJS server; keep simple CRUD on Supabase; host the Nest server on Render free tier; migrate to VPS/paid only when real users arrive.

Principle: **Simple, Lovable, Complete (SLC)** + ponytail ladder (reuse > stdlib > one line > minimal new code). Nothing here is speculative. Every "add" is gated by a measurable trigger.

---

## 1. Current state (read from the repo)

### Mobile (`mobile/`, Flutter, app name = `Otlobly`)
Talks to Supabase directly for everything today:
- **Auth** — `supabase_flutter` (email/password). `mobile/lib/features/auth/data/auth_repository.dart`.
- **Tables** — `chat_sessions`, `chat_messages`, `orders`, `order_items` direct inserts/selects.
- **RPCs** — `upsert_taste_tag`, `write_memory`, `set_recommendation_outcome`, `rank_menu_items`.
- **Edge function** — `recommend` invoked via `c.functions.invoke('recommend', …)` from `supabase_chat_service.dart:41`.
- **Local simulator fallback** — `chat_repository.dart:86` keeps the app working without a backend.
- `core/constants/supabase_config.dart` embeds the publishable key (public by design).

### Supabase (`supabase/`)
- `schema.sql` — Postgres + PostGIS, 7 RLS-scoped tables (RLS always `auth.uid() = user_id`), `rank_menu_items` PL/pgSQL function (taste/context/distance/price/freshness weighted ranking), seed data for 2 Cairo restaurants + 7 dishes.
- `functions/recommend/index.ts` — the AI brain: extract (LLM or rules) → upsert tags/memory → `rank_menu_items` RPC → explain (LLM or template) → insert `recommendation_log` + assistant `chat_messages` row. LLM via OpenRouter when `OPENAI_API_KEY` set; rule fallback otherwise. (`functions/recommend/index.ts:181` rule, `:257` LLM extract, `:293` explain, `:319` LLM explain.)
- `functions/ingest-vector/index.ts` — vendor-only, builds `taste_vector_base` for a `menu_items` row. Called when a dish is created. LLM-optional.

### Server (`server/`, NestJS)
Virgin starter kit, already nice groundwork:
- `/api/v1` global prefix, env-driven CORS, global `ValidationPipe` (whitelist + forbidNonWhitelisted + transform), `HttpExceptionFilter`, `TransformInterceptor`, global `ConfigModule` — see `src/main.ts` and `app.module.ts`.
- Demo `CounterModule` (in-memory state, delete) — `src/modules/counter/`.
- No DB, no auth, no LLM. `package.json` ready.

---

## 2. Target architecture

```
                       JWT (Supabase Auth) as Bearer
   Flutter  ──────────────────────────────────────────►  NestJS (Render free web service)
     │              /api/v1/chat/sessions/:id/messages      │ owns OPENAI_API_KEY (env only)
     │                                                       │ calls OpenRouter LLM (with AbortController)
     │                                                       │ calls Postgres `rank_menu_items` RPC via pg pool
     │                                                       ▼
     │                                                  Supabase Postgres (pooled URL, service-role key)
     │
     └─────────────► Supabase (keep as-is, RLS-enforced):
                       - Auth (supabase_flutter signIn/signUp/signOut)
                       - chat_sessions list / create
                       - chat_messages list (history, per-session)
                       - orders list / create + order_items
                       - onboarding writes (existing upsert_taste_tag / write_memory RPCs)
                       - recommendation outcome (set_recommendation_outcome RPC)
```

Three rules, no exceptions:
1. **Only the AI brain moves to NestJS** — the `recommend` edge-function body. Everything else stays on Supabase direct calls with RLS as the trust boundary. Proxying simple CRUD through NestJS would burn CPU + Render free hours for zero security gain (RLS already forces `auth.uid() = user_id`).
2. **Mobile never sees secrets.** No `OPENAI_API_KEY`, no service-role key, no LLM provider URL. The mobile `supabase_config.dart` keeps only the public publishable key. The user JWT is the only credential mobile sends to NestJS.
3. **`rank_menu_items` stays in Postgres.** NestJS calls it as an RPC over a pooled `DATABASE_URL`. Porting to TS is pure cost; the function is already indexed and battle-tested.

---

## 3. Decision matrix

| Concern | v1 choice | Why | Migration trigger |
|---|---|---|---|
| Auth | **Stay on Supabase Auth** (`supabase_flutter` on mobile, JWKS verify on server) | Zero migration. Free OTP/social later. NestJS validates the JWT in a one-line guard. | Need custom flows Supabase can't do → own auth then |
| Database | **Stay on Supabase Postgres**; NestJS connects via pooled `DATABASE_URL` (`pg` pgbouncer, port 6543) | `rank_menu_items` already there, RLS reusable | Self-hosting cheaper than Supabase paid → move |
| LLM | **OpenRouter**; key only in NestJS env | Free/cheap models, swap providers anytime | Free-tier quality/rate limits regress → swap secret |
| Deployment | **Render free web service** | Recommended without hesitation for current stage | Real users + cold starts hurt → Render Starter / VPS |
| Mobile → server | **Direct HTTP** (no edge proxy) | Single hop, simplest, cold start is the only added latency | None |
| Edge functions | **Delete `recommend`** post-port; keep `ingest-vector` (vendor-only, leave on Supabase) | Single source of truth for the brain; don't de-dupe logic | `ingest-vector` moves when an admin panel is built |

---

## 4. Endpoint split

### NestJS owns (`/api/v1`)

| Method | Path | Body | Returns |
|---|---|---|---|
| `GET` | `/health` | – | `{ ok: true, ts: <ms> }` — Render uptime/cold-start probe |
| `POST` | `/chat/sessions/:id/messages` | `{ content }` | `{ message, food, candidates, log_ids }` |

That's it for v1. One single AI endpoint reproduces the existing edge-function flow:

```
1. Insert user chat_messages row {user_id, session_id, role:'user', content, type:'text'}
2. extract(content)   — rule fallback OR LLM (OpenRouter)
3. For each tag → upsert_taste_tag RPC
   For each memory → write_memory RPC
4. rank_menu_items RPC (pg, pooled)
5. explain(content, top, topN)  — template fallback OR LLM
6. Insert recommendation_log rows + assistant chat_messages row (type=food_card if food else text)
7. Return { message, food, candidates, log_ids }
```

Future SSE upgrade (`Accept: text/event-stream`) on the same path drops in without an API change — phase 2, not v1.

### Supabase direct (keep as-is, already RLS-scoped)

- `supabase.auth.signInWithPassword` / `signUp` / `signOut` (mobile)
- `chat_sessions` insert + select (mobile)
- `chat_messages` select for history / per-session load (mobile)
- `orders` + `order_items` insert + select (mobile)
- `upsert_taste_tag` / `write_memory` / `set_recommendation_outcome` RPCs (mobile, used by onboarding + suggestion outcome)
- `rank_menu_items` RPC is now called **only by NestJS**, not mobile

### Delete after migration
- `server/src/modules/counter/` (demo)
- `server/src/app.controller.ts` + `app.service.ts` — repurpose as `/health` in a tiny `AppController`

### Leave untouched
- `supabase/schema.sql` (no schema changes)
- `supabase/functions/ingest-vector/`
- All Supabase RLS policies

---

## 5. Security checklist

- **No secrets on mobile.** `supabase_config.dart` keeps URL + publishable key (both public by design). `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENROUTER_REFERER`, `OPENROUTER_TITLE`, `DATABASE_URL`, `SUPABASE_JWT_SECRET` / service-role — all NestJS env only. Mobile sends only its user JWT.
- **JWT verify on every protected route.** Global guard `JwtAuthGuard` (exclude `/health`). Fetch JWKS from `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, cache, verify signature + `exp`. Reject unauthenticated → 401. Attach `req.user = { id, email }`.
- **`user_id` never from body.** Always `req.user.id` from the verified JWT. All inserts/queries force `WHERE user_id = $1 ` — mirrors what RLS already enforces, but server-controlled.
- **Validate every body.** `class-validator` DTOs:
  - `content` — `@IsString @MinLength(1) @MaxLength(2000)` after trim
  - LLM memory values — small strings only
  - Outcome enum — `"opened" | "rejected" | "ordered"`
  - The existing global `ValidationPipe { whitelist: true, forbidNonWhitelisted: true, transform: true }` already drops unknown fields. Just write the DTOs.
- **LLM output validated before use.** Re-use `parseJsonObject` from `recommend/index.ts:249` (strip fences, slice `{…}`), then validate shape (tags is string[], memory is `{type, value}[]`). On parse failure, fall through to rules. Cap any LLM text written to `chat_messages.content` at 1000 chars.
- **Per-user rate limit.** `@nestjs/throttler` `@Throttle({ default: { limit: 10, ttl: 60_000 } })` on `ChatController`. Tune via env. Defends LLM cost abuse.
- **LLM timeout + abort.** `AbortSignal.timeout(12_000)` on `fetch` → fall back to rules + template (existing pattern). Never hang the request.
- **CORS env allowlist, not `*`.** `CORS_ORIGIN=https://app.otlobly.app,https://staging.otlobly.app,http://localhost:*`. Mobile native requests bypass CORS but tightening hurts nothing; protects any future web client.
- **`helmet`.** One line.
- **No PII in logs.** Truncate `content` to 40 chars in logs. Never log the JWT, full email, or LLM key.
- **Secrets via Render dashboard.** Not in repo. `server/.env.example` documents keys with placeholder values.
- **DB connection uses service-role + pooled URL** (`?pgbouncer=true&connection_limit=1`). Server is trusted; force `user_id` in every query for defense in depth.

---

## 6. Performance checklist

- **One LLM round-trip in v1.** Accept serial extract → rank → explain for v1. Optimize when measurable.
- **`extract` + `explain` aren't independent** (explain needs `top` from rank which needs extract) — don't over-engineer parallelism that can't run in parallel.
- **`rank_menu_items` stays a Postgres RPC.** Already indexed (`menu_items_restaurant_idx`, `menu_items_tags_idx` GIN). Don't port to JS.
- **HTTP keep-alive default** — Node 18+ `fetch` reuses sockets. Don't add an HTTP client library.
- **Render free cold start ~30–60s.** UptimeRobot ping `/health` every 10 min keeps the instance warm-ish. Document honestly; mobile shows "Zo is starting up…" with retry.
- **Cursor pagination** on future list endpoints (`created_at, id`), max 50 in v1. Currently no NestJS list endpoints, so deferred.
- **No cache layer in v1.** YAGNI. Add Redis only when P95 `/chat/*` breaks SLO.
- **Pool size 5–10.** Render free 512MB RAM ceiling. One worker, one instance.
- **Mobile abort.** `AbortController` 20s on the chat HTTP call. Show "Zo is taking a moment…" then retry. Matches today's loading state.

---

## 7. Scalability checklist

- **NestJS stateless.** Delete the in-memory `CounterModule`; no singletons holding user state. Horizontal scale = add instances, no code change.
- **No queues / message bus in v1.** YAGNI. BullMQ + Redis only when Postgres writes become the bottleneck (they won't be — the LLM is the bottleneck by 100×).
- **DB is the only shared state**, and only via stateless `pg` pool. Supabase allows ~60 direct + ~200 pooled conns; Render free → 1 instance → 5–10 conns. Plenty.
- **LLM concurrency semaphore — defer.** OpenRouter rate-limits; fall back to rules on 429. Add a semaphore only when 429s appear. Drop a `ponytail: 429s come before we cap concurrency; add p-limit if needed` comment at the call site.
- **Workers = 1 in free tier.** Scale out later when billing is real.

---

## 8. SLC checklist (the philosophy you stated)

- **Simple** — 3 NestJS modules: `AuthModule` (global JWT guard), `ChatModule` (the brain), `AppModule` repurposed as `/health` + plumbing (filters/interceptors already present). No `OnboardingModule` (onboarding stays on mobile via existing RPCs). No `OrdersModule` (orders stay on Supabase direct).
- **Lovable** — one UX upgrade later: SSE streaming the LLM tokens so mobile sees Zo typing. Same controller, `Accept: text/event-stream` branch. Phase 2. Phase 1 stays request/response so the port is the smallest possible diff.
- **Complete** — every mobile action works end-to-end after the change: auth, sessions list/create, send message → get food card with explanation, accept/deny suggestion, confirm order, view order history, onboarding. Nothing drops; everything is still end-to-end.

---

## 9. Implementation phases

### Phase 0 — Cleanup (15 min, zero behavior change)
- Delete `server/src/modules/counter/` and its import in `app.module.ts`.
- Repurpose `AppController` as `GET /health` → `{ ok: true, ts: Date.now() }`. Drop `AppService` (or keep one line).
- Add `server/.env.example` listing: `PORT`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `DATABASE_URL` (pooled), `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `OPENROUTER_REFERER`, `OPENROUTER_TITLE`.
- Add deps: `@nestjs/throttler`, `helmet`, `pg` (no Prisma for v1 — `pg` is enough; add Prisma only if writing many queries).
- Extend `server/src/config/configuration.ts` to expose all of the above.
- Wire `helmet` + `ThrottlerModule` in `main.ts`.

### Phase 1 — Auth guard (NestJS only, mobile untouched)
- `AuthModule`: `JwtAuthGuard` global (exclude `/health`).
- Fetch + cache JWKS from `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, verify signature + `exp`. On `SUPABASE_JWT_SECRET` present, verify with HS256 (simpler path).
- Attach `req.user = { id, email }`.
- Manual check: `curl /health` ok without JWT; `curl /api/v1/chat/...` → 401 without JWT, 200 with valid JWT.

### Phase 2 — ChatModule (port the edge-function body)
- `POST /api/v1/chat/sessions/:id/messages`
- `ChatService.sendMessage(userId, sessionId, content)`:
  1. Insert user `chat_messages` row.
  2. `extract(content)` — copy `ruleExtract` (`functions/recommend/index.ts:181`) + `llmExtract` (`:257`) into a `lib/llm.ts`.
  3. For each tag → `upsert_taste_tag` RPC; for each memory → `write_memory` RPC. Via `pg` direct call to the PL/pgSQL function.
  4. `rank_menu_items` RPC via `pg`.
  5. `explain(content, top, topN)` — copy `explain` (`:293`) + `llmExplain` (`:319`). `AbortSignal.timeout(12_000)` on the LLM `fetch`; fall back to rules+template on timeout / non-`ok`.
  6. Insert `recommendation_log` rows + assistant `chat_messages` row.
  7. Return `{ message, food, candidates, log_ids }` (same shape the edge function returns — direct copy of the return block at `recommend/index.ts:140`).
- `SendMessageDto { @IsString @MinLength(1) @MaxLength(2000) content: string }`.
- `@Throttle({ default: { limit: 10, ttl: 60_000 } })`.
- One e2e test with mocked LLM: send message → assert response shape and that rows exist in test DB.

### Phase 3 — Mobile switch (one method change)
- In `mobile/lib/features/chat/data/supabase_chat_service.dart`, replace the `c.functions.invoke('recommend', …)` block in `recommend()` with an HTTP POST to `${API_BASE}/chat/sessions/$sessionId/messages`, header `Authorization: Bearer ${c.auth.currentSession?.accessToken}`.
- New `mobile/lib/core/constants/api_config.dart` — `API_BASE` from `--dart-define=API_BASE=...` (default `http://localhost:3000/api/v1` dev; prod URL via CI).
- Stop double-inserting messages: NestJS already persists the user + assistant rows, so the bridge `_service.saveMessage()` calls in `chat_repository.dart:36-56` become unreachable when `recommend()` succeeds. Leave them as the simulator-only fallback path (ponytail).
- `getSessions`, `getSessionMessages`, `placeOrder`, `getOrders`, `writeOnboarding`, `setRecommendationOutcome` keep hitting Supabase direct — zero changes.
- Add `package:http` (already in Dart SDK, no new dep needed) or keep using whichever HTTP client is already pulled by `supabase_flutter`'s transitive deps.

### Phase 4 — Deploy
- Render: New Web Service from the `server/` directory.
- Build: `npm ci && npm run build`.
- Start: `npm run start:prod`.
- Instance 512MB / 0.1 CPU on the free plan.
- Env vars (Render dashboard):
  - `PORT` (Render injects)
  - `CORS_ORIGIN` (fill once web client exists; mobile bypasses)
  - `SUPABASE_URL` and `SUPABASE_JWT_SECRET` (Supabase → Project Settings → API → JWT secret)
  - `DATABASE_URL` pooled (`…?pgbouncer=true&connection_limit=1`)
  - `OPENAI_API_KEY`, `OPENAI_BASE_URL=https://openrouter.ai/api/v1`, `OPENAI_MODEL=google/gemma-4-26b-a4b-it:free`, `OPENROUTER_REFERER`, `OPENROUTER_TITLE`
- Health URL: `https://<service>.onrender.com/api/v1/health`.
- UptimeRobot ping `/api/v1/health` every 10 min — kicks the cold-start window out to ~ whenever it spins down, partially mitigates free tier's 15-min idle shut-off.

### Phase 5 — Decommission duplicate brain
- After mobile rounds fully via NestJS, delete `supabase/functions/recommend/` (or keep as an emergency fallback until monitoring shows zero failed-over traffic — your call).
- Update `supabase/config.toml` to drop the `[functions.recommend]` section.

---

## 10. Render free-tier caveats (honest)

- **750 instance-hours/month** ≈ 24×31=744, one always-running instance just fits.
- **512MB RAM, 0.1 CPU** — plenty for a JSON proxy to OpenRouter.
- **Spins down after ~15 min idle**, cold start ~30–60s. Mitigated by UptimeRobot ping every 10 min + mobile "starting up…" retry UX.
- **No custom domain** (`*.onrender.com` only). Fine for v1.
- **No background workers on free.** Don't ship scheduled jobs on Render; Supabase has `pg_cron` if you need one.
- **Env vars edited in dashboard, no secrets manager.** Acceptable for v1; rotate keys manually.

---

## 11. Migration triggers (move only at a real signal)

**Render Starter ($7/mo)** when:
- Cold starts show up in real user sessions
- Custom domain `api.otlobly.app` is needed
- 2+ instances (autoscale) or background jobs are required

**VPS (Hetzner/Contabo $5–10/mo)** when:
- Monthly bill at Render exceeds a VPS, or
- You want DB / cache / queue on one box, or
- Render's CPU/RAM ceilings are hit and paid tiers get pricier than self-host

**Self-host Postgres / move off Supabase DB** when:
- Free 500MB limit approached, or
- You're paying Supabase Pro ($25) and a VPS Postgres is cheaper, or
- You want pg_cron / custom extensions / on-disk analytics Supabase doesn't expose

**Self-host LLM inference** when:
- OpenRouter free-tier quality or rate limits regress
- Privacy / determinism / cost control demands it (Ollama / vLLM on a GPU box)

**Don't migrate pre-emptively.** Ship on the free stack, measure, move exactly one thing at the trigger.

---

## 12. Out of scope (YAGNI, plus the ceiling that flips each)

| Item | Ceiling / trigger that adds it |
|---|---|
| Onboarding endpoint on NestJS | Need server-side validation beyond what RLS gives (today RLS suffices) |
| Orders placement on NestJS | Need server-side pricing validation / fraud checks (RLS proves identity, RLS is enough today) |
| `ingest-vector` port to NestJS | You build an admin/vendor panel that needs it |
| Redis cache layer | P95 of `/chat/*` exceeds SLO |
| BullMQ background queue | Postgres writes become a bottleneck (LLM is the real bottleneck by 100×) |
| Auth off Supabase | Need phone-OTP / social / custom flows Supabase can't give |
| LLM concurrency semaphore | 429s from OpenRouter start appearing |
| SSE streaming for UX | Phase 2 — drop-in, no API change, ships when LLM latency is annoying |
| Sentry / OTel / Grafana | DAU > 50; v1 uses structured `console.log` + Render's log stream |
| Per-endpoint unit tests | More than one e2e for chat + one for health |
| Prisma | Many hand-written queries; today there's one RPC call, `pg` is enough |
| Multi-tenant `user_id` in JWT body claim abuse | We never accept `user_id` from the body — verified `req.user.id` only |

---

## 13. Summary in two paragraphs

For Otlobly at this stage, **Render free web service is the choice without hesitation**: the only thing that needs to run on the server is the AI+ranking loop (the existing `recommend` edge function body). Everything else Supabase already does for free with RLS as the trust boundary — we'd only burn Render CPU and free-tier hours proxying it for no security gain. The mobile app keeps `supabase_flutter` for sign-in/sign-up and continues its existing direct calls for sessions list, messages history, orders, onboarding writes, and recommendation outcomes; only the one slow LLM-bound call moves to NestJS as `POST /api/v1/chat/sessions/:id/messages`.

The port is the smallest diff that buys the largest win: the LLM key leaves the client, the publishable key can never be abused to spend LLM money, and the app now single-source-depends on **your own server** for everything user-facing that costs real money. Security = JWT verify + `user_id` from `req.user` only + `class-validator` DTOs + per-user throttle + LLM timeout + abort. Performance = stay on the existing indexed `rank_menu_items` RPC, abort on LLM timeout, ping `/health` to fight cold starts. Scalability = stateless NestJS, no in-memory state, scale-out with one env var later. SLC = three modules, two endpoints, every mobile action still works end-to-end, with SSE upgrade as a no-API-change phase 2.

When real users arrive, move to Render Starter ($7/mo) or a VPS; the only code change is the env var `DATABASE_URL` and the deploy target. Nothing in this plan has to be rewritten to leave the free tier.