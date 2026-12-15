import { Injectable } from '@nestjs/common';
import { LlmService } from '../llm.service';
import { asksOffers, namesCuisine, readMood } from './mood';
import { ACTIONS, Action, ConversationState, currentCandidate } from './state';

export interface Preference {
  type: string;
  value: string;
  expires_at?: string | null;
}

export interface Preferences {
  tags: string[];
  memory: Preference[];
}

export interface DecisionArgs {
  query?: string;
  item?: string;
  qty?: number;
}

export interface Decision {
  action: Action;
  args: DecisionArgs;
  preferences: Preferences;
  source: 'llm' | 'rules' | 'client';
}

export interface DecideInput {
  message: string;
  state: ConversationState;
  history: { role: string; content: string }[];
}

// The prompt lists WHAT the actions are, never what they do to the data —
// that lives in ActionsService.
const SYSTEM = `You route messages for a food ordering assistant. Pick exactly ONE action for the customer's last message, using the conversation state you are given.

Reply with ONLY this JSON, no markdown:
{"action":"<ACTION>","args":{"query":"","item":"","qty":1},"preferences":{"tags":[],"memory":[]}}

A dish is already showing? Then rejecting it ("غيره", "مش عاجبني", "something else", "no") is SHOW_NEXT_RECOMMENDATION, never SEARCH_FOOD. Pick SEARCH_FOOD instead when they also say what they want now: a different KIND of food ("عايز بيتزا"), a mood ("غيره، عايز حاجة خفيفة"), a budget, or a refusal ("مش عايز سوشي").

Nothing showing yet and they named no food and no mood ("اقترح", "جعان", "hi")? Pick SEARCH_FOOD with an empty query: the system asks them one short question about their mood first.

Actions:
SEARCH_FOOD - customer asks for a kind of food, a mood, or switches cuisine. args.query = the food and mood words ONLY, never the whole sentence. Keep mood words (light, heavy, sweet, savory, spicy, for a group), budgets ("under 200") and refusals written as "no X" ("مش عايز سوشي" → "no sushi").
SHOW_NEXT_RECOMMENDATION - customer wants a different option than the one shown ("غيره", "another", "not this")
SHOW_PREVIOUS_RECOMMENDATION - customer wants the option shown before this one
SHOW_DETAILS - customer asks about the dish currently shown
ADD_ITEM - customer accepts the dish shown, or names a dish to order ("اعتمد", "sounds good"). args.item = dish name if they named one, args.qty = how many.
REMOVE_ITEM - customer drops a dish from the order. args.item = dish name.
UPDATE_ITEM - customer changes a quantity. args.item + args.qty.
REVIEW_ORDER - customer wants to see the order/total before placing
CONFIRM_ORDER - customer approves placing the drafted order
CANCEL_ORDER - customer drops the whole order
SAVE_PREFERENCE - customer states a lasting like/dislike and nothing else to do
ASK_CLARIFICATION - too vague to act on
NO_ACTION - acknowledgement or small talk ("تمام", "thanks")

preferences.tags = taste keywords worth remembering (spicy, burger, vegetarian…).
preferences.memory = [{"type":"budget|avoid|hungry","value":"…"}]. Both may be empty.
Never invent dish names. Never explain. JSON only.`;

// A bare "اطلب" is not a yes: "عايز اطلب كمان بيبسي" mid-draft would place
// the order. Only the verb aimed at the dish/order ("اطلبه") or the word on
// its own counts.
const STRONG_CONFIRM =
  /(^|\s)(confirm|place it|order it|yes|yep|sounds good|do it|go ahead|i'?ll take it)(\s|$)|اعتمد|أعتمد|موافق|اطلبه|أطلبه|اطلبها|أطلبها|هاخده|هاخدها|خده|خدها|اكده|أكده|أكدها|اكدها|^\s*(اطلب|أطلب|اوكي اطلب|يلا اطلب)\s*[.!؟?]*\s*$/i;
const SOFT_ACK =
  /(^|\s)(ok|okay|k|cool|nice|thanks|thank you|great|alright)(\s|$)|تمام|ماشي|اوك|أوك|حلو|شكرا|شكرًا|جميل/i;
const NEXT =
  /(^|\s)(next|another|other one|something else|else|different|not this|change it)(\s|$)|غيره|غيرها|غير ده|غير كده|تاني|تانية|بديل|مش عاجبني|مش عجبني|حاجة تانية|حاجه تانيه/i;
// A bare "لا" to the dish on screen means "show me another", not a search.
const NO = /^\s*(لا|لأ|لاء|لاا+|no|nope|nah)\s*[.!؟?]*\s*$/i;
const PREVIOUS =
  /(^|\s)(previous|back|the one before|go back)(\s|$)|السابق|اللي قبله|اللي فات|رجع|ارجع/i;
const DETAILS =
  /(^|\s)(details|ingredients|tell me more|what'?s in it|how much)(\s|$)|تفاصيل|مكونات|ايه ده|إيه ده|كام سعره|بكام/i;
const REVIEW =
  /(^|\s)(my order|the order|cart|basket|total|checkout)(\s|$)|الطلب|طلبي|الفاتورة|الحساب|السلة|الاجمالي|الإجمالي/i;
// "بلاش بصل" is a request about the dish, not "cancel everything": the Arabic
// words only cancel when they are the whole message or are aimed at the order.
const CANCEL =
  /(^|\s)(cancel|forget it|never ?mind)(\s|$)|^\s*(بلاش|كنسل|الغي|إلغي|ألغي|إلغاء|الغاء|مش عايز حاجة|مش عاوز حاجة)\s*[.!؟?]*\s*$|(الغي|إلغي|ألغي|إلغاء|الغاء|كنسل|بلاش)\s*(ال)?(طلب|اوردر|أوردر)/i;
const DEFER =
  /(^|\s)(not yet|later|wait|hold on|in a minute)(\s|$)|لسه|لسة|مش دلوقتي|استنى|بعدين/i;
const REMOVE = /(^|\s)(remove|delete|take off|drop)(\s|$)|شيل|احذف|امسح/i;

const TAG_WORDS = [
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

@Injectable()
export class DeciderService {
  constructor(private readonly llm: LlmService) {}

  async decide(input: DecideInput): Promise<Decision> {
    // "اكل سوري" is a search, whatever the model makes of it; the free models
    // have read a bare "سوري" as "sorry".
    // Money and offers are read by rules too: the free models have dropped
    // "معايا ٢٠٠" and searched for a dish called "معايا".
    const mood = readMood(input.message);
    const plainWish =
      !mood.food.length && !mood.avoid.length && !mood.include.length;
    const budgetOnly = mood.maxPrice !== null && plainWish;
    const offersOnly =
      asksOffers(input.message) && plainWish && !mood.cuisine.length;
    if (
      !input.state.cart.length &&
      (namesCuisine(input.message) || budgetOnly || offersOnly)
    ) {
      return {
        action: 'SEARCH_FOOD',
        args: { query: input.message.trim() },
        preferences: this.rulePreferences(input.message),
        source: 'rules',
      };
    }
    if (this.llm.enabled) {
      const parsed = await this.llm.json(SYSTEM, this.userPrompt(input));
      const decision = parsed ? this.readDecision(parsed) : null;
      if (decision) return decision;
    }
    return this.rules(input);
  }

  private userPrompt(input: DecideInput): string {
    const { state, history, message } = input;
    const shown = currentCandidate(state);
    const lines = [
      `State: phase=${state.phase}`,
      `Showing: ${
        shown
          ? `${shown.name} (${state.cursor + 1} of ${state.candidates.length})`
          : 'nothing'
      }`,
      `Order draft: ${
        state.cart.length
          ? state.cart.map((l) => `${l.qty}x ${l.name}`).join(', ')
          : 'empty'
      }`,
      `Last search: ${state.query ?? 'none'}`,
    ];
    if (state.awaiting_mood) {
      lines.push(
        'We just asked about their mood; this message is their answer, so SEARCH_FOOD with their words.',
      );
    }
    if (state.avoid.length)
      lines.push(`They refused: ${state.avoid.join(', ')}`);
    if (history.length) {
      lines.push(
        'Recent turns:',
        ...history.map((h) => `${h.role}: ${h.content.slice(0, 160)}`),
      );
    }
    lines.push(`Customer: "${message}"`);
    return lines.join('\n');
  }

  private readDecision(raw: Record<string, unknown>): Decision | null {
    const action = (typeof raw.action === 'string' ? raw.action : '') as Action;
    if (!ACTIONS.includes(action)) return null;
    const rawArgs =
      raw.args && typeof raw.args === 'object'
        ? (raw.args as Record<string, unknown>)
        : {};
    const qty = Number(rawArgs.qty);
    return {
      action,
      args: {
        query: this.str(rawArgs.query),
        item: this.str(rawArgs.item),
        qty: Number.isFinite(qty) && qty > 0 ? Math.min(qty, 20) : undefined,
      },
      preferences: this.readPreferences(raw.preferences),
      source: 'llm',
    };
  }

  private str(v: unknown): string | undefined {
    const s = typeof v === 'string' ? v.trim() : '';
    return s ? s : undefined;
  }

  private readPreferences(raw: unknown): Preferences {
    const empty: Preferences = { tags: [], memory: [] };
    if (!raw || typeof raw !== 'object') return empty;
    const r = raw as Record<string, unknown>;
    const tags = Array.isArray(r.tags)
      ? r.tags.map((t) => String(t).toLowerCase().trim()).filter(Boolean)
      : [];
    const memory = Array.isArray(r.memory)
      ? r.memory
          .filter(
            (m): m is Record<string, unknown> =>
              Boolean(m) && typeof m === 'object',
          )
          .map((m) => ({
            type: this.str(m.type) ?? '',
            value: this.str(m.value) ?? '',
            expires_at: typeof m.expires_at === 'string' ? m.expires_at : null,
          }))
          .filter((m) => m.type && m.value)
      : [];
    return { tags: tags.slice(0, 8), memory: memory.slice(0, 5) };
  }

  // Fallback router: no API key, LLM down, or unparseable output. Phase-aware
  // on purpose — "تمام" after a dish is an acknowledgement, but after an order
  // draft it is a yes.
  rules(input: DecideInput): Decision {
    const { message, state } = input;
    const text = message.trim();
    const viewing = state.candidates.length > 0;
    const drafting = state.cart.length > 0;
    const decide = (action: Action, args: DecisionArgs = {}): Decision => ({
      action,
      args,
      preferences: this.rulePreferences(text),
      source: 'rules',
    });

    if (CANCEL.test(text)) return decide('CANCEL_ORDER');
    if (DEFER.test(text)) return decide('NO_ACTION');
    // We asked "خفيفة ولا تقيلة؟": whatever comes back is the answer, even a
    // bare "حلو" (sweet, not "nice") or "أي حاجة".
    if (state.awaiting_mood && !drafting) {
      return decide('SEARCH_FOOD', { query: text });
    }
    if (PREVIOUS.test(text)) return decide('SHOW_PREVIOUS_RECOMMENDATION');
    // "غيره، عايز حاجة خفيفة" / "قلت مش عايز سوشي": a new wish beats "next".
    const mood = readMood(text);
    const wish = mood.food.length > 0 || (mood.signal && !mood.anything);
    if (NEXT.test(text)) {
      return decide(
        viewing && !wish ? 'SHOW_NEXT_RECOMMENDATION' : 'SEARCH_FOOD',
        { query: text },
      );
    }
    if (viewing && NO.test(text)) return decide('SHOW_NEXT_RECOMMENDATION');
    if (viewing && !drafting && mood.avoid.length) {
      return decide('SEARCH_FOOD', { query: text });
    }
    if (REMOVE.test(text) && drafting) return decide('REMOVE_ITEM');
    if (DETAILS.test(text) && viewing) return decide('SHOW_DETAILS');
    if (REVIEW.test(text) && drafting) return decide('REVIEW_ORDER');
    if (STRONG_CONFIRM.test(text)) {
      if (drafting) return decide('CONFIRM_ORDER');
      if (viewing) return decide('ADD_ITEM');
      return decide('SEARCH_FOOD', { query: text });
    }
    if (SOFT_ACK.test(text)) {
      // "تمام" mid-draft means place it; while browsing it means nothing.
      if (state.phase === 'CONFIRMING_ORDER') return decide('CONFIRM_ORDER');
      if (viewing || drafting) return decide('NO_ACTION');
      return decide('ASK_CLARIFICATION');
    }
    return decide('SEARCH_FOOD', { query: text });
  }

  private rulePreferences(message: string): Preferences {
    const lower = message.toLowerCase();
    const tags = TAG_WORDS.filter((t) => lower.includes(t));
    const memory: Preference[] = [];

    const avoid = lower.match(
      /(?:no|don't|dont|avoid|allergic to|hate)\s+([a-z]+)/,
    );
    if (avoid?.[1]) memory.push({ type: 'avoid', value: avoid[1] });

    const budget = lower.match(/(?:under|below|max|budget)\s*\$?\s*(\d+)/);
    if (budget?.[1]) memory.push({ type: 'budget', value: budget[1] });

    if (lower.includes('hungry') || lower.includes('starving')) {
      memory.push({
        type: 'hungry',
        value: 'true',
        expires_at: new Date(Date.now() + 4 * 3600_000).toISOString(),
      });
    }
    return { tags, memory };
  }
}
