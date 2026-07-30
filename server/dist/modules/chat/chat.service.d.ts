import { ConfigService } from '@nestjs/config';
import { DbService } from './db.service';
import { LlmService } from './llm.service';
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
export declare class ChatService {
    private readonly db;
    private readonly llm;
    private readonly config;
    private readonly logger;
    constructor(db: DbService, llm: LlmService, config: ConfigService);
    send(args: SendArgs): Promise<SendMessageResult>;
}
export {};
