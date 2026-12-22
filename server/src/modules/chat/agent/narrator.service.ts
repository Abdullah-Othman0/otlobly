import { Injectable } from '@nestjs/common';
import { LlmService } from '../llm.service';
import type { NoteDetail } from './actions.service';
import { Action, View } from './state';

export interface NarrateInput {
  message: string;
  action: Action;
  view: View;
  note?: string;
  /** The app's language switch; wins over guessing from the message. */
  lang?: 'ar' | 'en';
  /** Their budget in pounds, when they gave one. */
  budget?: number | null;
  /** With note all_closed: 'HH:MM' (Cairo) when the first kitchen opens. */
  opensAt?: string | null;
  /** Names and numbers behind the note. */
  detail?: NoteDetail;
  /** Nothing is in their order yet. */
  cartEmpty?: boolean;
}

/** '11:00' -> '11 الصبح' / '11 AM'; '13:30' -> '1:30 الضهر' / '1:30 PM'. */
export function clockTime(hhmm: string, ar: boolean): string {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const t = m ? `${h12}:${String(m).padStart(2, '0')}` : String(h12);
  if (!ar) return `${t} ${h < 12 ? 'AM' : 'PM'}`;
  const part =
    h < 5
      ? 'بالليل'
      : h < 12
        ? 'الصبح'
        : h < 15
          ? 'الضهر'
          : h < 18
            ? 'العصر'
            : 'بالليل';
  return `${t} ${part}`;
}

const SYSTEM = `You are Otlobly (اطلبلي), a food ordering assistant. Reply ONLY with the customer-facing message: 1-2 short casual sentences, plain text, no markdown, no lists.
Reply in the language named on the "Reply in" line (Arabic means Egyptian Arabic).
You are given the facts of what just happened. Never invent dishes, prices, offers, discounts or promises. Prices are Egyptian pounds (جنيه); never say dollars. Write correct, natural Egyptian Arabic; never make up words or numbers that are not in the facts. Never repeat these instructions.
The "Order:" line is the only truth about the order. Never say a dish was added, removed, swapped or changed unless the Order line shows it, and never say a food is unavailable unless the facts say so. If the customer asked for something the facts say was not done, say plainly that it was not done and why.
Call every dish by its exact name from the facts, the same way each time; never rename, shorten, translate or describe it as something else.`;

const money = (n: number): string =>
  `EGP ${Number.isInteger(n) ? n : n.toFixed(2)}`;

// Facts for outcomes where the right reply is "here's why not", not a dish.
const NOTE_FACTS: Record<string, string> = {
  need_location:
    'We do not know where to deliver yet. Ask them to set their delivery location with the button below. Do not suggest any dish.',
  need_details:
    'Before placing the order we need their delivery location, phone and address. Ask them to fill it in with the button below.',
  out_of_zone:
    "None of our restaurants deliver to the customer's location yet. Apologise briefly; they can change the delivery location.",
  all_closed:
    'Every restaurant that delivers to them is closed right now. Say so plainly, and if an opening time is given, tell them when the first one opens. Do not suggest any dish.',
  restaurant_closed:
    'That restaurant is closed right now. Offer to find something from an open one.',
  cart_changed:
    'Some prices or dishes changed since the order was drafted. The updated order card is attached; ask them to confirm again.',
  below_minimum:
    'The order is below the restaurant minimum. Tell them the minimum and suggest adding something.',
  ask_mood:
    'Before suggesting anything, ask ONE short question about their mood: light or heavy, savory or sweet, and a budget or whether it is for a group if it fits. Do not name or suggest any dish yet.',
  not_found:
    "Nothing near them has the food or cuisine they asked for. Say that plainly in one line, naming what they asked for, and ask what else they'd like: another kind of food or a dish name. Do not suggest or name any dish.",
  no_offers:
    'Otlobly has no offers or discounts yet. Say that honestly in one short clause. If a dish is shown, offer it as fitting their budget; otherwise ask for a budget or a kind of food so you can find something.',
  ack_draft:
    'Their order is still waiting, and its card is attached. Give the total and ask in one line whether to place it or change something.',
  not_in_order:
    'They asked to remove a dish that is not in their order, so nothing was removed. Say so, naming it, and show what is in the order.',
  group_hint:
    'They said how many people are eating. Nothing changed in the order. Ask in one line whether to make the dish that many, or add something to share.',
  updated:
    'They changed a quantity and the Order line shows the new amounts. Say what changed in a few words and the new total, then ask to place it.',
  all_done:
    'They said they want nothing now. Reply in one short friendly line that you are here when they want to order. No dish, no question.',
  ack_viewing:
    'A dish is on screen and they only acknowledged it. Ask in one line whether to order it or see another. Do not name a new dish.',
  dropped:
    'They refused a dish that was in their order draft, so it was taken out of the order. Say so in a few words, then offer the dish shown instead.',
  item_not_found:
    'The dish they asked to add was NOT found at any open restaurant that delivers to them, so nothing was added. Say so plainly, naming what they asked for, and ask for another dish.',
  other_kitchen:
    'The dish they want is from a different restaurant than their open order. One order comes from one restaurant, because that restaurant cooks and delivers it. Nothing was added. Ask in one line: start a new order from the other restaurant (the current order is dropped), or pick something else from the current one.',
  over_budget:
    'Adding that dish would take the total over the budget they gave, so it was NOT added yet. Say by how much it goes over and ask if they are sure, or if someone is eating with them. On yes it gets added. Do not refuse.',
  size_missing:
    'The size they asked for is not on this menu, so the dish named in the order went in instead. Say so in a few words and that they can change it.',
  declined_add:
    'They decided not to add the dish we asked about. The order is unchanged; give the total and ask whether to place it or change something.',
  no_cheaper:
    'They asked for something cheaper and nothing cheaper fits what they asked for; the dish shown is already the cheapest. Say so in one line and ask whether to order it or try something else. Do not pitch another dish.',
  switched_restaurant:
    'They agreed to start a new order from another restaurant, so the old order was dropped and this one started. Say so in a few words, naming what was taken out.',
  avoiding:
    'They said what they do not want. The dish shown is not that. Say in a few words that you will keep away from it, then offer the dish shown. Never say that what they refused was not found or is unavailable.',
  no_family:
    'They said how many people are eating. Nothing near them is made to share, so the dish shown is for one person. Say that plainly, offer the dish shown, and say you can make it one each when they add it.',
  group_qty:
    'They said how many people are eating and added one dish without a count. It is in the order ONCE (see the Order line). Ask in one line whether to make it one each (that many), or keep it as it is.',
  size_changed:
    'They asked for another size and the Order line shows the new dish. Say what it changed to and the new total, then ask to place it.',
  size_unavailable:
    'They asked for a size this restaurant does not have, so NOTHING changed: the Order line is unchanged. Say plainly that size is not on the menu here, list the sizes it does have from the facts, give the total, and ask whether to place the order as it is.',
  size_missing_search:
    'They asked for a size this restaurant does not make. The dish shown is the size it has. Say plainly that size is not available here, then offer the dish shown by its name and price.',
  size_same:
    'The dish in the order is already the size they asked for. Nothing changed. Say so in a few words and ask to place it.',
  group_ask:
    'They are feeding a crowd (an عزومة or a group) but did not say how many. The dish shown is made to share. Do NOT say nothing was found. Offer it in a few words with its price and how many it feeds if given, then ask how many people and whether they want a kind of food.',
  compare:
    'They asked to choose between two kinds of food. The dish shown is the best of the first kind and "Other option" is the best of the second. Compare the two in one or two sentences with their exact names and prices, and if the people count and how many of each cover them are given, say those totals using exactly the numbers given. Then ask which one they want, and ask how many people if no count is given. Do not say nothing was found.',
  group_plan:
    'They are feeding a crowd and the dish shown feeds fewer than them. Do NOT say nothing was found or that no tray that big exists. Say how many it feeds, how many of it cover them and what that comes to, using exactly the numbers given, then ask whether to add that many.',
  group_fits:
    'They said how many are eating and the dish shown already feeds that many. Say so in a few words and ask whether to add it.',
  group_added:
    'They are feeding a crowd, so the dish went in as many times as it takes to cover them (see the Order line). Say how many went in and that it covers them, give the total, and ask to place the order or add something.',
  no_match:
    'Nothing near them matches what they asked for. Say that plainly first, then offer the dish shown as an alternative. Never present it as what they asked for.',
};
const ARABIC = new RegExp('[\\u0600-\\u06FF]');
const moneyAr = (n: number): string =>
  `${Number.isInteger(n) ? n : n.toFixed(2)} جنيه`;
const isArabic = (s: string): boolean => ARABIC.test(s);

@Injectable()
export class NarratorService {
  constructor(private readonly llm: LlmService) {}

  async speak(input: NarrateInput): Promise<string> {
    if (this.llm.enabled) {
      const text = await this.llm.text(SYSTEM, this.facts(input), {
        maxTokens: 120,
      });
      const clean = text ? this.sanitize(text) : null;
      if (clean) return clean;
    }
    return this.template(input);
  }

  private facts(input: NarrateInput): string {
    const { view, action, note } = input;
    const lines = [
      `Reply in: ${this.isAr(input) ? 'Egyptian Arabic' : 'English'}`,
      `Customer said: "${input.message}"`,
      `Action taken: ${action}`,
    ];
    if (input.budget) {
      lines.push(
        `Their budget: up to ${moneyAr(input.budget)} (Egyptian pounds)`,
      );
    }
    if (note) lines.push(`Outcome note: ${note}`);
    if (note && NOTE_FACTS[note]) lines.push(NOTE_FACTS[note]);
    if (note === 'all_closed' && input.opensAt) {
      lines.push(
        `The first restaurant that delivers to them opens at ${clockTime(input.opensAt, this.isAr(input))} (Cairo time). Use exactly this time.`,
      );
    }
    const d = input.detail;
    if (d?.item) lines.push(`Dish in question: ${d.item}`);
    if (d?.itemKitchen) lines.push(`That dish's restaurant: ${d.itemKitchen}`);
    if (d?.orderKitchen) {
      lines.push(`Restaurant of their open order: ${d.orderKitchen}`);
    }
    if (d?.total !== undefined && d.budget !== undefined) {
      lines.push(
        `With it the total would be ${moneyAr(d.total)} including delivery; their budget is ${moneyAr(d.budget)}, so it goes over by ${moneyAr(d.over ?? d.total - d.budget)}.`,
      );
    }
    if (d?.sizeAsked && note === 'size_unavailable') {
      lines.push(`Size they asked for: ${d.sizeAsked} (not on this menu)`);
    } else if (d?.sizeAsked) {
      lines.push(
        `Size they asked for: ${d.sizeAsked} (not on the menu; ${d.item ?? 'the dish named'} is what they have)`,
      );
    }
    if (d?.to) lines.push(`Now in the order instead: ${d.to}`);
    if (d?.sizes?.length) {
      lines.push(`Sizes this restaurant has: ${d.sizes.join(', ')}`);
    }
    if (d?.people) lines.push(`People eating: ${d.people}`);
    if (d?.people && (note === 'size_changed' || note === 'size_unavailable')) {
      lines.push(
        `That dish is still ${d.qty ?? 1} in the order for ${d.people} people: end by asking whether to make it ${d.people}, one each, instead of asking to place the order.`,
      );
    }
    if (d?.serves) lines.push(`The dish shown feeds ${d.serves} people`);
    if (note === 'group_ask' && !d?.askKind) {
      lines.push('They already named the kind of food; ask only how many.');
    }
    if (d?.need && d.planTotal !== undefined) {
      lines.push(
        `${d.need} of it cover ${d.people ?? 'them'} people, for ${moneyAr(d.planTotal)} before delivery`,
      );
    }
    if (d?.other) {
      const o = d.other;
      lines.push(
        `Other option: ${o.name} (${money(o.price)}) from ${o.restaurant}${o.serves ? `, feeds ${o.serves}` : ''}${o.need && o.planTotal !== undefined ? `; ${o.need} of it cover ${d.people ?? 'them'} people, for ${moneyAr(o.planTotal)} before delivery` : ''}`,
      );
    }
    if (d?.avoided) lines.push(`They refused: ${d.avoided}`);
    if (d?.dropped?.length) {
      lines.push(`Taken out of the old order: ${d.dropped.join(', ')}`);
    }
    if (note === 'below_minimum' && view.order) {
      lines.push(`Minimum order: ${money(view.order.min_order)}`);
    }
    if (note === 'exhausted') {
      lines.push(
        'Nothing is left to show for this search. Do not pitch any dish; ask for a different cuisine, mood or budget.',
      );
    }
    if (view.food) {
      lines.push(
        `Now showing: ${view.food.name} (${money(view.food.price)}) from ${view.food.restaurant_name} — ${view.food.description}`,
        `Tags: ${view.food.tags.join(', ')}`,
        'The dish card is attached below your message, so do not list its details again. Invite a yes or another option.',
      );
      if (input.cartEmpty) {
        lines.push(
          'Their order is empty: offer this as their pick. Never say "add" or "more" (تزود، زود، كمان) about it.',
        );
      }
    }
    if (view.order) {
      lines.push(
        `Order: ${view.order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}`,
        `Total: ${money(view.order.total)} (incl. delivery ${money(view.order.delivery_fee)}), cash on delivery`,
        view.type === 'order_confirmation'
          ? `The order is already placed. Confirm it warmly, mention the order is on its way.`
          : `The order card is attached; ask for a yes before placing it.`,
      );
    }
    if (view.type === 'text' && !note) {
      lines.push('Nothing changed — keep the conversation going in one line.');
    }
    return lines.join('\n');
  }

  // Small free models sometimes leak their reasoning; drop anything that
  // reads like instructions rather than a reply.
  private sanitize(text: string): string | null {
    const first = text
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l && !/^(system|assistant|user)\s*:/i.test(l))
      .find((l) => !/we need to|as zo|instructions|system prompt/i.test(l));
    if (!first) return null;
    // "٢٩0": a model mixing digit styles. Prices and counts read one way.
    return first
      .replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
      .slice(0, 500);
  }

  private isAr(input: NarrateInput): boolean {
    return input.lang ? input.lang === 'ar' : isArabic(input.message);
  }

  private template(input: NarrateInput): string {
    const ar = this.isAr(input);
    const { view, note } = input;

    const d = input.detail ?? {};
    if (note === 'item_not_found') {
      return ar
        ? `مش لاقي ${d.item ?? 'الطبق ده'} في المطاعم اللي بتوصلك دلوقتي، فمضفتش حاجة. تحب حاجة تانية؟`
        : `I couldn't find ${d.item ?? 'that dish'} at the places that deliver to you, so I didn't add anything. Want something else?`;
    }
    if (note === 'other_kitchen') {
      const here =
        d.orderKitchen ?? (ar ? 'مطعم طلبك' : 'your current restaurant');
      const size = d.sizeAsked
        ? ar
          ? `مفيش ${d.sizeAsked}، المتاح ${d.item}. `
          : `No ${d.sizeAsked}; they have ${d.item}. `
        : '';
      return ar
        ? `${size}${d.item ?? 'ده'} من ${d.itemKitchen ?? 'مطعم تاني'}، وطلبك من ${here}، والطلب الواحد بيجي من مطعم واحد عشان هو اللي بيوصله. تحب أبدأ طلب جديد من ${d.itemKitchen ?? 'المطعم ده'} ولا تختار حاجة من ${here}؟`
        : `${size}${d.item ?? 'That'} is from ${d.itemKitchen ?? 'another restaurant'}, but your order is from ${here}, and one order comes from one restaurant since it delivers it. Start a new order there, or pick something from ${here}?`;
    }
    if (note === 'over_budget') {
      return ar
        ? `لو ضفت ${d.item ?? 'ده'} الإجمالي هيبقى ${moneyAr(d.total ?? 0)} بالتوصيل، يعني هنعدي ميزانيتك بـ ${moneyAr(d.over ?? 0)}. متأكد؟ ولا في حد معاك؟`
        : `Adding ${d.item ?? 'that'} makes the total ${money(d.total ?? 0)} with delivery, ${money(d.over ?? 0)} over your budget. Sure? Or is someone eating with you?`;
    }
    if (note === 'declined_add' && view.order) {
      return ar
        ? `تمام، سيبت الطلب زي ما هو بـ ${moneyAr(view.order.total)}. أأكده؟`
        : `Okay, the order stays as it was at ${money(view.order.total)}. Shall I place it?`;
    }
    if (note === 'size_missing' && view.order) {
      return ar
        ? `مفيش ${d.sizeAsked ?? 'المقاس ده'} عندهم، فحطيتلك ${d.item ?? 'المتاح'}. الإجمالي ${moneyAr(view.order.total)}. أأكده؟`
        : `They don't have ${d.sizeAsked ?? 'that size'}, so I added ${d.item ?? 'what they have'}. Total ${money(view.order.total)}. Place it?`;
    }
    if (note === 'no_cheaper' && view.food) {
      return ar
        ? `${view.food.name} بـ ${moneyAr(view.food.price)} هو أرخص حاجة لقيتها من اللي طلبته. تحب تطلبه ولا نجرب حاجة تانية؟`
        : `${view.food.name} at ${money(view.food.price)} is the cheapest match I found. Order it, or try something else?`;
    }
    if (note === 'need_details') {
      return ar
        ? 'قبل ما أأكد الطلب محتاج مكان التوصيل ورقم موبايلك وعنوانك بالتفصيل. كملهم من الزرار تحت.'
        : 'Before I place it I need your delivery pin, phone number and full address. Fill them in with the button below.';
    }
    if (note === 'need_location') {
      return ar
        ? 'محتاج أعرف أوصلك فين الأول. حدد مكان التوصيل من الزرار تحت.'
        : 'First I need to know where to deliver. Set your delivery location with the button below.';
    }
    if (note === 'ask_mood') {
      return ar
        ? 'قبل ما أقترح، مزاجك إيه؟ حاجة خفيفة ولا تقيلة، حادق ولا حلو؟ ولو في ميزانية أو انتو جماعة قولي.'
        : "Before I pick: light or heavy, savory or sweet? Tell me a budget too, or if it's for a group.";
    }
    if (note === 'out_of_zone') {
      return ar
        ? 'للأسف مفيش مطاعم بتوصل لمكانك لسه. ممكن تغير مكان التوصيل.'
        : 'Sorry, none of our restaurants deliver to your location yet. You can change your delivery location.';
    }
    if (note === 'all_closed') {
      if (input.opensAt) {
        const t = clockTime(input.opensAt, ar);
        return ar
          ? `كل المطاعم اللي بتوصلك قافلة دلوقتي، وأول واحد بيفتح الساعة ${t}.`
          : `Every restaurant that delivers to you is closed right now. The first one opens at ${t}.`;
      }
      return ar
        ? 'كل المطاعم اللي بتوصلك قافلة دلوقتي. جرب كمان شوية.'
        : 'Every restaurant that delivers to you is closed right now. Try again a bit later.';
    }
    if (note === 'restaurant_closed') {
      return ar
        ? 'المطعم ده قافل دلوقتي. تحب أدورلك على حاجة من مطعم فاتح؟'
        : "That restaurant is closed right now. Want me to find something from one that's open?";
    }
    if (note === 'cart_changed' && view.order) {
      return ar
        ? `في أسعار اتغيرت. الإجمالي دلوقتي ${moneyAr(view.order.total)}. أأكده؟`
        : `Some prices changed — your total is now ${money(view.order.total)}. Confirm again?`;
    }
    if (note === 'below_minimum' && view.order) {
      return ar
        ? `أقل طلب من المطعم ده ${moneyAr(view.order.min_order)}. تحب تضيف حاجة؟`
        : `This restaurant's minimum order is ${money(view.order.min_order)}. Want to add something?`;
    }
    if (note === 'no_results') {
      return ar
        ? 'مفيش حاجة مناسبة دلوقتي. قوللي مزاجك إيه أو ميزانيتك وأجرب تاني.'
        : "I couldn't find a match right now. Tell me a cuisine, mood, or budget and I'll try again.";
    }
    if (note === 'exhausted') {
      return ar
        ? 'خلصت الاقتراحات على الطلب ده. قوللي نوع تاني أو ميزانية وأدور من أول وجديد.'
        : "That's everything I have for this one. Give me another cuisine or a budget and I'll start a fresh search.";
    }
    if (note === 'no_offers') {
      if (view.food) {
        return ar
          ? `مفيش عروض في اطلبلي لسه، بس إيه رأيك في ${view.food.name} بـ ${moneyAr(view.food.price)}؟`
          : `No offers on Otlobly yet, but how about ${view.food.name} at ${money(view.food.price)}?`;
      }
      return ar
        ? 'مفيش عروض في اطلبلي لسه. قولي ميزانيتك أو نفسك في إيه وأجيبلك حاجة في حدودها.'
        : "There are no offers on Otlobly yet. Tell me your budget or what you feel like and I'll find something.";
    }
    if (note === 'not_found') {
      return ar
        ? 'مش لاقي اللي طلبته في المطاعم اللي بتوصلك دلوقتي. تحب نوع أكل تاني ولا اسم طبق معين؟'
        : 'None of the places that deliver to you have that right now. Want another kind of food, or a specific dish?';
    }
    if (note === 'no_match' && view.food && d.budget) {
      return ar
        ? `مفيش اللي طلبته في حدود ${moneyAr(d.budget)} بالتوصيل. أقرب حاجة ${view.food.name} بـ ${moneyAr(view.food.price)}، تمشي؟`
        : `Nothing like that fits ${money(d.budget)} with delivery. The closest is ${view.food.name} at ${money(view.food.price)}. Want it?`;
    }
    if (note === 'no_match' && view.food) {
      return ar
        ? `مش لاقي اللي طلبته قريب منك دلوقتي. إيه رأيك في ${view.food.name} بـ ${moneyAr(view.food.price)} بداله؟`
        : `Nothing near you matches that right now. How about ${view.food.name} at ${money(view.food.price)} instead?`;
    }
    if (note === 'size_missing_search' && view.food) {
      return ar
        ? `مفيش ${d.sizeAsked ?? 'الحجم ده'} هنا، المتاح ${view.food.name} بـ ${moneyAr(view.food.price)}. ينفع؟`
        : `They don't make ${d.sizeAsked ?? 'that size'}; they have ${view.food.name} at ${money(view.food.price)}. Will that do?`;
    }
    if (note === 'avoiding' && view.food) {
      const what = d.avoided ? ` عن ال${d.avoided.replace(/^ال/, '')}` : '';
      return ar
        ? `تمام، هبعد${what}. إيه رأيك في ${view.food.name} بـ ${moneyAr(view.food.price)}؟`
        : `Sure, I'll keep away from ${d.avoided ?? 'that'}. How about ${view.food.name} at ${money(view.food.price)}?`;
    }
    if (note === 'group_ask' && view.food) {
      // "تكفي 4-5" is often in the name already.
      const feeds =
        d.serves && !view.food.name.includes(String(d.serves))
          ? ar
            ? ` ويكفي ${d.serves}`
            : `, feeds ${d.serves}`
          : '';
      const ask = d.askKind
        ? ar
          ? 'هتكونوا كام واحد، وتحبوا نوع أكل معين؟'
          : "How many of you, and any kind of food you'd like?"
        : ar
          ? 'هتكونوا كام واحد عشان أحسبلك الكمية؟'
          : 'How many of you, so I can work out how much?';
      return ar
        ? `${d.askKind ? 'عزومة حلوة! ' : ''}عندنا ${view.food.name} بـ ${moneyAr(view.food.price)}${feeds}. ${ask}`
        : `${d.askKind ? 'Nice, a gathering! ' : ''}There's ${view.food.name} at ${money(view.food.price)}${feeds}. ${ask}`;
    }
    if (note === 'compare' && view.food && d.other) {
      const o = d.other;
      const a = view.food;
      const feeds = (name: string, n?: number) =>
        n && !name.includes(String(n))
          ? ar
            ? ` ويكفي ${n}`
            : `, feeds ${n}`
          : '';
      const counted =
        d.people && d.need && o.need
          ? ar
            ? ` انتو ${d.people}: هتحتاجوا ${d.need} من الأولى بـ ${moneyAr(d.planTotal ?? d.need * a.price)}، أو ${o.need} من التانية بـ ${moneyAr(o.planTotal ?? o.need * o.price)}.`
            : ` You're ${d.people}: ${d.need} of the first come to ${money(d.planTotal ?? d.need * a.price)}, or ${o.need} of the second to ${money(o.planTotal ?? o.need * o.price)}.`
          : '';
      const ask = d.people
        ? ar
          ? 'تختار أنهي؟'
          : 'Which one?'
        : ar
          ? 'هتكونوا كام واحد، وتختار أنهي؟'
          : 'How many of you, and which one?';
      return ar
        ? `عندي ${a.name} بـ ${moneyAr(a.price)}${feeds(a.name, d.serves)}، ولا ${o.name} بـ ${moneyAr(o.price)}${feeds(o.name, o.serves)}.${counted} ${ask}`
        : `There's ${a.name} at ${money(a.price)}${feeds(a.name, d.serves)}, or ${o.name} at ${money(o.price)}${feeds(o.name, o.serves)}.${counted} ${ask}`;
    }
    if (note === 'group_plan' && view.food && d.need && d.serves) {
      return ar
        ? `${view.food.name} بـ ${moneyAr(view.food.price)}${view.food.name.includes(String(d.serves)) ? '' : ` ويكفي ${d.serves}`}. انتو ${d.people}، فـ ${d.need} منه يكفوكم بـ ${moneyAr(d.planTotal ?? d.need * view.food.price)}. أضيف ${d.need}؟`
        : `${view.food.name} at ${money(view.food.price)} feeds ${d.serves}. You're ${d.people}, so ${d.need} of them cover you for ${money(d.planTotal ?? d.need * view.food.price)}. Add ${d.need}?`;
    }
    if (note === 'group_fits' && view.food) {
      return ar
        ? `${view.food.name} بـ ${moneyAr(view.food.price)}${view.food.name.includes(String(d.serves)) ? '' : ` يكفي ${d.serves}`}، يعني يكفيكم. أضيفه؟`
        : `${view.food.name} at ${money(view.food.price)} feeds ${d.serves}, enough for you. Add it?`;
    }
    if (note === 'no_family' && view.food) {
      return ar
        ? `مفيش وجبة عائلية قريبة منك دلوقتي. إيه رأيك في ${view.food.name} بـ ${moneyAr(view.food.price)}؟ لو عجبك أخليه ${d.people ?? ''} واحد عشان تكفيكم.`
        : `Nothing near you is made to share right now. How about ${view.food.name} at ${money(view.food.price)}? I can make it ${d.people ?? ''}, one each.`;
    }
    if (note === 'dropped' && view.food) {
      return ar
        ? `شلته من طلبك. إيه رأيك في ${view.food.name} بـ ${moneyAr(view.food.price)} بداله؟`
        : `Took it out of your order. How about ${view.food.name} at ${money(view.food.price)} instead?`;
    }
    if (note === 'all_done') {
      return ar
        ? 'تمام، ولو جعت أنا هنا.'
        : "Alright, I'm here whenever you're hungry.";
    }
    if (note === 'ack_viewing') {
      return ar
        ? 'تمام. تحب تطلبه ولا أجيبلك غيره؟'
        : 'Got it. Want to order it, or see another?';
    }
    if (note === 'at_start' && view.food) {
      return ar
        ? `${view.food.name} أول اقتراح. تحب تشوف اللي بعده؟`
        : `${view.food.name} was the first one. Want the next instead?`;
    }
    if (note === 'nothing_shown') {
      return ar
        ? 'قوللي اسم الطبق اللي عايزه وأضيفه على طلبك.'
        : "Tell me which dish you'd like and I'll add it to your order.";
    }
    if (note === 'empty_cart') {
      return ar
        ? 'الطلب فاضي لسه. تحب أرشحلك حاجة؟'
        : 'Your order is empty. Want a recommendation?';
    }
    if (note === 'cart_emptied' || note === 'cancelled') {
      return ar
        ? 'تمام، ألغيت الطلب. تحب نبدأ من الأول؟'
        : "Done, I've cleared the order. Want to start over?";
    }

    if (view.type === 'order_confirmation' && view.order) {
      return ar
        ? `تم تأكيد طلبك 🎉 الإجمالي ${moneyAr(view.order.total)}.`
        : `Your order is placed 🎉 Total ${money(view.order.total)}.`;
    }
    if (view.order) {
      const prefix =
        note === 'switched_restaurant'
          ? ar
            ? `بدأت طلب جديد من ${d.itemKitchen ?? 'المطعم التاني'}${d.dropped?.length ? ` وشلت ${d.dropped.join(' و')}` : ''}. `
            : `Started a fresh order from ${d.itemKitchen ?? 'the other kitchen'}${d.dropped?.length ? ` and took out ${d.dropped.join(', ')}` : ''}. `
          : '';
      if (note === 'group_hint') {
        return ar
          ? `تحب أخلي ${d.item ?? 'الطبق'} ${d.qty ?? 2} عشان تكفيكم، ولا أزود حاجة للمشاركة؟ طلبك دلوقتي ${moneyAr(view.order.total)}.`
          : `Want me to make ${d.item ?? 'it'} ${d.qty ?? 2}, or add something to share? Your order is ${money(view.order.total)} now.`;
      }
      if (note === 'group_added') {
        return ar
          ? `ضفت ${d.qty} عشان تكفي ${d.people}. الإجمالي ${moneyAr(view.order.total)}، أأكد الطلب ولا تزود حاجة؟`
          : `Added ${d.qty} so it covers ${d.people}. Total ${money(view.order.total)}; place it or add something?`;
      }
      if (note === 'group_qty' && d.item) {
        return ar
          ? `ضفت ${d.item} واحد. انتو ${d.people}، أخليه ${d.people} عشان تكفيكم ولا كده كفاية؟ الإجمالي دلوقتي ${moneyAr(view.order.total)}.`
          : `Added one ${d.item}. You're ${d.people}; make it ${d.people}, one each, or keep it at one? Total now ${money(view.order.total)}.`;
      }
      const forGroup =
        d.people && (note === 'size_changed' || note === 'size_unavailable')
          ? ar
            ? ` انتو ${d.people}، أخليه ${d.people} عشان تكفيكم ولا كده كفاية؟`
            : ` You're ${d.people}; make it ${d.people}, one each, or keep it at ${d.qty ?? 1}?`
          : '';
      if (note === 'size_changed' && d.to && forGroup) {
        return ar
          ? `غيرت ${d.item} لـ ${d.to}. الإجمالي ${moneyAr(view.order.total)}.${forGroup}`
          : `Swapped ${d.item} for ${d.to}. Total ${money(view.order.total)}.${forGroup}`;
      }
      if (note === 'size_unavailable' && forGroup) {
        return ar
          ? `مفيش ${d.sizeAsked ?? 'الحجم ده'} هنا، فسيبت ${d.item ?? 'الطبق'} زي ما هو.${forGroup}`
          : `There's no ${d.sizeAsked ?? 'such size'} here, so ${d.item ?? 'it'} stays as it is.${forGroup}`;
      }
      if (note === 'size_changed' && d.to) {
        return ar
          ? `غيرت ${d.item} لـ ${d.to}. الإجمالي ${moneyAr(view.order.total)}. أأكده؟`
          : `Swapped ${d.item} for ${d.to}. Total ${money(view.order.total)}. Shall I place it?`;
      }
      if (note === 'size_unavailable') {
        const has = d.sizes?.length
          ? ar
            ? ` الموجود: ${d.sizes.join('، ')}.`
            : ` They have: ${d.sizes.join(', ')}.`
          : '';
        return ar
          ? `مفيش ${d.sizeAsked ?? 'الحجم ده'} هنا، فسيبت ${d.item ?? 'الطبق'} زي ما هو.${has} الإجمالي ${moneyAr(view.order.total)}. أأكده كده؟`
          : `There's no ${d.sizeAsked ?? 'such size'} here, so ${d.item ?? 'it'} stays as it is.${has} Total ${money(view.order.total)}. Place it like this?`;
      }
      if (note === 'size_same') {
        return ar
          ? `${d.item ?? 'الطبق'} في طلبك بالحجم ده فعلًا. الإجمالي ${moneyAr(view.order.total)}. أأكده؟`
          : `${d.item ?? 'It'} is already that size. Total ${money(view.order.total)}. Shall I place it?`;
      }
      if (note === 'updated' && d.item) {
        return ar
          ? `خليت ${d.item} ${d.qty ?? ''}. ده طلبك، الإجمالي ${moneyAr(view.order.total)}. أأكده؟`
          : `Made it ${d.qty ?? ''} ${d.item}. Here's your order, ${money(view.order.total)} all in. Shall I place it?`;
      }
      if (note === 'not_in_order') {
        return ar
          ? `${d.item ?? 'ده'} مش في طلبك، فمشلتش حاجة. ده طلبك، الإجمالي ${moneyAr(view.order.total)}.`
          : `${d.item ?? 'That'} isn't in your order, so nothing came out. Here it is, ${money(view.order.total)} all in.`;
      }
      if (note === 'removed' && d.item) {
        return ar
          ? `شلت ${d.item}. ده طلبك، الإجمالي ${moneyAr(view.order.total)}. أأكده؟`
          : `Took out ${d.item}. Here's your order, ${money(view.order.total)} all in. Shall I place it?`;
      }
      const put =
        d.item && input.action === 'ADD_ITEM' && note !== 'switched_restaurant'
          ? ar
            ? `ضفت ${d.alsoAdded ? `${d.alsoAdded} و` : ''}${d.qty && d.qty > 1 ? `${d.qty} ` : ''}${d.item}. `
            : `Added ${d.alsoAdded ? `${d.alsoAdded} and ` : ''}${d.qty && d.qty > 1 ? `${d.qty}x ` : ''}${d.item}. `
          : '';
      return ar
        ? `${prefix}${put}ده طلبك، الإجمالي ${moneyAr(view.order.total)}. أأكده؟`
        : `${prefix}${put}Here's your order — ${money(view.order.total)} all in. Shall I place it?`;
    }
    if (view.food) {
      return ar
        ? `إيه رأيك في ${view.food.name} بـ ${moneyAr(view.food.price)}؟`
        : `How about ${view.food.name} at ${money(view.food.price)}?`;
    }
    return ar
      ? 'تمام. قوللي عايز تاكل إيه وأنا أرشحلك.'
      : "Got it. Tell me what you're in the mood for and I'll find it.";
  }
}
