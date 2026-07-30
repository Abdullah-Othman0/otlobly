"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const nullableString = (v) => v && v.length ? v : null;
exports.default = () => ({
    port: parseInt(process.env.PORT ?? '3000', 10),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:*')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    supabase: {
        url: process.env.SUPABASE_URL ?? '',
        jwtSecret: process.env.SUPABASE_JWT_SECRET ?? '',
        databaseUrl: process.env.DATABASE_URL ?? '',
    },
    llm: {
        apiKey: nullableString(process.env.OPENAI_API_KEY),
        baseUrl: process.env.OPENAI_BASE_URL ?? 'https://openrouter.ai/api/v1',
        model: process.env.OPENAI_MODEL ?? 'google/gemma-4-26b-a4b-it:free',
        referer: process.env.OPENROUTER_REFERER ?? 'https://zawq.app',
        title: process.env.OPENROUTER_TITLE ?? 'Zawq',
        timeoutMs: parseInt(process.env.LLM_TIMEOUT_MS ?? '12000', 10),
    },
    chat: {
        throttleLimit: parseInt(process.env.CHAT_THROTTLE_LIMIT ?? '10', 10),
        throttleTtlMs: parseInt(process.env.CHAT_THROTTLE_TTL_MS ?? '60000', 10),
        contentMaxLength: parseInt(process.env.CHAT_CONTENT_MAX ?? '2000', 10),
    },
});
//# sourceMappingURL=configuration.js.map