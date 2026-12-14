// The NestJS server (server/) as one Supabase Edge Function. Same services,
// same routes and JSON shapes; Nest's DI, guards and pipes are replaced by
// the hand wiring below. Build: `npm run build` in supabase/functions/api.
import configuration from '../../../../server/src/config/configuration';
import { ConfigService } from './config-shim';
import { HttpException } from './nest-shim';
import { DbService } from '../../../../server/src/db/db.service';
import { SupabaseJwtService } from '../../../../server/src/modules/auth/supabase-jwt.service';
import { TelegramService } from '../../../../server/src/modules/telegram/telegram.service';
import { LlmService } from '../../../../server/src/modules/chat/llm.service';
import { DeciderService } from '../../../../server/src/modules/chat/agent/decider.service';
import { NarratorService } from '../../../../server/src/modules/chat/agent/narrator.service';
import { ActionsService } from '../../../../server/src/modules/chat/agent/actions.service';
import { CatalogRepo } from '../../../../server/src/modules/chat/repos/catalog.repo';
import { ConversationRepo } from '../../../../server/src/modules/chat/repos/conversation.repo';
import { OrderRepo } from '../../../../server/src/modules/chat/repos/order.repo';
import { DeliveryRepo } from '../../../../server/src/modules/chat/repos/delivery.repo';
import { ChatService } from '../../../../server/src/modules/chat/chat.service';
import { ACTIONS } from '../../../../server/src/modules/chat/agent/state';

declare const Deno: {
  env: {
    toObject(): Record<string, string>;
    get(k: string): string | undefined;
    set(k: string, v: string): void;
  };
  serve(h: (req: Request) => Promise<Response>): void;
};
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

// configuration() reads process.env; the platform hands the DB URL over as
// SUPABASE_DB_URL, the server's name for it is DATABASE_URL.
// (Deno.env.set is not permitted in the edge runtime, so patch the result.)
(globalThis as { process?: unknown }).process ??= { env: Deno.env.toObject() };
const cfg = configuration();
cfg.supabase.databaseUrl ||= Deno.env.get('SUPABASE_DB_URL') ?? '';
const config = new ConfigService(cfg);

const db = new DbService(config as never);
const jwt = new SupabaseJwtService(config as never);
const telegram = new TelegramService(config as never, db);
const llm = new LlmService(config as never);
const chat = new ChatService(
  config as never,
  new ConversationRepo(db),
  new DeciderService(llm),
  new ActionsService(config as never, new CatalogRepo(db), new OrderRepo(db), new DeliveryRepo(db)),
  new NarratorService(llm),
  telegram,
);

// ChatService fires the restaurant alert without awaiting it; keep the
// isolate alive until Telegram has it.
const orderPlaced = telegram.orderPlaced.bind(telegram);
telegram.orderPlaced = (id: string) => {
  const p = orderPlaced(id);
  try { EdgeRuntime?.waitUntil(p); } catch { /* local run */ }
  return p;
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
const ok = (data: unknown) =>
  json(200, { data, success: true, timestamp: new Date().toISOString() });
const fail = (status: number, message: string) =>
  json(status, { statusCode: status, timestamp: new Date().toISOString(), message });

// ponytail: per-isolate window (Render's was per-process); a shared counter
// in Postgres if abuse shows up across isolates.
const hits = new Map<string, number[]>();
function throttled(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < config.get<number>('chat.throttleTtlMs')!);
  recent.push(now);
  hits.set(userId, recent);
  return recent.length > config.get<number>('chat.throttleLimit')!;
}

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const health = () => ({ ok: true as const, ts: Date.now() });

// Mirrors SendMessageDto: reject anything the Nest ValidationPipe would.
function readMessage(b: unknown): string | {
  content: string; action?: never; args?: { query?: string; item?: string; qty?: number }; silent?: boolean; replay?: boolean; lang?: 'ar' | 'en';
} {
  if (!b || typeof b !== 'object') return 'body must be an object';
  const { content, action, args, silent, replay, lang, ...extra } = b as Record<string, unknown>;
  if (Object.keys(extra).length) return `property ${Object.keys(extra)[0]} should not exist`;
  if (typeof content !== 'string' || content.length < 1 || content.length > 2000) return 'content must be 1-2000 chars';
  if (action !== undefined && !(ACTIONS as readonly unknown[]).includes(action)) return 'action is not valid';
  if (silent !== undefined && typeof silent !== 'boolean') return 'silent must be a boolean';
  if (replay !== undefined && typeof replay !== 'boolean') return 'replay must be a boolean';
  if (lang !== undefined && lang !== 'ar' && lang !== 'en') return 'lang must be one of the following values: ar, en';
  if (args !== undefined) {
    if (!args || typeof args !== 'object') return 'args must be an object';
    const { query, item, qty, ...more } = args as Record<string, unknown>;
    if (Object.keys(more).length) return `property args.${Object.keys(more)[0]} should not exist`;
    if (query !== undefined && (typeof query !== 'string' || query.length > 200)) return 'args.query invalid';
    if (item !== undefined && (typeof item !== 'string' || item.length > 120)) return 'args.item invalid';
    if (qty !== undefined && (!Number.isInteger(qty) || (qty as number) < 0 || (qty as number) > 20)) return 'args.qty invalid';
  }
  return b as never;
}

async function route(req: Request): Promise<Response> {
  // /functions/v1/api/<route> arrives as /api/<route>
  const path = new URL(req.url).pathname.replace(/^.*?\/api(?=\/|$)/, '').replace(/\/+$/, '');

  if (req.method === 'GET' && path === '/health') return ok(health());
  if (req.method === 'GET' && path === '/health/db') {
    await db.query('select 1', []);
    return ok(health());
  }

  if (req.method === 'POST' && path === '/telegram/webhook') {
    const expected = config.get<string>('telegram.webhookSecret') ?? '';
    const secret = req.headers.get('x-telegram-bot-api-secret-token') ?? '';
    if (!expected || !secret || !sameSecret(secret, expected)) return fail(401, 'Unauthorized');
    const update = await req.json().catch(() => ({}));
    const cq = update.callback_query;
    if (cq?.data && cq.message) {
      await telegram.handleButton({
        callbackId: cq.id,
        chatId: String(cq.message.chat.id),
        messageId: cq.message.message_id,
        data: cq.data,
      });
    } else if (update.message?.chat?.id !== undefined) {
      await telegram.replyWithChatId(String(update.message.chat.id));
    }
    // Always 200 for a verified call: anything else makes Telegram retry.
    return ok({ ok: true });
  }

  const m = path.match(/^\/chat\/sessions\/([^/]+)\/messages$/);
  if (req.method === 'POST' && m) {
    const auth = req.headers.get('authorization') ?? '';
    if (!auth.toLowerCase().startsWith('bearer ')) return fail(401, 'missing bearer token');
    let user: { id: string; email?: string };
    try {
      const p = await jwt.verify(auth.slice(7).trim());
      user = { id: String(p.sub ?? ''), email: typeof p.email === 'string' ? p.email : undefined };
      if (!user.id) throw new Error('no sub');
    } catch {
      return fail(401, 'invalid token');
    }
    if (throttled(user.id)) return fail(429, 'ThrottlerException: Too Many Requests');
    if (!UUID.test(m[1])) return fail(400, 'Validation failed (uuid is expected)');
    const body = readMessage(await req.json().catch(() => null));
    if (typeof body === 'string') return fail(400, body);
    return ok(
      await chat.send({
        userId: user.id,
        email: user.email,
        sessionId: m[1],
        content: body.content,
        action: body.action,
        args: body.args,
        silent: body.silent ?? false,
        replay: body.replay ?? false,
        lang: body.lang,
      }),
    );
  }

  return fail(404, `Cannot ${req.method} ${path}`);
}

// One ops alert per route per minute, route shape only (no ids, no SQL).
const lastAlert = new Map<string, number>();
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    return await route(req);
  } catch (e) {
    if (e instanceof HttpException) return fail(e.getStatus(), e.message);
    console.error('Unhandled exception', e);
    const key = `${req.method} ${new URL(req.url).pathname.replace(/[0-9a-f-]{36}/gi, ':id')}`;
    if (Date.now() - (lastAlert.get(key) ?? 0) > 60_000) {
      lastAlert.set(key, Date.now());
      const kind = e instanceof Error ? e.constructor.name : typeof e;
      try { EdgeRuntime?.waitUntil(telegram.alert(`🔥 500 on ${key} (${kind}) — see function logs`)); } catch { /* */ }
    }
    return fail(500, 'Internal server error');
  }
});
