import { Injectable } from '@nestjs/common';
import { LlmService } from '../llm.service';
import {
  asksOffers,
  dishRequest,
  eitherOr,
  namesCuisine,
  readMood,
  readPeople,
} from './mood';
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
  /** Yes to the dish we asked about (over budget, other kitchen). */
  confirm?: boolean;
  /** No to it: keep the order as it was. */
  decline?: boolean;
  /** "لا خلاص" with nothing in the order. */
  done?: boolean;
  /** "احنا 4" with an order open: qty is how many are eating. */
  group?: boolean;
  /** "افهم أنا عايز إيه الأول": ask about their mood, show nothing. */
  ask?: boolean;
  /** "خلي الكشري وسط": item names the line and the size they want. */
  size?: boolean;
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
const BARE_YES =
  /^\s*(اه|آه|أه|ايوه|أيوه|ايوة|أيوة|ايوا|أيوا|يب|اكيد|أكيد|yes|yeah|yep|yup|sure)\s*[.!؟?]*\s*$/i;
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

const REMOVE_WORDS =
  /\b(remove|delete|take off|drop|the|from|my order|please)\b|شيلها|شيله|شيلي|شيل|احذف|امسح|من الطلب|من الأوردر|لو سمحت|خالص/gi;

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
    // "عايز وجبة تكفي ٥": how many are eating is a search for sharing
    // dishes, never a dish called "تكفي".
    // "عندي عزومة" is the same ask with the count still to come.
    const peopleOnly =
      (mood.people !== null || mood.group) && !mood.food.length;
    if (
      !input.state.cart.length &&
      (namesCuisine(input.message) ||
        budgetOnly ||
        offersOnly ||
        peopleOnly ||
        eitherOr(input.message) !== null)
    ) {
      return {
        action: 'SEARCH_FOOD',
        args: { query: input.message.trim() },
        preferences: this.rulePreferences(input.message),
        source: 'rules',
      };
    }
    // We asked "هتعدي الميزانية، متأكد؟" or "ده من مطعم تاني": the answer is
    // read here, so a free model can't turn "زود الكشري" into a second fatta.
    const answer = input.state.pending
      ? pendingAnswer(input.message, input.state.pending.candidate.name)
      : null;
    if (answer) {
      const drafting = input.state.cart.length > 0;
      return {
        action:
          answer === 'yes'
            ? 'ADD_ITEM'
            : drafting
              ? 'REVIEW_ORDER'
              : 'NO_ACTION',
        args: answer === 'yes' ? { confirm: true } : { decline: true },
        preferences: { tags: [], memory: [] },
        source: 'rules',
      };
    }
    // "لا خلاص" / "خلاص كده" with an order open and nothing asked: they are
    // done adding, so show the order, never search for "لا خلاص".
    const said = input.message.trim();
    if (input.state.cart.length && said && DONE_ADDING.test(said)) {
      return {
        action: 'REVIEW_ORDER',
        args: {},
        preferences: { tags: [], memory: [] },
        source: 'rules',
      };
    }
    // The same words with nothing in the order: they want nothing now. A bare
    // "لا" to a dish on screen is "not this one", so it needs "خلاص".
    if (
      !input.state.cart.length &&
      said &&
      DONE_ADDING.test(said) &&
      (!input.state.candidates.length || ALL_DONE.test(said))
    ) {
      return {
        action: 'NO_ACTION',
        args: { done: true },
        preferences: { tags: [], memory: [] },
        source: 'rules',
      };
    }
    // "مش تفهم أنا عايز إيه الأول؟": they want a question, not a dish.
    if (said && ASK_ME.test(said)) {
      return {
        action: 'ASK_CLARIFICATION',
        args: { ask: true },
        preferences: { tags: [], memory: [] },
        source: 'rules',
      };
    }
    // "احنا 4" with an order open: ask about the quantity, never search.
    const group = input.state.cart.length
      ? (readGroup(said) ?? readPeople(said).people)
      : null;
    if (group) {
      return {
        action: 'NO_ACTION',
        args: { qty: group, group: true },
        preferences: { tags: [], memory: [] },
        source: 'rules',
      };
    }
    // "زود كشري" / "ضيف بيبسي" names the dish to add; the rules read it.
    const added = readAdd(input.message);
    if (added && (input.state.cart.length || input.state.candidates.length)) {
      return {
        action: 'ADD_ITEM',
        args: added,
        preferences: { tags: [], memory: [] },
        source: 'rules',
      };
    }
    // "خلي الكشري وسط" / "خليه كبير": a size on a dish in the order. The
    // action checks the menu has it; a model said "changed it" when it didn't.
    if (input.state.cart.length && readSizeSwap(said)) {
      return {
        action: 'UPDATE_ITEM',
        args: { item: said, size: true },
        preferences: { tags: [], memory: [] },
        source: 'rules',
      };
    }
    // A bare count on a one-dish order: no model needed, and none should
    // read "اتنين" as a dish.
    const qty = input.state.cart.length
      ? readQuantity(input.message, input.state.cart)
      : null;
    if (qty !== null) {
      return {
        action: 'UPDATE_ITEM',
        args: { qty },
        preferences: { tags: [], memory: [] },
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
    if (REMOVE.test(text) && drafting) {
      // "شيل البيبسي" names the line; a bare "شيله" means the last one.
      const named = text.replace(REMOVE_WORDS, ' ').replace(/\s+/g, ' ').trim();
      return decide('REMOVE_ITEM', named.length > 1 ? { item: named } : {});
    }
    if (DETAILS.test(text) && viewing) return decide('SHOW_DETAILS');
    if (REVIEW.test(text) && drafting) return decide('REVIEW_ORDER');
    // "الطلب" with nothing in the order: say it's empty, don't search for a
    // dish called "طلب".
    if (REVIEW.test(text)) {
      const rest = readMood(text.replace(REVIEW, ' '));
      if (!rest.food.length && !rest.signal) return decide('REVIEW_ORDER');
    }
    // "عايز اتنين" / "خليهم 3" / "كمان واحد" on an open order is a quantity,
    // not a search for a dish called "اتنين".
    if (drafting) {
      const qty = readQuantity(text, state.cart);
      if (qty !== null) return decide('UPDATE_ITEM', { qty });
    }
    if (viewing && !drafting) {
      const qty = readQuantity(text, [{ qty: 0 }]);
      if (qty !== null) return decide('ADD_ITEM', { qty });
    }
    if (STRONG_CONFIRM.test(text)) {
      if (drafting) return decide('CONFIRM_ORDER');
      if (viewing) return decide('ADD_ITEM');
      return decide('SEARCH_FOOD', { query: text });
    }
    // A bare "اه" answers our last question: "أأكده؟" on an open order,
    // "إيه رأيك في X؟" on a dish card. It is never a dish called "اه".
    if (BARE_YES.test(text)) {
      if (drafting) return decide('CONFIRM_ORDER');
      if (viewing) return decide('ADD_ITEM');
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

const NUMBER_WORDS: Record<string, number> = {
  واحد: 1,
  واحدة: 1,
  وحدة: 1,
  one: 1,
  اتنين: 2,
  اثنين: 2,
  إتنين: 2,
  تنين: 2,
  two: 2,
  double: 2,
  تلاتة: 3,
  تلاته: 3,
  ثلاثة: 3,
  ثلاثه: 3,
  three: 3,
  اربعة: 4,
  أربعة: 4,
  اربعه: 4,
  أربعه: 4,
  four: 4,
  خمسة: 5,
  خمسه: 5,
  five: 5,
  ستة: 6,
  سته: 6,
  six: 6,
};
const MORE =
  /كمان|زيادة|زياده|زود|زوّد|زوده|تاني واحد|one more|another one|\+\s*1/i;
// Filler around a quantity; anything else means the line is about more than
// the count, so it is left to the other rules.
const QTY_FILLER = new Set(
  'عايز عاوز عايزين خلي خليه خليها خليهم خليهوم اجعله اجعلها خلّي يبقى يبقوا خليها نخليه نخليهم منه منها منهم بدل بدال من حتة حته طلب طلبات قطعة قطع اكتر أكتر بس make it make them i want want give me x of them please لو سمحت please'.split(
    ' ',
  ),
);

/** The new quantity for a one-line cart, or null when the text isn't one. */
export function readQuantity(
  text: string,
  cart: { qty: number }[],
): number | null {
  const t = text
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[.!؟?،,]/g, ' ')
    .trim();
  if (!t) return null;
  const words = t.split(/\s+/);
  if (cart.length === 1 && MORE.test(t)) {
    const rest = t.replace(MORE, ' ').split(/\s+/).filter(Boolean);
    if (rest.every((w) => QTY_FILLER.has(w) || NUMBER_WORDS[w] === 1)) {
      return Math.min(cart[0].qty + 1, 20);
    }
  }
  if (cart.length !== 1) return null;
  let qty: number | null = null;
  for (const w of words) {
    const m = /^x?(\d{1,2})x?$/.exec(w);
    const n = m ? Number(m[1]) : NUMBER_WORDS[w];
    if (n !== undefined) {
      if (qty !== null) return null;
      qty = n;
    } else if (!QTY_FILLER.has(w)) {
      return null;
    }
  }
  return qty !== null && qty >= 1 && qty <= 20 ? qty : null;
}

// "اه" / "متأكد" / "معايا حد" / "زوده": yes to the dish we asked about.
const YES =
  /(^|\s)(yes|yeah|yep|yup|sure|ok|okay|go ahead|do it|add it)(\s|$)|^\s*(اه|آه|أه|ايوه|أيوه|ايوة|أيوة|ايوا|أيوا|اوك|أوك|اوكي|يلا|ماشي|تمام|موافق|طيب)(\s|$|[.!؟?،,])|متأكد|متاكد|اكيد|أكيد|عادي|ملكش دعوة|مالكش دعوة|ملكش دعوه|معايا حد|معايا صاحبي|معايا صحابي|مع صاحبي|مع صحابي|مع حد|هناكل|اعتمد|زوده|زودها|ضيفه|ضيفها|حطه|حطها|خده|خدها|ابدأ|ابدا طلب|طلب جديد|start a new|new order/i;
const NOPE =
  /^\s*(لا|لأ|لاء|لاا+|no|nope|nah|خلاص|بلاش|مش لازم|سيبك|فكك|انسى|انسي)(\s|$|[.!؟?،,])|مش عايزه|مش عاوزه|خليه زي ما هو|سيبه زي ما هو|keep it|leave it/i;

// Words that answer the question rather than name a dish.
const ANSWER_WORD =
  /^(اه|آه|أه|ايوه|أيوه|ايوة|أيوة|ايوا|أيوا|اوك|أوك|اوكي|يلا|ماشي|تمام|موافق|طيب|لا|لأ|لاء|خلاص|بلاش|متأكد|متاكد|اكيد|أكيد|عادي|ملكش|مالكش|دعوة|دعوه|معايا|حد|صاحبي|صحابي|مع|هناكل|انا|أنا|هاكل|yes|yeah|yep|sure|ok|okay|no|nope|nah)$/i;

/** 'yes'/'no' to the dish we asked about, or null when they moved on. */
export function pendingAnswer(
  text: string,
  pendingName: string,
): 'yes' | 'no' | null {
  const t = text.trim();
  if (!t) return null;
  // Naming another dish is a new ask, not an answer.
  const named = dishRequest(t).words.filter((w) => !ANSWER_WORD.test(w));
  const hay = pendingName.toLowerCase();
  const namesPending =
    named.length > 0 && named.every((w) => hay.includes(w.toLowerCase()));
  const namesOther =
    named.length > 0 && !namesPending && readMood(t).food.length > 0;
  if (YES.test(t) && !namesOther) return 'yes';
  if (namesPending && /زود|ضيف|حط|هات|add/i.test(t)) return 'yes';
  if (NOPE.test(t) && !namesOther) return 'no';
  return null;
}

const DONE_ADDING =
  /^(لا|لأ|لاء|no|nope)?[\s،,]*(خلاص|كده|كفاية|بس|that's it|thats it|done|nothing else)?[\s،,]*(كده|كفايه|كفاية|بس)?[.!؟?]*$/i;

const ALL_DONE = /خلاص|كفاي|done|that'?s it|nothing else/i;

const ADD_VERB =
  /^\s*(?:و\s*)?(?:زود|زوّد|زودلي|ضيف|ضيفلي|ضيّف|حط|حطلي|هات|هاتلي|add)\s+(.+)$/i;

/** "زود كشري ميديم" → item "كشري ميديم"; a bare count is left to quantity. */
export function readAdd(text: string): { item: string; qty?: number } | null {
  const m = ADD_VERB.exec(text.trim());
  if (!m) return null;
  const rest = m[1].replace(/[.!؟?]+$/, '').trim();
  const { words } = dishRequest(rest);
  const n = rest
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .split(/\s+/)
    .map((w) => (/^\d{1,2}$/.test(w) ? Number(w) : NUMBER_WORDS[w]))
    .find((v) => v !== undefined && v >= 1 && v <= 20);
  // "add it", "زود ده", "زود 2": the dish on screen.
  if (!words.length || IT.test(rest)) {
    return IT.test(rest) || n
      ? n
        ? { item: '', qty: n }
        : { item: '' }
      : null;
  }
  return n ? { item: rest, qty: n } : { item: rest };
}

const IT = /^(it|this|that|this one|that one|ده|دا|دي|دى|ديه|واحد|منه)$/i;

// "مش تفهم أنا عايز إيه الأول؟", "اسألني الأول", "ask me first".
const ASK_ME =
  /(?:^|[\s،,])(?:تفهم|تفهمني|افهم|إفهم|افهمني|تعرف|تسأل|تسال|تسألني|تساليني|اسأل|اسال)\s+(?:الأول\s+|الاول\s+)?(?:انا|أنا|إنا)\s+(?:عايز|عاوز|عايزة|محتاج|نفسي|حابب)|اسألني|اسالني|إسألني|ask me( first| what)|understand what i want|figure out what i want/i;

const SWAP_VERB =
  /(?:^|\s)(?:خلي|خليه|خليها|خليهم|خليلي|غير|غيره|غيرها|غيرلي|بدل|بدله|بدلها|اعمله|اعملها|خليه يبقى|make it|make them|change it to|switch to|change to)(?:\s|$)/i;

/** "خلي الكشري وسط", "خليه كبير", "make it large": a size on an order line. */
export function readSizeSwap(text: string): boolean {
  const t = text.trim();
  if (!t || ADD_VERB.test(t)) return false;
  const { sizeWord, words } = dishRequest(t);
  if (!sizeWord) return false;
  // "وسط" on its own, or with a verb that changes the dish.
  return SWAP_VERB.test(t) || words.length === 0;
}

/** "احنا 4", "we are 3": how many are eating, with an order open. */
export function readGroup(text: string): number | null {
  const m =
    /(?:احنا|إحنا|we are|we're)\s+(\S+)\s*(?:أشخاص|اشخاص|أفراد|افراد|نفر|people|of us)?/i.exec(
      text.trim(),
    );
  if (!m) return null;
  const raw = m[1].replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const n = /^\d{1,2}$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
  return n && n >= 2 && n <= 20 ? n : null;
}
