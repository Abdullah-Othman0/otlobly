declare const _default: () => {
    port: number;
    nodeEnv: string;
    corsOrigin: string[];
    supabase: {
        url: string;
        jwtSecret: string;
        databaseUrl: string;
    };
    llm: {
        apiKey: string | null;
        baseUrl: string;
        model: string;
        referer: string;
        title: string;
        timeoutMs: number;
    };
    chat: {
        throttleLimit: number;
        throttleTtlMs: number;
        contentMaxLength: number;
    };
};
export default _default;
