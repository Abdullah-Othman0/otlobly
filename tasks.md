# Otlobly Backend — Implementation Tasks

> **Read `plan.md` first.** This file is the atomic task list. Do not skip, reorder, merge, or paraphrase a task. Do not add files not listed here. Do not delete files not listed here. Do not improvise architecture — every decision is already made in `plan.md`.

## Conventions (apply to every task, do not re-decide)

- **Working directory**: `D:\projects\otlobly`.
- **OS**: Windows PowerShell 5.1. Use `;` between sequential commands, `cmd1; if ($?) { cmd2 }` for dependent. Never `&&`.
- **Server**: NestJS + TypeScript strict, ESM-ish via Nest's TS config. All new code under `server/src/`.
- **Mobile**: Flutter + Dart, feature-sliced, Cubit + GetIt. Only modify files listed in the tasks.
- **Do not touch**: `supabase/` (SQL + `functions/ingest-vector/`), `client/`, `mobile/lib/features/{orders,profile,notifications,help,legal,error,onboarding,settings,splash,chat/presentation}/**`, `mobile/lib/shared/**`, `mobile/lib/core/{theme,router,di}/**` (only the explicitly listed files inside `core` are touched).
- **No comments** except the `ponytail:` markers explicitly written for you in each task. Copy them verbatim.
- **No new deps beyond the ones each task names**. Pin to caret ranges exactly as written.
- **Error shape**: every NestJS error response goes through the existing `HttpExceptionFilter`. Throw NestJS HttpExceptions (`UnauthorizedException`, `BadRequestException`, `ServiceUnavailableException`, `InternalServerErrorException`) — do not hand-roll status codes.
- **Env**: anything new goes into `server/src/config/configuration.ts` AND `server/.env.example`. Secrets never committed; `.env.example` holds placeholders only.
- **Verification gate**: a task is `DONE` only when every line under its `Verify` block passes. Do not mark complete on intent.
- **Do not run `git commit`**. The user commits. Do run `npm run lint` and `npm run build` after every server-side change, and `flutter analyze` after every mobile-side change.

---

## Phase 0 — Server cleanup & plumbing

### Task 0.1 — Delete the demo Counter module
**Files to delete:**
- `server/src/modules/counter/counter.controller.ts`
- `server/src/modules/counter/counter.service.ts`
- `server/src/modules/counter/counter.module.ts`
- `server/src/modules/counter/dto/increment-counter.dto.ts`
- `server/src/modules/counter/entities/counter.entity.ts`
- `server/src/modules/counter/dto/` (empty dir after the DTO file is gone)
- `server/src/modules/counter/entities/` (empty dir)
- `server/src/modules/counter/` (empty dir)
- `server/src/modules/` — if empty after the above, leave the directory (we will repopulate it); if non-empty after, leave alone.

**Steps:**
1. Delete every file listed above using `Remove-Item -LiteralPath <path>`.
2. Delete now-empty directories bottom-up.

**Edit** `server/src/app.module.ts`:
- Remove the `import { CounterModule } from './modules/counter/counter.module';` line.
- Remove `CounterModule,` from the `imports:` array.
- Result file must contain exactly: `Module` import, `ConfigModule` import, `AppController` import, `AppService` import, `configuration` import, and `AppModule` decorator with `ConfigModule.forRoot({ isGlobal: true, load: [configuration] })`, `controllers: [AppController]`, `providers: [AppService]`.

**Verify:**
```powershell
Remove-Item -LiteralPath server/src/modules/counter -Recurse -Force
```
Then:
```powershell
npm run build --prefix server
```
Build must succeed with zero TypeScript errors.

---

### Task 0.2 — Convert AppController to `/health`
**Edit** `server/src/app.controller.ts` — replace the entire file with:
```ts
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller('health')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  health(): { ok: true; ts: number } {
    return this.appService.health();
  }
}
```

**Edit** `server/src/app.service.ts` — replace the entire file with:
```ts
import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  health(): { ok: true; ts: number } {
    return { ok: true, ts: Date.now() };
  }
}
```

**Delete** `server/src/app.controller.spec.ts` (the existing spec asserts `getHello`, which no longer exists).

**Edit** `server/test/app.e2e-spec.ts` if it exists and asserts `/` — change the path to `/api/v1/health` and the assertion to `{ ok: true, ts: <number> }`. If the file's only route assertion is against `getHello`, replace the request with `supertest(app).get('/api/v1/health').expect(200)` and assert `res.body.ok === true`. Do not add new e2e files in this task.

**Verify:**
```powershell
npm run build --prefix server
npm test --prefix server -- --testPathPattern=app.controller
```
Test run may report no tests found for `app.controller` (we deleted its spec) — acceptable. Build must succeed.

---

### Task 0.3 — Install new server dependencies
**Run** in `server/`:
```powershell
npm install @nestjs/throttler@^5 @nestjs/jwt@^10 jwks-proxy@^1 pg@^8 helmet@^7
npm install -D @types/pg@^8
```
If `jwks-proxy` fails to resolve, replace it with `jose@^5` (we'll use it for JWKS verify). Prefer `jose` if both resolve — it's the simpler, more maintained library.

**Expected** additions to `server/package.json` under `dependencies`: `@nestjs/throttler`, `@nestjs/jwt`, `jose` (or `jwks-proxy` as fallback), `pg`, `helmet`. Under `devDependencies`: `@types/pg`.

**Verify:**
```powershell
npm ls --prefix server @nestjs/throttler @nestjs/jwt jose pg helmet @types/pg
```
All listed packages must show a resolved version.

---

### Task 0.4 — Extend configuration with all env keys
**Replace** the entire contents of `server/src/config/configuration.ts` with:
```ts
const nullableString = (v: string | undefined): string | null => (v && v.length ? v : null);

export default () => ({
  port: parseInt(process.env.PORT ?? '3000', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  supabase: {
    url: process.env.SUPABASE_URL ?? '',
    jwtSecret: process.env.SUPABASE_JWT_SECRET ?? '',
    // ponytail: pgbouncer pool, connection_limit=1 on Render free; bump when pool exhaustion shows
    databaseUrl: process.env.DATABASE_URL ?? '',
  },
  llm: {
    apiKey: nullableString(process.env.OPENAI_API_KEY),
    baseUrl: process.env.OPENAI_BASE_URL ?? 'https://openrouter.ai/api/v1',
    model: process.env.OPENAI_MODEL ?? 'google/gemma-4-26b-a4b-it:free',
    referer: process.env.OPENROUTER_REFERER ?? 'https://otlobly.app',
    title: process.env.OPENROUTER_TITLE ?? 'Otlobly',
    timeoutMs: parseInt(process.env.LLM_TIMEOUT_MS ?? '12000', 10),
  },
  chat: {
    throttleLimit: parseInt(process.env.CHAT_THROTTLE_LIMIT ?? '10', 10),
    throttleTtlMs: parseInt(process.env.CHAT_THROTTLE_TTL_MS ?? '60000', 10),
    contentMaxLength: parseInt(process.env.CHAT_CONTENT_MAX ?? '2000', 10),
  },
});
```

**Create** `server/.env.example` with exactly:
```env
# Server
PORT=3000
NODE_ENV=development
CORS_ORIGIN=http://localhost:*

# Supabase
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_JWT_SECRET=replace-with-supabase-project-settings-api-jwt-secret
# Pooled Postgres URL: copy "Connection string (Pooling)" from Supabase dashboard.
# Must include ?pgbouncer=true&connection_limit=1
DATABASE_URL=postgresql://postgres:PASSWORD@aws-0-REGION.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1

# LLM (OpenRouter)
OPENAI_API_KEY=
OPENAI_BASE_URL=https://openrouter.ai/api/v1
OPENAI_MODEL=google/gemma-4-26b-a4b-it:free
OPENROUTER_REFERER=https://otlobly.app
OPENROUTER_TITLE=Otlobly
LLM_TIMEOUT_MS=12000

# Chat limits
CHAT_THROTTLE_LIMIT=10
CHAT_THROTTLE_TTL_MS=60000
CHAT_CONTENT_MAX=2000
```

**Edit** `server/.gitignore` (create if missing) — append lines:
```
.env
.env.local
*.log
```
Do not append duplicate lines if they already exist. Do not remove anything.

**Verify:**
```powershell
npm run build --prefix server
```
Build must succeed.

---

### Task 0.5 — Wire Helmet and Throttler into the app
**Edit** `server/src/app.module.ts` — final shape of the file:
```ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import configuration from './config/configuration';
import { AuthModule } from './modules/auth/auth.module';
import { ChatModule } from './modules/chat/chat.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    ThrottlerModule.forRootAsync({
      useFactory: () => [
        {
          name: 'default',
          ttl: Number(process.env.CHAT_THROTTLE_TTL_MS ?? 60000),
          limit: Number(process.env.CHAT_THROTTLE_LIMIT ?? 10),
        },
      ],
    }),
    AuthModule,
    ChatModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
```
Note: `AuthModule` and `ChatModule` imports will fail to resolve until Tasks 1.2 and 2.5 are done. That is fine — do not run `npm run build` between this task and 2.5. If you must run a build before then, temporarily comment the two imports and the two `imports:` entries, then uncomment before completing 2.5.

**Edit** `server/src/main.ts` — add `helmet`, reuse existing CORS, keep the rest:
- Replace the bootstrap body with:
```ts
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const configService = app.get(ConfigService);

  app.use(helmet());
  app.enableCors({
    origin: configService.get<string[]>('corsOrigin') ?? ['*'],
    credentials: true,
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  const port = configService.get<number>('port') ?? 3000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}/api/v1`);
}
void bootstrap();
```
- Note: the global `ValidationPipe` is removed here on purpose — we will add it back in Task 2.4 inside the `ChatModule` scope, scoped to where DTOs are validated. Remove the `ValidationPipe` import.
- `ValidationPipe`, `useGlobalPipes` call, and its import are removed.

**Verify** (only after Task 2.5 completes — this is a forward checkpoint, do not run build yet):
```powershell
npm run build --prefix server
```
Build must succeed.

---

## Phase 1 — NestJS Auth (JWT guard)

### Task 1.1 — AuthModule scaffolding
**Create** directory `server/src/modules/auth/`.

**Create** `server/src/modules/auth/auth.module.ts`:
```ts
import { Module, Global } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { SupabaseJwtService } from './supabase-jwt.service';

@Global()
@Module({
  providers: [SupabaseJwtService, JwtStrategy],
  exports: [SupabaseJwtService, JwtStrategy],
})
export class AuthModule {}
```

**Verify:** no verification yet (imports resolve in Task 1.3 / 1.4).

---

### Task 1.2 — JWT guard
**Create** `server/src/modules/auth/jwt-auth.guard.ts`:
```ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { SupabaseJwtService } from './supabase-jwt.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: SupabaseJwtService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: { id: string; email?: string } }>();
    const auth = req.headers['authorization'] ?? req.headers['Authorization'];
    if (typeof auth !== 'string' || !auth.toLowerCase().startsWith('bearer ')) {
      throw new UnauthorizedException('missing bearer token');
    }
    const token = auth.slice(7).trim();
    if (!token) throw new UnauthorizedException('empty token');

    try {
      const payload = await this.jwt.verify(token);
      // ponytail: user_id never trusted from body; always from verified JWT
      req.user = {
        id: String(payload.sub ?? ''),
        email: typeof payload.email === 'string' ? payload.email : undefined,
      };
      if (!req.user.id) throw new UnauthorizedException('invalid subject');
      return true;
    } catch {
      throw new UnauthorizedException('invalid token');
    }
  }
}
```

**Verify:** no standalone verification (TypeScript compiles after Task 1.4).

---

### Task 1.3 — Supabase JWT verifier service
**Create** `server/src/modules/auth/supabase-jwt.service.ts`:
```ts
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, JWTPayload } from 'jose';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SupabaseJwtService {
  // ponytail: JWKS cached by jose; HS256 fallback when SUPABASE_JWT_SECRET set
  private readonly jwks: ReturnType<typeof createRemoteJWKSet> | null;
  private readonly hsSecret: Uint8Array | null;

  constructor(private readonly config: ConfigService) {
    const url = config.get<string>('supabase.url') ?? '';
    const secret = config.get<string>('supabase.jwtSecret') ?? '';
    this.jwks = url ? createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`)) : null;
    this.hsSecret = secret ? new TextEncoder().encode(secret) : null;
  }

  async verify(token: string): Promise<JWTPayload> {
    // Prefer HS256 secret when set (Supabase exposes the project JWT secret,
    // which is faster than JWKS round-trips on Render free).
    if (this.hsSecret) {
      const { payload } = await jwtVerify(token, this.hsSecret, { algorithms: ['HS256'] });
      return payload;
    }
    if (this.jwks) {
      const { payload } = await jwtVerify(token, this.jwks, { algorithms: ['RS256'] });
      return payload;
    }
    throw new ServiceUnavailableException('no jwt verifier configured');
  }
}
```

**Verify:** no standalone verification.

---

### Task 1.4 — JwtStrategy placeholder (PASSPORT NOT REQUIRED)
We are NOT using `@nestjs/passport` — the guard in Task 1.2 is a plain `CanActivate`. This task exists only to satisfy the `AuthModule` provider list imported in 1.1.

**Create** `server/src/modules/auth/jwt.strategy.ts`:
```ts
import { Injectable } from '@nestjs/common';
import { SupabaseJwtService } from './supabase-jwt.service';

@Injectable()
export class JwtStrategy {
  constructor(private readonly jwt: SupabaseJwtService) {}
}
```

**Verify:**
```powershell
npm run build --prefix server
```
Build must succeed (assuming AuthModule is wired; if it is not yet imported in AppModule because you skipped ahead, that's fine — build will still pass since these are just providers).

---

### Task 1.5 — Register the guard globally and exclude `/health`
**Edit** `server/src/modules/auth/auth.module.ts` — add `APP_GUARD`:
```ts
import { Module, Global } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';
import { SupabaseJwtService } from './supabase-jwt.service';
import { IsPublic } from './is-public.decorator';

@Global()
@Module({
  providers: [
    SupabaseJwtService,
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
  exports: [SupabaseJwtService],
})
export class AuthModule {}
```
Note: `IsPublic` is used only by the controller (`@IsPublic()`). The guard must skip routes that carry it.

**Create** `server/src/modules/auth/is-public.decorator.ts`:
```ts
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const IsPublic = () => SetMetadata(IS_PUBLIC_KEY, true);
```

**Edit** `server/src/modules/auth/jwt-auth.guard.ts` — insert at the top of `canActivate`, before acquiring the Authorization header:
```ts
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './is-public.decorator';
// … inside the constructor:
constructor(
  private readonly jwt: SupabaseJwtService,
  private readonly reflector: Reflector,
) {}
// … at the start of canActivate:
const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
  ctx.getHandler(),
  ctx.getClass(),
]);
if (isPublic) return true;
```
Inject `Reflector`. Re-read Task 1.2 for the constructor shape and merge — the final constructor is:
```ts
constructor(
  private readonly jwt: SupabaseJwtService,
  private readonly reflector: Reflector,
) {}
```

**Edit** `server/src/app.controller.ts` — decorate the `health()` method with `@IsPublic()`:
```ts
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { IsPublic } from './modules/auth/is-public.decorator';

@Controller('health')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @IsPublic()
  @Get()
  health(): { ok: true; ts: number } {
    return this.appService.health();
  }
}
```

**Verify:**
```powershell
npm run build --prefix server
```
Build must succeed.

**Manual verify** (after Task 4 deploy is later; do this locally if you have a Supabase project):
1. Start server: `npm run start:dev --prefix server`
2. Without a token: `curl http://localhost:3000/api/v1/health` → 200 `{ ok: true, ts: … }`.
3. Without a token: `curl -i http://localhost:3000/api/v1/chat/sessions/abc/messages -X POST -H "content-type: application/json" -d "{\"content\":\"hi\"}"` → 401.
4. With a real Supabase user JWT from the mobile app's `Supabase.instance.client.auth.currentSession?.accessToken`: same call → still 404 until ChatModule lands in Phase 2, but **not** 401.

---

## Phase 2 — ChatModule (port the AI brain)

### Task 2.1 — ChatModule scaffolding
**Create** directory `server/src/modules/chat/`.

**Create** `server/src/modules/chat/chat.module.ts`:
```ts
import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { LlmService } from './llm.service';
import { DbService } from './db.service';

@Module({
  controllers: [ChatController],
  providers: [ChatService, LlmService, DbService],
})
export class ChatModule {}
```

**Verify:** standalone file must parse; full build green after Task 2.5.

---

### Task 2.2 — SendMessageDto (validated inputs)
**Create** directory `server/src/modules/chat/dto/`.

**Create** `server/src/modules/chat/dto/send-message.dto.ts`:
```ts
import { IsString, MinLength, MaxLength } from 'class-validator';

export class SendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  content!: string;
}
```

The `CHAT_CONTENT_MAX` env is the *server-imposed* global ceiling; the DTO `@MaxLength(2000)` is the schema ceiling we promise clients. Keep both — do not wire the env into the DTO.

**Verify:** file exists and compiles.

---

### Task 2.3 — DbService (pooled Postgres via `pg`)
**Create** `server/src/modules/chat/db.service.ts`:
```ts
import { Injectable, OnModuleInit, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class DbService implements OnModuleInit, OnModuleDestroy {
  private pool: Pool | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const url = this.config.get<string>('supabase.databaseUrl') ?? '';
    if (!url) throw new ServiceUnavailableException('DATABASE_URL missing');
    this.pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 30_000 });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) await this.pool.end();
  }

  async query<R extends QueryResultRow = QueryResultRow>(text: string, params: unknown[]): Promise<QueryResult<R>> {
    if (!this.pool) throw new ServiceUnavailableException('db not ready');
    const client: PoolClient = await this.pool.connect();
    try {
      return await client.query<R>(text, params as unknown[]);
    } finally {
      client.release();
    }
  }
}
```

**Verify:** standalone compile. Full build green after 2.5.

---

### Task 2.4 — LlmService (port the LLM code from the edge function)
**Create** `server/src/modules/chat/llm.service.ts`. The exact logic to port lives in `supabase/functions/recommend/index.ts` lines 169–359 (`ruleExtract`, `llmConfig`, `parseJsonObject`, `llmExtract`, `explain`, `llmExplain`). Port verbatim with these adaptations:

```ts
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

  // ── extract ──
  async extract(message: string): Promise<Extracted> {
    const apiKey = this.config.get<string | null>('llm.apiKey');
    if (apiKey) {
      try {
        return await this.llmExtract(message, apiKey);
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
      'spicy','vegetarian','vegan','burger','beef','chicken','healthy','comfort',
      'korean','egyptian','premium','budget','light','grill',
    ];
    for (const t of tagWords) if (lower.includes(t)) tags.push(t);

    const avoid = lower.match(/(?:no|don't|dont|avoid|allergic to|hate)\s+([a-z]+)/);
    if (avoid?.[1]) memory.push({ type: 'avoid', value: avoid[1], expires_at: null });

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
      base: this.config.get<string>('llm.baseUrl') ?? 'https://openrouter.ai/api/v1',
      model: this.config.get<string>('llm.model') ?? 'google/gemma-4-26b-a4b-it:free',
      headers: {
        Authorization: `Bearer ${this.config.get<string | null>('llm.apiKey') ?? ''}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': this.config.get<string>('llm.referer') ?? 'https://otlobly.app',
        'X-Title': this.config.get<string>('llm.title') ?? 'Otlobly',
      },
    };
  }

  private parseJsonObject(raw: string): Record<string, unknown> {
    const cleaned = raw.replace(/```json\n?|\n?```/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end < start) return {};
    return JSON.parse(cleaned.slice(start, end + 1));
  }

  async llmExtract(message: string, _apiKey: string): Promise<Extracted> {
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
      signal: AbortSignal.timeout(this.config.get<number>('llm.timeoutMs') ?? 12000),
    });
    if (!res.ok) throw new Error(`llm extract ${res.status} ${await res.text()}`);
    const data = await res.json();
    const raw = String(data.choices?.[0]?.message?.content ?? '{}');
    const parsed = this.parseJsonObject(raw);
    const tags = parsed.tags as unknown;
    const memory = parsed.memory as unknown;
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

  // ── explain ──
  async explain(message: string, top: RankRow | null, topN: RankRow[]): Promise<string> {
    if (!top) {
      return "I couldn't find a match right now. Tell me a cuisine, mood, or budget and I'll try again.";
    }
    const apiKey = this.config.get<string | null>('llm.apiKey');
    if (apiKey) {
      try {
        return await this.llmExplain(message, top, topN, apiKey);
      } catch (e) {
        this.logger.error(`llm explain failed, template fallback: ${String(e)}`);
      }
    }
    const why = Object.entries(top.reasons ?? {})
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 2)
      .map(([k]) => k)
      .join(' + ');
    return `How about **${top.name}** ($${Number(top.price).toFixed(2)})? Picked for ${why || 'your taste'}.`;
  }

  private async llmExplain(message: string, top: RankRow, topN: RankRow[], _apiKey: string): Promise<string> {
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
            content:
              `Customer said: "${message}"\nRecommend: ${top.name} ($${Number(top.price).toFixed(2)}) — ${top.description}\nTags: ${(top.tags ?? []).join(', ')}\nAlso ranked: ${topN.map((r) => r.name).join(', ')}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(this.config.get<number>('llm.timeoutMs') ?? 12000),
    });
    if (!res.ok) throw new Error(`llm explain ${res.status} ${await res.text()}`);
    const data = await res.json();
    let text = String(data.choices?.[0]?.message?.content ?? '').trim();
    if (/we need to|as zo|instructions|system prompt/i.test(text) && text.includes(top.name)) {
      const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      text = lines.find((l) => l.includes(top.name) && l.length < 280) ?? text;
    }
    if (!text || /we need to respond|must not use/i.test(text)) {
      text = `I'd go with ${top.name} at $${Number(top.price).toFixed(2)} — fits what you asked for.`;
    }
    return text;
  }
}
```

**Verify:** compile (full build green after Task 2.5).

---

### Task 2.5 — ChatService (orchestrator) + Controller + ValidationPipe
**Create** `server/src/modules/chat/chat.service.ts`:
```ts
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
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

    // 1. ensure users row exists
    await this.db.query(
      `insert into public.users (id, email)
       values ($1, $2)
       on conflict (id) do nothing`,
      [userId, email ?? null],
    );

    // 2. persist user message
    await this.db.query(
      `insert into public.chat_messages (user_id, session_id, role, content, type)
       values ($1, $2, 'user', $3, 'text')`,
      [userId, sessionId, content],
    );

    // 3. extract → tags + memory
    const extracted = await this.llm.extract(content);
    for (const tag of extracted.tags) {
      await this.db.query(`select public.upsert_taste_tag($1, 1, null)`, [tag]);
    }
    for (const mem of extracted.memory) {
      await this.db.query(`select public.write_memory($1, $2, 'chat', $3)`, [
        mem.type,
        mem.value,
        mem.expires_at ?? null,
      ]);
    }

    // 4. rank — note: rank_menu_items uses auth.uid() in a security_definer context;
    //    via service-role DATABASE_URL the auth.uid() in RPC returns NULL, so we
    //    call the body inline-style by passing p_user_id. The RPC already takes
    //    p_user_id as a parameter, so this works correctly.
    const rankRes = await this.db.query<RankRow>(
      `select * from public.rank_menu_items($1, 5)`,
      [userId],
    );
    const rows = (rankRes.rows ?? []) as unknown as RankRow[];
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

    // 5. explain
    const reply = (await this.llm.explain(content, top, rows.slice(0, 3))).slice(0, 1000);

    // 6. recommendation_log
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

    // 7. build food payload + assistant message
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
          restaurant_name: 'Otlobly',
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
```

**Verify type**: All DB param arrays use `unknown[]` — pg's `query` accepts `unknown[]`. Casts at call sites are explicit. Build green after 2.5.

---

### Task 2.6 — ChatController + ValidationPipe at route scope
**Create** `server/src/modules/chat/chat.controller.ts`:
```ts
import { Body, Controller, Param, Post, UsePipes, ValidationPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ChatService } from './chat.service';
import { SendMessageDto } from './dto/send-message.dto';

// ponytail: ValidationPipe scoped to this controller, not global —
// /chat is the only route that needs DTO validation in v1
const validatePipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('chat/sessions/:id/messages')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  @UsePipes(validatePipe)
  async send(
    @Param('id') sessionId: string,
    @Body() dto: SendMessageDto,
    // req.user is attached by JwtAuthGuard in AuthModule
    req: Request & { user?: { id: string; email?: string } },
  ) {
    if (!req.user?.id) {
      return { message: 'unauthorized', food: null, candidates: [], log_ids: [] };
    }
    const result = await this.chat.send({
      userId: req.user.id,
      email: req.user.email,
      sessionId,
      content: dto.content,
    });
    return result;
  }
}
```
**IMPORTANT**: NestJS does not inject `Request` by parameter name. Replace the `req` parameter with `@Req() req`:
```ts
import { Req } from '@nestjs/common';
// ... and in the method signature:
@Req() req: Request & { user?: { id: string; email?: string } },
```
Final controller after this correction (apply exactly):
```ts
import { Body, Controller, Param, Post, Req, UsePipes, ValidationPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ChatService } from './chat.service';
import { SendMessageDto } from './dto/send-message.dto';

const validatePipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

@Controller('chat/sessions/:id/messages')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  @UsePipes(validatePipe)
  async send(
    @Param('id') sessionId: string,
    @Body() dto: SendMessageDto,
    @Req() req: Request & { user?: { id: string; email?: string } },
  ) {
    if (!req.user?.id) {
      return { message: 'unauthorized', food: null, candidates: [], log_ids: [] };
    }
    return this.chat.send({
      userId: req.user.id,
      email: req.user.email,
      sessionId,
      content: dto.content,
    });
  }
}
```
The `if (!req.user?.id) return {...}` line is defensive — the guard rejects unauthenticated before the controller runs. Do not delete it; it documents the invariant at the call site.

**Verify**:
```powershell
npm run build --prefix server
npm run lint --prefix server
```
Both must pass. Fix any lint errors by formatting exactly as the existing repo's prettier config dictates (don't change the config).

---

### Task 2.7 — Jest spec for ChatService with mocked LLM
You MUST verify non-trivial logic with one minimal check (per ponytail rule). No test framework setup needed — Jest is already configured in `package.json`.

**Create** `server/src/modules/chat/chat.service.spec.ts`:
```ts
import { ConfigService } from '@nestjs/config';
import { DbService } from './db.service';
import { LlmService, RankRow } from './llm.service';
import { ChatService } from './chat.service';

describe('ChatService.send', () => {
  it('returns empty result when rank returns no rows', async () => {
    const dbCalled: string[] = [];
    const db = {
      async query<R = any>(text: string, params: unknown[]): Promise<{ rows: any[] }> {
        dbCalled.push(text);
        // mimic rank_menu_items returning zero rows
        if (text.startsWith('select * from public.rank_menu_items')) return { rows: [] };
        // mimic recommendation_log returning empty on no rows
        return { rows: [] };
      },
    } as unknown as DbService;

    const llm = {
      extract: async () => ({ tags: ['comfort'], memory: [] }),
      explain: async (_m: string, top: RankRow | null, _n: RankRow[]) =>
        top ? '' : 'no match',
    } as unknown as LlmService;

    const config = { get: () => null } as unknown as ConfigService;
    const service = new ChatService(db, llm, config);

    const result = await service.send({
      userId: 'u1',
      email: 'u1@example.com',
      sessionId: 's1',
      content: 'hi',
    });

    expect(result.food).toBeNull();
    expect(result.candidates).toHaveLength(0);
    expect(result.message).toBe('no match');
    // ensures user + assistant messages were both persisted
    const insertMessages = dbCalled.filter((t) => t.includes("insert into public.chat_messages"));
    expect(insertMessages.length).toBeGreaterThanOrEqual(2);
  });
});
```

**Run:**
```powershell
npm test --prefix server -- --testPathPattern=chat.service
```
Test must pass.

---

## Phase 3 — Mobile switch (one new file, one edit)

### Task 3.1 — Add HTTP client dependency
**Edit** `mobile/pubspec.yaml`. Under `dependencies:`, add (alphabetical within the block is fine, but keep existing entries):
```yaml
  http: ^1.2.2
```
Place it after `flutter_animate` and before `go_router` to preserve alphabetical-ish order. Do not change other entries.

**Run:**
```powershell
flutter pub get
```
Must report success; `http` must appear in `.dart_tool/package_config.json`.

---

### Task 3.2 — Create `api_config.dart`
**Create** `mobile/lib/core/constants/api_config.dart`:
```dart
/// Base URL of the Otlobly NestJS backend.
/// Dev: http://localhost:3000/api/v1
/// Prod: pass --dart-define=API_BASE=https://<service>.onrender.com/api/v1
class ApiConfig {
  static const String base = String.fromEnvironment(
    'API_BASE',
    defaultValue: 'http://localhost:3000/api/v1',
  );

  static String get chatSessionMessages => '$base/chat/sessions';
}
```

**Verify:**
```powershell
flutter analyze
```
Must pass with no new warnings.

---

### Task 3.3 — Replace the `recommend()` body in `supabase_chat_service.dart`
**Location**: `mobile/lib/features/chat/data/supabase_chat_service.dart`, the `recommend()` method starting around line 35.

**Replace** the entire body of `Future<ZoRemoteResult?> recommend(String query, {String? sessionId}) async` with:
```dart
  Future<ZoRemoteResult?> recommend(String query, {String? sessionId}) async {
    if (!_isLive) return null;
    final c = client;
    if (c == null) return null;
    final session = c.auth.currentSession;
    if (session == null) return null;
    if (sessionId == null) return null;

    final uri = Uri.parse('${ApiConfig.chatSessionMessages}/$sessionId/messages');
    final res = await http.post(
      uri,
      headers: {
        'Authorization': 'Bearer ${session.accessToken}',
        'Content-Type': 'application/json',
      },
      body: jsonEncode({'content': query}),
    ).timeout(const Duration(seconds: 20)); // ponytail: 20s mobile cap; server LLm timeout is 12s

    if (res.statusCode != 200) {
      throw Exception('Otlobly-server ${res.statusCode}: ${res.body}');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    if (data['error'] != null) throw Exception(data['error'].toString());

    FoodItem? food;
    final f = data['food'];
    if (f is Map) {
      food = FoodItem(
        id: f['id'].toString(),
        name: f['name'] as String,
        description: f['description'] as String? ?? '',
        imageUrl: f['image_url'] as String? ?? '',
        price: (f['price'] as num).toDouble(),
        category: f['category'] as String? ?? 'Mains',
        tags: (f['tags'] as List?)?.map((e) => e.toString()).toList() ?? const [],
        restaurantName: f['restaurant_name'] as String? ?? 'Otlobly',
      );
    }

    return ZoRemoteResult(
      message: data['message'] as String? ?? 'Here is something you might like.',
      food: food,
      alreadySaved: true, // server persists both user + assistant rows
    );
  }
```

**Top-of-file imports** — add to the existing import block at the top:
```dart
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../../../core/constants/api_config.dart';
```
Keep existing imports. Do not remove `uuid` even if now unused — `getChatHistory` and `_welcomeMessages()` still use `uuid.v4()`.

**Verify:**
```powershell
flutter analyze
```
Must report zero new errors. The function `recommend` will still call the same `_isLive` gate (`SupabaseConfig.isConfigured && client != null`), which is intentional: in simulator mode the chat repository falls back to the local simulator (`chat_repository.dart:36`), and that path is untouched.

---

### Task 3.4 — No further mobile changes
Do **not**:
- Modify `chat_repository.dart`.
- Modify `auth_repository.dart` or `auth_cubit.dart` — they already produce the user JWT that `recommend()` reads from `currentSession`.
- Modify `chat_cubit.dart`.
- Modify any chat widget.
- Modify `injection.dart`.
- Modify routing.
- Remove the local simulator — it remains the offline fallback.

**Verify:**
```powershell
flutter analyze
```
Must pass.

---

## Phase 4 — Local smoke test (no deploy yet)

### Task 4.1 — Local end-to-end
**Prerequisites**: Supabase project exists with `supabase/schema.sql` already applied. Real user created in Supabase Auth. `mobile/lib/core/constants/supabase_config.dart` already has the project URL + publishable key.

**Steps:**
1. Create `server/.env` (gitignored) by copying `server/.env.example` and filling in:
   - `SUPABASE_URL` from the mobile `supabase_config.dart`
   - `SUPABASE_JWT_SECRET` from Supabase dashboard → Project Settings → API → JWT secret
   - `DATABASE_URL` from Supabase dashboard → Database → Connection string → **Connection pooling** → URI with `?pgbouncer=true&connection_limit=1`
   - `OPENAI_API_KEY` — your OpenRouter key (optional; if blank, rule fallback is used)
2. Start the server: `npm run start:dev --prefix server`. Observe `Application is running on: http://localhost:3000/api/v1`.
3. Confirm `/health` reachable:
   ```powershell
   Invoke-WebRequest http://localhost:3000/api/v1/health -UseBasicParsing
   ```
   Response status 200, body `{ ok: true, ts: <number> }`.
4. Run the mobile app against local API base:
   ```powershell
   flutter run --dart-define=API_BASE=http://localhost:3000/api/v1
   ```
   From the mobile device or emulator, Android emulator must use `http://10.0.2.2:3000/api/v1` instead of `localhost` — override with `--dart-define=API_BASE=http://10.0.2.2:3000/api/v1` for Android emulator runs. iOS simulator uses `localhost` directly.
5. Sign in with the real user.
6. Send one chat message: "I want something spicy".
7. Expect:
   - Mobile displays a Zo assistant message with a food card (if `rank_menu_items` returns rows from the seed data).
   - In the Supabase dashboard, `chat_messages` table shows the user row you sent AND the assistant row with `type='food_card'` and a `payload.food` JSONB.
   - The `recommendation_log` table has up to 3 new rows for that user.
8. Send another message: "no". Expect a plain text assistant message (no food card), because `ruleExtract` detects the "no" pattern and `rank_menu_items` will still return rows but `extract` will tag them with `comfort` only — the response will be a food card again. That is acceptable behavior, not a bug.

**Verify:** all of the above holds. If any step fails, do not proceed to Phase 5 — debug first.

---

## Phase 5 — Deploy to Render

### Task 5.1 — Render service configuration
**Steps (manual in Render dashboard; no code changes here):**
1. New → Web Service → connect the repo. Root Directory: `server`.
2. Runtime: Node. Build Command: `npm ci && npm run build`. Start Command: `npm run start:prod`.
3. Instance Type: Free.
4. Env vars (copy each exactly from `server/.env.example` and fill real values):
   - `PORT` — leave blank (Render injects).
   - `NODE_ENV=production`
   - `CORS_ORIGIN=` (leave blank for v1; mobile bypasses CORS; you can later add a web origin).
   - `SUPABASE_URL=https://knrungpdpcabluwhktta.supabase.co` (or your real project URL).
   - `SUPABASE_JWT_SECRET=` (paste from Supabase dashboard).
   - `DATABASE_URL=` (pooled Postgres URL with `?pgbouncer=true&connection_limit=1`).
   - `OPENAI_API_KEY=` (OpenRouter key, optional — rule fallback when blank).
   - `OPENAI_BASE_URL=https://openrouter.ai/api/v1`
   - `OPENAI_MODEL=google/gemma-4-26b-a4b-it:free`
   - `OPENROUTER_REFERER=https://otlobly.app`
   - `OPENROUTER_TITLE=Otlobly`
   - `LLM_TIMEOUT_MS=12000`
   - `CHAT_THROTTLE_LIMIT=10`
   - `CHAT_THROTTLE_TTL_MS=60000`
   - `CHAT_CONTENT_MAX=2000`
5. Deploy. Wait for "Live" status.
6. Health check: `https://<service>.onrender.com/api/v1/health` must return `{ ok: true, ts: <number> }` within ~60s of deploys (first cold start).

**Verify:** Render shows "Live". Health endpoint returns 200 from an external `Invoke-WebRequest`.

---

### Task 5.2 — UptimeRobot ping
**Steps (manual in UptimeRobot dashboard):**
1. New Monitor → HTTP(s).
2. URL: `https://<service>.onrender.com/api/v1/health`.
3. Monitoring interval: 10 minutes (lowest free tier).
4. Save.

**Verify:** monitor status "Up" after the first ping.

---

### Task 5.3 — Mobile prod build with new API base
**Edit** `mobile/lib/core/constants/api_config.dart` is unchanged — the prod URL is passed at build time.

**Build command** (CI or local):
```powershell
flutter build apk --release --dart-define=API_BASE=https://<service>.onrender.com/api/v1
flutter build ios --release --dart-define=API_BASE=https://<service>.onrender.com/api/v1
```
Replace `<service>` with the Render service slug from Task 5.1.

**Verify:** install the built APK on a real device, sign in, send "I want something spicy". Expect a food card response within 30s (worst-case cold start + 12s LLM timeout). If cold start occurs, the mobile already shows the loading spinner from `chat_cubit.dart` `sendMessage()` UI state.

---

## Phase 6 — Decommission the duplicate brain

### Task 6.1 — Delete the recommend edge function
**Only execute this task after a successful end-to-end mobile smoke test in Task 4.1 against the NestJS server AND a successful Task 5.3 prod build test. Deleting earlier risks losing the only working backend if anything regresses.**

**Delete** the directory `supabase/functions/recommend/` and its single `index.ts`.

**Edit** `supabase/config.toml` — remove the `[functions.recommend]` block. Final file must read:
```toml
# Minimal Supabase config for local CLI / deploy reference.
# Deploy: supabase functions deploy ingest-vector

[functions.ingest-vector]
verify_jwt = true
```

**Edit** `mobile/SUPABASE_SCHEMA.md` — update line 4 to drop the `recommend` deploy step. Final file:
```md
1. Create Supabase project.
2. SQL Editor → paste & run `supabase/schema.sql` (PostGIS + 7 core tables + chat UI + `rank_menu_items`).
3. Auth → Providers → disable **Confirm email** for MVP.
4. Deploy functions:
   ```bash
   supabase functions deploy ingest-vector
   ```
5. Optional LLM: set secrets `OPENAI_API_KEY` (and optional `OPENAI_BASE_URL`, `OPENAI_MODEL`). Without them, rule-based extract/explain still ranks real menu rows.
6. Put project URL + anon key in `lib/core/constants/supabase_config.dart`.
7. The `recommend` edge function has been retired — its body now lives in `server/src/modules/chat/`.
```

**Verify:**
```powershell
Test-Path supabase/functions/recommend
```
Must return `False`.

---

## Phase 7 — Final verification gate

### Task 7.1 — Full repo gate
Run all of these and confirm each passes:
```powershell
# Server
npm run build --prefix server
npm run lint --prefix server
npm test --prefix server

# Mobile
flutter analyze
flutter test
```

Each command must exit 0. If any fails: do not claim done. Fix.

### Task 7.2 — Live end-to-end via Render
1. `Invoke-WebRequest https://<service>.onrender.com/api/v1/health -UseBasicParsing` → 200.
2. From the prod mobile build (Task 5.3): sign in, send "I want something spicy", receive a food card.
3. Send "no, something else" — receive another food card (because the rule extractor emits `comfort` by default when no other tag matches).
4. Accept the suggestion → order details render → confirm order → order confirmation renders.
5. Check Supabase dashboard:
   - `chat_messages` grows by the expected number of rows (user msg + assistant food card + details + confirmation).
   - `recommendation_log` has `outcome='opened'` for accepted suggestions and `outcome='ordered'` after order placement.
   - `orders` has a new row with linked `order_items`.
6. Check Render logs: structured logs, no `OPENAI_API_KEY` or JWT printed. Each request shows one extract call and one explain call, with `ponytail`-tagged fallback messages if the LLM times out.

### Task 7.3 — Update README
**Edit** `server/README.md` — replace the body (keep the title/centered Nest logo block since it's starter style) by appending a section after "Description":
```md
## Otlobly backend

This server owns the chat + LLM loop for the Otlobly mobile app. Mobile keeps using Supabase Auth and direct Supabase reads for everything else (chat sessions list, message history, orders, onboarding). See `../plan.md` for the architecture and `../tasks.md` for the implementation tasks.

### Endpoints
- `GET  /api/v1/health` — uptime probe (public)
- `POST /api/v1/chat/sessions/:id/messages` — `{ content }` → `{ message, food, candidates, log_ids }` (JWT-authenticated, rate-limited 10/min per user)

### Local dev
```bash
npm install
cp .env.example .env   # then fill in real values
npm run start:dev
```
```

**Verify:** file saved; git diff shows only an appended section.

---

## Final definition of done

All of:
- [ ] Task 0.1 through 0.5 complete.
- [ ] Task 1.1 through 1.5 complete.
- [ ] Task 2.1 through 2.7 complete.
- [ ] Task 3.1 through 3.4 complete.
- [ ] Task 4.1 complete.
- [ ] Task 5.1 through 5.3 complete.
- [ ] Task 6.1 complete.
- [ ] Task 7.1 lint/build/test all green.
- [ ] Task 7.2 live end-to-end passes.
- [ ] No new comments other than the `ponytail:` markers explicitly written in tasks.
- [ ] No file modified that is not listed in some task above.
- [ ] No file deleted that is not listed in some task above.
- [ ] No new dependency added beyond what each task names.
- [ ] `.env` (server) never committed.
- [ ] `supabase/schema.sql` and `supabase/functions/ingest-vector/` are byte-identical to their starting state (only `supabase/functions/recommend/` and `supabase/config.toml` change).
- [ ] `client/` directory untouched (read-only, never written).

Nothing else is "done".