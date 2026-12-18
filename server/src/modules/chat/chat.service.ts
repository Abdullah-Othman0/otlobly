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
import { Action, FoodView, OrderView, Phase, ViewType } from './agent/state';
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
        });

    await this.conversation.saveState(sessionId, result.state);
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
