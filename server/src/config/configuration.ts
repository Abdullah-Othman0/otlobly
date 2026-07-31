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
    referer: process.env.OPENROUTER_REFERER ?? 'https://zawq.app',
    title: process.env.OPENROUTER_TITLE ?? 'Zawq',
    timeoutMs: parseInt(process.env.LLM_TIMEOUT_MS ?? '12000', 10),
  },
  // Separate from `llm`: OpenRouter serves chat completions but not embeddings,
  // so this usually points at a different host. No key → semantic search is off
  // and ranking falls back to tags, which is the pre-pgvector behaviour.
  embedding: {
    // Deliberately NOT falling back to OPENAI_API_KEY: that one is an
    // OpenRouter key, and pointing it at api.openai.com fails on every search.
    apiKey: nullableString(process.env.EMBEDDING_API_KEY),
    baseUrl: process.env.EMBEDDING_BASE_URL ?? 'https://api.openai.com/v1',
    model: process.env.EMBEDDING_MODEL ?? 'text-embedding-3-small',
    // must match the vector(N) column in supabase/004_semantic_and_distance.sql
    dims: parseInt(process.env.EMBEDDING_DIMS ?? '1536', 10),
    timeoutMs: parseInt(process.env.EMBEDDING_TIMEOUT_MS ?? '8000', 10),
  },
  chat: {
    throttleLimit: parseInt(process.env.CHAT_THROTTLE_LIMIT ?? '10', 10),
    throttleTtlMs: parseInt(process.env.CHAT_THROTTLE_TTL_MS ?? '60000', 10),
    contentMaxLength: parseInt(process.env.CHAT_CONTENT_MAX ?? '2000', 10),
    // agent knobs
    candidateLimit: parseInt(process.env.CHAT_CANDIDATE_LIMIT ?? '10', 10),
    historyTurns: parseInt(process.env.CHAT_HISTORY_TURNS ?? '8', 10),
    taxRate: parseFloat(process.env.CHAT_TAX_RATE ?? '0.1'),
    deliveryFee: parseFloat(process.env.CHAT_DELIVERY_FEE ?? '2.99'),
    etaMinutes: parseInt(process.env.CHAT_ETA_MINUTES ?? '35', 10),
    // consecutive "something else" before asking instead of paging
    maxSkips: parseInt(process.env.CHAT_MAX_SKIPS ?? '3', 10),
    // how hard an outcome moves taste_tags; the deltas need real usage to tune
    learningRate: parseFloat(process.env.CHAT_LEARNING_RATE ?? '1'),
  },
});
