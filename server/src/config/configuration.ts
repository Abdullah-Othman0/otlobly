const nullableString = (v: string | undefined): string | null =>
  v && v.length ? v : null;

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
    // Tried in order when the model above is rate-limited or down. Unset on
    // OpenRouter means its free router; set to "none" to turn it off.
    fallbackModels: nullableString(process.env.OPENAI_FALLBACK_MODELS),
    referer: process.env.OPENROUTER_REFERER ?? 'https://otlobly.app',
    title: process.env.OPENROUTER_TITLE ?? 'Otlobly',
    timeoutMs: parseInt(process.env.LLM_TIMEOUT_MS ?? '12000', 10),
    // Second provider, tried when every model above is refused, down or
    // empty (OpenRouter's free tier stops for the day after 50 calls).
    // Unset key: no second provider.
    // Google's OpenAI-compatible endpoint; free tier with a key from AI Studio.
    gemini: {
      apiKey: nullableString(process.env.GEMINI_API_KEY),
      baseUrl:
        process.env.GEMINI_BASE_URL ??
        'https://generativelanguage.googleapis.com/v1beta/openai',
      models:
        process.env.GEMINI_MODELS ?? 'gemini-3.5-flash-lite,gemini-3.8-flash',
    },
    groq: {
      apiKey: nullableString(process.env.GROQ_API_KEY),
      baseUrl: process.env.GROQ_BASE_URL ?? 'https://api.groq.com/openai/v1',
      models:
        process.env.GROQ_MODELS ?? 'openai/gpt-oss-120b,openai/gpt-oss-20b',
    },
  },
  chat: {
    throttleLimit: parseInt(process.env.CHAT_THROTTLE_LIMIT ?? '10', 10),
    throttleTtlMs: parseInt(process.env.CHAT_THROTTLE_TTL_MS ?? '60000', 10),
    contentMaxLength: parseInt(process.env.CHAT_CONTENT_MAX ?? '2000', 10),
    // agent knobs
    candidateLimit: parseInt(process.env.CHAT_CANDIDATE_LIMIT ?? '10', 10),
    historyTurns: parseInt(process.env.CHAT_HISTORY_TURNS ?? '8', 10),
    // Egyptian menu prices include VAT; delivery fee and ETA come from each
    // restaurant row, not from here.
    taxRate: parseFloat(process.env.CHAT_TAX_RATE ?? '0'),
  },
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN ?? '',
    webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET ?? '',
    opsChatId: process.env.TELEGRAM_OPS_CHAT_ID ?? '',
  },
});
