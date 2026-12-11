# Otlobly pilot runbook

Everything you do by hand to run the Cairo pilot. Code is done; these are the
switches only you can flip.

## 1. Databases

Two Supabase projects (free plan allows two):

| Project | Run in SQL editor, in order |
|---|---|
| **staging** | `supabase/schema.sql` → `supabase/003_conversation_state.sql` → `supabase/004_pilot.sql` → `supabase/seed/demo_restaurants.sql` |
| **production** (`knrungpdpcabluwhktta`) | `supabase/004_pilot.sql` only (schema + 003 already applied). **Never** the demo seed. |

`004_pilot.sql` is safe to re-run. It removes the RLS policies that let the app
write orders directly — only the server places orders now.

The demo seed has 40 fictional restaurants (Maadi, Zamalek/Dokki/Mohandessin,
Heliopolis/Nasr City, New Cairo) and 304 dishes in EGP with Arabic names. Hours
are real-ish, so breakfast places only appear in the morning.

## 2. Telegram bot (restaurant alerts)

1. In Telegram, talk to **@BotFather** → `/newbot` → copy the token.
2. Make a group for yourself (ops), add the bot, send any message. The bot
   replies with the chat ID (after step 4 is live).
3. Pick a long random string for the webhook secret.
4. Set the webhook (once per environment):
   ```bash
   curl "https://api.telegram.org/bot<TOKEN>/setWebhook" -d "url=https://knrungpdpcabluwhktta.supabase.co/functions/v1/api/telegram/webhook" -d "secret_token=<SECRET>" -d 'allowed_updates=["message","callback_query"]'
   ```

## 3. Server (Supabase Edge Function `api`)

The NestJS code in `server/` runs as one Edge Function; `server/` is still the
source and can go back on Render/any Node host unchanged. Deploy after any
server change:

```bash
cd server && SUPABASE_ACCESS_TOKEN=<personal access token> npm run deploy:edge
```

Secrets live in Supabase → Edge Functions → Secrets (`DATABASE_URL` is not
needed there, the function uses the built-in `SUPABASE_DB_URL`):

| Var | Value |
|---|---|
| `TELEGRAM_BOT_TOKEN` | from BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | the random string from step 2.3 |
| `TELEGRAM_OPS_CHAT_ID` | your ops group ID (negative number for groups) |
| `CHAT_TAX_RATE` | `0` (EGP menu prices include VAT) |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` | LLM (OpenRouter); without a key the agent falls back to rules |

Removed: `CHAT_DELIVERY_FEE`, `CHAT_ETA_MINUTES` — each restaurant row has its
own fee, minimum and prep time now.

## 4. Uptime monitor

UptimeRobot (free) → HTTP monitor on `https://knrungpdpcabluwhktta.supabase.co/functions/v1/api/health/db`
every 5 minutes. It touches Postgres so the free Supabase project never pauses. Alert to your phone/email.

## 5. Onboarding a real restaurant

```sql
insert into public.restaurants
  (name, name_ar, cuisine, area, location, phone,
   delivery_radius_km, delivery_fee, min_order, prep_minutes, opens_at, closes_at)
values
  ('Name', 'الاسم', 'grill', 'Maadi',
   ST_SetSRID(ST_MakePoint(<lng>, <lat>), 4326)::geography,  -- lng first!
   '01xxxxxxxxx', 4, 25, 100, 25, '12:00', '02:00');
```

Then: the restaurant owner messages the bot → it replies with their chat ID →
`update public.restaurants set telegram_chat_id = '<id>' where name = 'Name';`

Menu: Supabase table editor → `menu_items` → import CSV with columns
`restaurant_id,name,name_ar,description,price,category,tags` (tags as
`{grill,كفتة,beef}`). Put Arabic words in `name_ar` and `tags` — that is what
"عايز كفتة" matches.

How an order flows: customer confirms → restaurant gets a Telegram message with
items, total, phone, address, a Google Maps link to the pin and any warnings →
they tap **Accept → Out for delivery → Delivered** (or **Cancel**). The customer
sees each step in Order History. If the restaurant has no chat ID or Telegram
fails, the order goes to your ops group with the same buttons — call them.

Warnings on an order:
- *Pin is far from where the phone was* — confirm the address by phone.
- *Fake GPS* — the phone reported a mocked location.
- *First order* — call before cooking (cash-on-delivery no-show risk).

## 6. Mobile build

```bash
flutter build apk --release   # API_BASE defaults to https://knrungpdpcabluwhktta.supabase.co/functions/v1/api
```

Map tiles default to OpenStreetMap, fine for a friends pilot. Before public
launch switch to a keyed tile provider (MapTiler/Stadia free tier):
`--dart-define=MAP_TILE_URL=https://.../{z}/{x}/{y}.png?key=...`

## 6b. Test the whole stack on your PC (no production data touched)

1. Local Supabase (Docker running): in any empty folder `npx supabase init`,
   then `npx supabase start`. It prints `DB_URL`, `API_URL` and a
   `PUBLISHABLE_KEY` (local demo values, not secrets).
2. Load the schema into the `supabase_db_*` container, in order:
   `schema.sql`, `003_conversation_state.sql`, `004_pilot.sql`,
   `seed/demo_restaurants.sql` (e.g. `docker exec -i supabase_db_<name> psql -U postgres < supabase/schema.sql`).
3. Server: `DATABASE_URL=<DB_URL> SUPABASE_URL=<API_URL> TELEGRAM_WEBHOOK_SECRET=local npm run start:dev`
   (leave `SUPABASE_JWT_SECRET` empty — local auth signs ES256, verified via JWKS).
4. App on the Android emulator (`10.0.2.2` = your PC):
   ```bash
   flutter run --dart-define=SUPABASE_URL=http://10.0.2.2:54321 --dart-define=SUPABASE_KEY=<PUBLISHABLE_KEY> --dart-define=API_BASE=http://10.0.2.2:3000/api/v1
   ```
5. Emulator GPS to Maadi: `adb emu geo fix 31.2570 29.9600` (longitude first).
   Demo hours are real, so late at night everything is "closed" — to test
   anyway: `update restaurants set opens_at='00:00', closes_at='00:00' where is_demo;`
6. Act as a restaurant without Telegram: set `restaurants.telegram_chat_id='1001'`,
   then POST to `/api/v1/telegram/webhook` with header
   `X-Telegram-Bot-Api-Secret-Token: local` and body
   `{"callback_query":{"id":"x","data":"s:<order-uuid>:confirmed","message":{"message_id":1,"chat":{"id":1001}}}}`.

## 7. Before public launch

- [ ] Production DB has no demo rows: `select count(*) from restaurants where is_demo;` → 0
- [ ] Final app ID decided (`com.otlobly.mobile` today) — it can't change after the first Play upload
- [ ] Privacy policy hosted (`client/` → `/privacy`, fill the placeholders) and linked in the store listing
- [ ] Contact Support page shows your real phone/WhatsApp
- [ ] Play closed test: 12 testers × 14 days (start early)
- [ ] Paid LLM model with a spend cap set in `OPENAI_MODEL` / OpenRouter

## 8. Daily pilot numbers

```sql
select date_trunc('day', shown_at) as day,
       count(*) as shown,
       count(*) filter (where outcome = 'opened')   as opened,
       count(*) filter (where outcome = 'rejected') as rejected,
       count(*) filter (where outcome = 'ordered')  as ordered
from public.recommendation_log
group by 1 order by 1 desc limit 14;

select status, count(*), round(avg(total)) as avg_egp
from public.orders where created_at > now() - interval '7 days'
group by 1;
```

Tune ranking weights without a deploy:
`update ranking_config set weights = '{"taste":45,"context":20,"distance":15,"price_match":10,"freshness":10}' where id = 1;`
