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
var LlmService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.LlmService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let LlmService = LlmService_1 = class LlmService {
    config;
    logger = new common_1.Logger(LlmService_1.name);
    constructor(config) {
        this.config = config;
    }
    async extract(message) {
        const apiKey = this.config.get('llm.apiKey');
        if (apiKey) {
            try {
                return await this.llmExtract(message);
            }
            catch (e) {
                this.logger.error(`llm extract failed, rules fallback: ${String(e)}`);
            }
        }
        return this.ruleExtract(message);
    }
    ruleExtract(message) {
        const lower = message.toLowerCase();
        const tags = [];
        const memory = [];
        const tagWords = [
            'spicy',
            'vegetarian',
            'vegan',
            'burger',
            'beef',
            'chicken',
            'healthy',
            'comfort',
            'korean',
            'egyptian',
            'premium',
            'budget',
            'light',
            'grill',
        ];
        for (const t of tagWords)
            if (lower.includes(t))
                tags.push(t);
        const avoid = lower.match(/(?:no|don't|dont|avoid|allergic to|hate)\s+([a-z]+)/);
        if (avoid?.[1])
            memory.push({ type: 'avoid', value: avoid[1], expires_at: null });
        const budget = lower.match(/(?:under|below|max|budget)\s*\$?\s*(\d+)/);
        if (budget?.[1])
            memory.push({ type: 'budget', value: budget[1] });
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
    llmConfig() {
        return {
            base: this.config.get('llm.baseUrl') ??
                'https://openrouter.ai/api/v1',
            model: this.config.get('llm.model') ??
                'google/gemma-4-26b-a4b-it:free',
            headers: {
                Authorization: `Bearer ${this.config.get('llm.apiKey') ?? ''}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': this.config.get('llm.referer') ?? 'https://zawq.app',
                'X-Title': this.config.get('llm.title') ?? 'Zawq',
            },
        };
    }
    parseJsonObject(raw) {
        const cleaned = raw.replace(/```json\n?|\n?```/g, '').trim();
        const start = cleaned.indexOf('{');
        const end = cleaned.lastIndexOf('}');
        if (start < 0 || end < start)
            return {};
        return JSON.parse(cleaned.slice(start, end + 1));
    }
    async llmExtract(message) {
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
                        content: 'You extract food ordering intent. Reply with ONLY valid JSON, no markdown: {"tags":["spicy"],"memory":[{"type":"budget|avoid|hungry|with_friends|adventurous_hint","value":"string"}]}. tags = taste keywords (spicy, burger, vegetarian…). Empty arrays ok.',
                    },
                    { role: 'user', content: message },
                ],
            }),
            signal: AbortSignal.timeout(this.config.get('llm.timeoutMs') ?? 12000),
        });
        if (!res.ok)
            throw new Error(`llm extract ${res.status} ${await res.text()}`);
        const data = (await res.json());
        const raw = String(data.choices?.[0]?.message?.content ?? '{}');
        const parsed = this.parseJsonObject(raw);
        const tags = parsed.tags;
        const memory = parsed.memory;
        return {
            tags: Array.isArray(tags) ? tags.map(String) : [],
            memory: Array.isArray(memory)
                ? memory.map((m) => {
                    const row = m;
                    return { type: String(row.type), value: String(row.value) };
                })
                : [],
        };
    }
    async explain(message, top, topN) {
        if (!top) {
            return "I couldn't find a match right now. Tell me a cuisine, mood, or budget and I'll try again.";
        }
        const apiKey = this.config.get('llm.apiKey');
        if (apiKey) {
            try {
                return await this.llmExplain(message, top, topN);
            }
            catch (e) {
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
    async llmExplain(message, top, topN) {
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
                        content: 'You are Zo, a food concierge. Reply ONLY with the customer-facing message. Never restate instructions. 1-2 short casual sentences. Name the dish and price, one why. Plain text only.',
                    },
                    {
                        role: 'user',
                        content: `Customer said: "${message}"\nRecommend: ${top.name} ($${Number(top.price).toFixed(2)}) — ${top.description}\nTags: ${(top.tags ?? []).join(', ')}\nAlso ranked: ${topN.map((r) => r.name).join(', ')}`,
                    },
                ],
            }),
            signal: AbortSignal.timeout(this.config.get('llm.timeoutMs') ?? 12000),
        });
        if (!res.ok)
            throw new Error(`llm explain ${res.status} ${await res.text()}`);
        const data = (await res.json());
        let text = String(data.choices?.[0]?.message?.content ?? '').trim();
        if (/we need to|as zo|instructions|system prompt/i.test(text) &&
            text.includes(top.name)) {
            const lines = text
                .split(/\n+/)
                .map((l) => l.trim())
                .filter(Boolean);
            text = lines.find((l) => l.includes(top.name) && l.length < 280) ?? text;
        }
        if (!text || /we need to respond|must not use/i.test(text)) {
            text = `I'd go with ${top.name} at $${Number(top.price).toFixed(2)} — fits what you asked for.`;
        }
        return text;
    }
};
exports.LlmService = LlmService;
exports.LlmService = LlmService = LlmService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], LlmService);
//# sourceMappingURL=llm.service.js.map