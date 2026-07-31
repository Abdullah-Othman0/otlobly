import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActionsService } from './agent/actions.service';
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
  lat?: number;
  lng?: number;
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
  ) {}

  async send(args: SendArgs): Promise<SendMessageResult> {
    const { userId, email, sessionId, content, silent } = args;

    // Doubles as the ownership check — RLS does not apply to the pg role.
    const state = await this.conversation.loadState(userId, sessionId);
    if (!state) throw new NotFoundException('session not found');

    // Before the decision, so a search in this same turn ranks by where they
    // are now and not where they were last message.
    await this.conversation.ensureUser(userId, email, args.lat, args.lng);

    const decision = await this.decide(args, state, sessionId);
    if (!silent) {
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
    });

    // A silent turn is a card edit: recompute and answer, say nothing.
    const message = silent
      ? ''
      : await this.narrator.speak({
          message: content,
          action: decision.action,
          view: result.view,
          note: result.note,
        });

    await this.conversation.saveState(sessionId, result.state);
    if (!silent) {
      await this.conversation.appendMessage({
        userId,
        sessionId,
        role: 'assistant',
        content: message,
        type: result.view.type,
        payload: this.payload(result.view.food, result.view.order),
      });
    }

    return {
      message,
      type: result.view.type,
      state: result.state.phase,
      action: decision.action,
      food: result.view.food,
      order: result.view.order,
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

  private payload(
    food: FoodView | null,
    order: OrderView | null,
  ): Record<string, unknown> | null {
    if (food) return { food };
    if (order) return { order };
    return null;
  }
}
