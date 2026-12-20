import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TelegramService } from '../telegram/telegram.service';
import { ActionsService, Prompt } from './agent/actions.service';
import {
  Decision,
  DecisionArgs,
  DeciderService,
} from './agent/decider.service';
import { NarratorService } from './agent/narrator.service';
import { cuisineLabel, readMood } from './agent/mood';
import {
  Action,
  ConversationState,
  FoodView,
  OrderView,
  Phase,
  ViewType,
} from './agent/state';
import { ConversationRepo } from './repos/conversation.repo';

interface SendArgs {
  userId: string;
  email?: string;
  sessionId: string;
  content: string;
  action?: Action;
  args?: DecisionArgs;
  silent?: boolean;
  replay?: boolean;
  lang?: 'ar' | 'en';
}

interface CandidateResult {
  id: string;
  name: string;
  score: number;
  reasons: Record<string, number>;
}

export interface SendMessageResult {
  message: string;
  type: ViewType;
  state: Phase;
  action: Action;
  food: FoodView | null;
  order: OrderView | null;
  /** The app must collect something (delivery pin, phone) before going on. */
  prompt: Prompt | null;
  /** The chat's name after this turn, when there is one to give. */
  title: string | null;
  /** Kept for the pre-agent mobile build; same shape as before. */
  candidates: CandidateResult[];
  log_ids: string[];
}

// decide → execute → narrate. Nothing about food or orders lives here.
@Injectable()
export class ChatService {
  constructor(
    private readonly config: ConfigService,
    private readonly conversation: ConversationRepo,
    private readonly decider: DeciderService,
    private readonly actions: ActionsService,
    private readonly narrator: NarratorService,
    private readonly telegram: TelegramService,
  ) {}

  async send(args: SendArgs): Promise<SendMessageResult> {
    const { userId, email, sessionId, content, silent } = args;

    // Doubles as the ownership check — RLS does not apply to the pg role.
    const state = await this.conversation.loadState(userId, sessionId);
    if (!state) throw new NotFoundException('session not found');

    await this.conversation.ensureUser(userId, email);

    const decision = await this.decide(args, state, sessionId);
    if (!silent && !args.replay) {
      await this.conversation.appendMessage({
        userId,
        sessionId,
        role: 'user',
        content,
      });
    }
    // Preferences are written before the action runs so a search in the same
    // turn already ranks with them.
    await this.conversation.savePreferences(userId, decision.preferences);

    const result = await this.actions.execute(decision.action, {
      userId,
      state,
      args: decision.args,
      tapped: decision.source === 'client',
      lang: args.lang,
      message: content,
    });

    // A silent turn is a card edit: recompute and answer, say nothing.
    const message = silent
      ? ''
      : await this.narrator.speak({
          message: content,
          action: decision.action,
          view: result.view,
          note: result.note,
          lang: args.lang,
          budget: result.state.max_price,
          opensAt: result.opensAt,
          detail: result.detail,
          cartEmpty: result.state.cart.length === 0,
        });

    await this.conversation.saveState(sessionId, result.state);
    const title = silent
      ? null
      : chatTitle(result.state, args.lang ?? langOf(content));
    if (title) await this.conversation.setTitle(sessionId, title);
    if (!silent) {
      await this.conversation.appendMessage({
        userId,
        sessionId,
        role: 'assistant',
        content: message,
        type: result.view.type,
        payload: this.payload(
          result.view.food,
          result.view.order,
          result.prompt,
        ),
      });
    }

    // Fire and forget: the customer's confirmation must not wait on Telegram.
    if (result.view.type === 'order_confirmation' && result.view.order) {
      void this.telegram.orderPlaced(result.view.order.order_id);
    }

    return {
      message,
      type: result.view.type,
      state: result.state.phase,
      action: decision.action,
      food: result.view.food,
      order: result.view.order,
      prompt: result.prompt ?? null,
      title,
      candidates: result.state.candidates.slice(0, 3).map((c) => ({
        id: c.menu_item_id,
        name: c.name,
        score: c.score,
        reasons: c.reasons,
      })),
      log_ids: result.logIds ?? [],
    };
  }

  // A tap already carries its intent; only typed text needs the decider.
  private async decide(
    args: SendArgs,
    state: Parameters<DeciderService['decide']>[0]['state'],
    sessionId: string,
  ): Promise<Decision> {
    if (args.action) {
      return {
        action: args.action,
        args: args.args ?? {},
        preferences: { tags: [], memory: [] },
        source: 'client',
      };
    }
    const history = await this.conversation.recentTurns(
      sessionId,
      this.config.get<number>('chat.historyTurns') ?? 8,
    );
    return this.decider.decide({ message: args.content, state, history });
  }

  // The prompt is stored with the message so reopening the chat still shows
  // the "set delivery location" button.
  private payload(
    food: FoodView | null,
    order: OrderView | null,
    prompt?: Prompt,
  ): Record<string, unknown> | null {
    const extra = prompt ? { prompt } : {};
    if (food) return { food, ...extra };
    if (order) return { order, ...extra };
    return prompt ? extra : null;
  }
}

const langOf = (text: string): 'ar' | 'en' =>
  /[\u0600-\u06FF]/.test(text) ? 'ar' : 'en';

const clip = (s: string, n = 40): string =>
  s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;

/**
 * A short name for the chat: the order once there is one ("فتة حمص وكشري
 * من شام 24"), else what they are looking for ("أكل سوري في حدود 200").
 * Null keeps the current title.
 */
export function chatTitle(
  state: ConversationState,
  lang: 'ar' | 'en',
): string | null {
  const ar = lang === 'ar';
  // A placed order keeps the name it had while it was being built.
  if (state.order_id) return null;
  const crowd = state.group || (state.people !== null && state.people >= 3);
  const forN = state.people
    ? ar
      ? ` لـ ${state.people}`
      : ` for ${state.people}`
    : '';
  if (state.cart.length && crowd) {
    const kitchen = state.quote?.restaurant_name ?? state.cart[0].name;
    return clip(
      ar ? `عزومة${forN} من ${kitchen}` : `Gathering${forN} from ${kitchen}`,
      48,
    );
  }
  if (state.cart.length) {
    const [first, second] = state.cart.map((l) => l.name);
    const more = state.cart.length - 2;
    const dishes = second
      ? ar
        ? `${first} و${second}${more > 0 ? ` و${more} كمان` : ''}`
        : `${first} & ${second}${more > 0 ? ` +${more}` : ''}`
      : first;
    const kitchen = state.quote?.restaurant_name;
    const where = kitchen ? (ar ? ` من ${kitchen}` : ` from ${kitchen}`) : '';
    return clip(`${ar ? 'طلب ' : ''}${dishes}${where}`, 48);
  }
  if (!state.query) return null;
  const mood = readMood(state.query);
  const label = [
    cuisineLabel(state.query, ar),
    ...mood.food.slice(0, 2),
  ].filter(Boolean);
  if (crowd) {
    // "عزومة سي فود لـ 10", never the words they typed ("سي فود مفيش صنية").
    const kind = label[0] ?? '';
    return clip(
      ar
        ? `عزومة${kind ? ` ${kind}` : ''}${forN}`
        : `${kind ? `${kind} ` : ''}gathering${forN}`,
    );
  }
  if (!label.length) return null;
  const budget = state.max_price
    ? ar
      ? ` في حدود ${state.max_price}`
      : ` under ${state.max_price}`
    : '';
  return clip(`${label.join(' ')}${budget}`);
}
