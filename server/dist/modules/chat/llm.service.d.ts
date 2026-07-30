import { ConfigService } from '@nestjs/config';
export interface Extracted {
    tags: string[];
    memory: {
        type: string;
        value: string;
        expires_at?: string | null;
    }[];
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
export declare class LlmService {
    private readonly config;
    private readonly logger;
    constructor(config: ConfigService);
    extract(message: string): Promise<Extracted>;
    ruleExtract(message: string): Extracted;
    private llmConfig;
    private parseJsonObject;
    llmExtract(message: string): Promise<Extracted>;
    explain(message: string, top: RankRow | null, topN: RankRow[]): Promise<string>;
    private llmExplain;
}
