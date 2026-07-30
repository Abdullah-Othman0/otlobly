"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var ChatService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ChatService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const db_service_1 = require("./db.service");
const llm_service_1 = require("./llm.service");
let ChatService = ChatService_1 = class ChatService {
    db;
    llm;
    config;
    logger = new common_1.Logger(ChatService_1.name);
    constructor(db, llm, config) {
        this.db = db;
        this.llm = llm;
        this.config = config;
    }
    async send(args) {
        const { userId, email, sessionId, content } = args;
        await this.db.query(`insert into public.users (id, email)
       values ($1, $2)
       on conflict (id) do nothing`, [userId, email ?? null]);
        await this.db.query(`insert into public.chat_messages (user_id, session_id, role, content, type)
       values ($1, $2, 'user', $3, 'text')`, [userId, sessionId, content]);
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
        const rankRes = await this.db.query(`select * from public.rank_menu_items($1, 5)`, [userId]);
        const rows = rankRes.rows ?? [];
        if (!rows.length) {
            const empty = await this.llm.explain(content, null, []);
            const capMsg = empty.slice(0, 1000);
            await this.db.query(`insert into public.chat_messages (user_id, session_id, role, content, type)
         values ($1, $2, 'assistant', $3, 'text')`, [userId, sessionId, capMsg]);
            return { message: empty, food: null, candidates: [], log_ids: [] };
        }
        const top = rows[0];
        const reply = (await this.llm.explain(content, top, rows.slice(0, 3))).slice(0, 1000);
        const logIds = [];
        for (const row of rows.slice(0, 3)) {
            const lr = await this.db.query(`insert into public.recommendation_log (user_id, menu_item_id, final_score)
         values ($1, $2, $3)
         returning id`, [userId, row.menu_item_id, row.final_score]);
            if (lr.rows[0]?.id)
                logIds.push(String(lr.rows[0].id));
        }
        const food = top
            ? {
                id: top.menu_item_id,
                name: top.name,
                description: top.description,
                image_url: top.image_url,
                price: Number(top.price),
                category: top.category,
                tags: top.tags ?? [],
                restaurant_id: top.restaurant_id,
                restaurant_name: 'Zawq',
                score: Number(top.final_score),
            }
            : null;
        await this.db.query(`insert into public.chat_messages (user_id, session_id, role, content, type, payload)
       values ($1, $2, 'assistant', $3, $4, $5::jsonb)`, [
            userId,
            sessionId,
            reply,
            food ? 'food_card' : 'text',
            food ? JSON.stringify({ food }) : null,
        ]);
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
};
exports.ChatService = ChatService;
exports.ChatService = ChatService = ChatService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        llm_service_1.LlmService,
        config_1.ConfigService])
], ChatService);
//# sourceMappingURL=chat.service.js.map