import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatService } from './chat.service';
import { ActionsService } from './agent/actions.service';
import { DeciderService } from './agent/decider.service';
import { NarratorService } from './agent/narrator.service';
import { Candidate, ConversationState, initialState } from './agent/state';
import { LlmService } from './llm.service';
import { CatalogRepo } from './repos/catalog.repo';
import { ConversationRepo } from './repos/conversation.repo';
import { OrderRepo } from './repos/order.repo';
import { DeliveryRepo } from './repos/delivery.repo';
import { TelegramService } from '../telegram/telegram.service';

const offlineLlm = { enabled: false } as unknown as LlmService;

const candidate = (id: string, name: string): Candidate => ({
  menu_item_id: id,
  restaurant_id: 'r1',
  restaurant_name: 'Otlobly Kitchen',
  name,
  description: 'd',
  image_url: '',
  price: 20,
  category: 'Mains',
  tags: [],
  score: 50,
  reasons: {},
  distance_km: 1,
  delivery_fee: 25,
});

const delivery = {
  coverage: () => Promise.resolve('ok'),
  quote: () =>
    Promise.resolve({
      restaurant_name: 'Otlobly Kitchen',
      in_range: true,
      open: true,
      distance_km: 2,
      delivery_fee: 25,
      min_order: 0,
      eta_minutes: 30,
    }),
  profile: () =>
    Promise.resolve({
      has_location: true,
      phone: '01001234567',
      address_line: '12 Road 9',
      gps_gap_m: 10,
      mocked: false,
      prior_orders: 1,
    }),
} as unknown as DeliveryRepo;

function harness(opts: {
  owns: boolean;
  state?: ConversationState;
  delivery?: DeliveryRepo;
}) {
  const writes: string[] = [];
  let saved: ConversationState = opts.state ?? initialState();
  let rankCalls = 0;

  const conversation = {
    loadState: () => Promise.resolve(opts.owns ? saved : null),
    saveState: (_id: string, s: ConversationState) => {
      saved = s;
      return Promise.resolve();
    },
    ensureUser: () => {
      writes.push('users');
      return Promise.resolve();
    },
    recentTurns: () => Promise.resolve([]),
    setTitle: () => Promise.resolve(),
    appendMessage: () => {
      writes.push('chat_messages');
      return Promise.resolve();
    },
    savePreferences: () => {
      writes.push('preferences');
      return Promise.resolve();
    },
  } as unknown as ConversationRepo;

  const catalog = {
    rank: () => {
      rankCalls += 1;
      return Promise.resolve([
        candidate('a', 'Koshari'),
        candidate('b', 'Kofta'),
      ]);
    },
    menuLines: (ids: string[]) =>
      Promise.resolve(
        ids.map((id) => ({
          id,
          name: id === 'a' ? 'Koshari' : 'Kofta',
          price: 20,
          restaurant_id: 'r1',
        })),
      ),
    findByName: () => Promise.resolve(null),
    logRecommendations: () => Promise.resolve(['log1']),
    setOutcome: () => Promise.resolve(),
  } as unknown as CatalogRepo;

  const orders = {
    create: () => Promise.resolve('order-1'),
  } as unknown as OrderRepo;

  const config = new ConfigService({
    chat: { candidateLimit: 10, taxRate: 0 },
  });

  const alerted: string[] = [];
  const telegram = {
    orderPlaced: (id: string) => {
      alerted.push(id);
      return Promise.resolve();
    },
  } as unknown as TelegramService;

  const service = new ChatService(
    config,
    conversation,
    new DeciderService(offlineLlm),
    new ActionsService(config, catalog, orders, opts.delivery ?? delivery),
    new NarratorService(offlineLlm),
    telegram,
  );

  return {
    service,
    writes,
    alerted,
    state: () => saved,
    rankCalls: () => rankCalls,
  };
}

describe('ChatService.send', () => {
  it('rejects a session the user does not own, before any write', async () => {
    const h = harness({ owns: false });

    await expect(
      h.service.send({
        userId: 'attacker',
        sessionId: 'someone-elses-session',
        content: 'hi',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(h.writes).toHaveLength(0);
  });

  it('searches on a craving and remembers what it showed', async () => {
    const h = harness({ owns: true });

    const res = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'عايز حاجة سبايسي',
    });

    expect(res.action).toBe('SEARCH_FOOD');
    expect(res.state).toBe('VIEWING_RECOMMENDATION');
    expect(res.food?.name).toBe('Koshari');
    expect(h.state().candidates).toHaveLength(2);
  });

  it('asks about the mood before searching when nothing was named', async () => {
    const h = harness({ owns: true });
    const asked = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'اكل',
    });
    expect(asked.food).toBeNull();
    expect(h.rankCalls()).toBe(0);

    const res = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'حاجة خفيفة',
    });
    expect(res.action).toBe('SEARCH_FOOD');
    expect(res.food?.name).toBe('Koshari');
    expect(h.rankCalls()).toBe(1);
  });

  it('"غيره" shows the next stored result instead of searching again', async () => {
    const h = harness({ owns: true });
    await h.service.send({ userId: 'u1', sessionId: 's1', content: 'كشري' });
    expect(h.rankCalls()).toBe(1);

    const res = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'غيره',
    });

    expect(res.action).toBe('SHOW_NEXT_RECOMMENDATION');
    expect(res.food?.name).toBe('Kofta');
    expect(h.rankCalls()).toBe(1);
  });

  it('a tapped action skips the decider and runs verbatim', async () => {
    const h = harness({ owns: true });
    const res = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'Show another',
      action: 'SEARCH_FOOD',
    });
    expect(res.action).toBe('SEARCH_FOOD');
    expect(res.food?.name).toBe('Koshari');
  });

  it('a silent quantity edit reprices without writing chat messages', async () => {
    const h = harness({ owns: true });
    await h.service.send({ userId: 'u1', sessionId: 's1', content: 'كشري' });
    await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'Sounds good',
      action: 'ADD_ITEM',
    });
    const before = h.writes.filter((w) => w === 'chat_messages').length;

    const res = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'quantity',
      action: 'UPDATE_ITEM',
      args: { item: 'Koshari', qty: 3 },
      silent: true,
    });

    expect(res.order?.items[0].quantity).toBe(3);
    // 3 x 20 = 60 + the kitchen's 25 EGP delivery fee
    expect(res.order?.total).toBe(85);
    expect(res.message).toBe('');
    expect(h.writes.filter((w) => w === 'chat_messages').length).toBe(before);
  });

  it('"اعتمد" then "تمام" places the order without another search', async () => {
    const h = harness({ owns: true });
    await h.service.send({ userId: 'u1', sessionId: 's1', content: 'كشري' });

    const drafted = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'اعتمد',
    });
    expect(drafted.type).toBe('order_details');
    expect(drafted.order?.items[0].name).toBe('Koshari');

    const review = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'الطلب',
    });
    expect(review.state).toBe('CONFIRMING_ORDER');

    const placed = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'تمام',
    });
    expect(placed.action).toBe('CONFIRM_ORDER');
    expect(placed.type).toBe('order_confirmation');
    expect(placed.order?.order_id).toBe('order-1');
    expect(h.rankCalls()).toBe(1);
    expect(h.alerted).toEqual(['order-1']);
  });

  it('asks the app for a delivery pin and alerts nobody', async () => {
    const h = harness({
      owns: true,
      delivery: {
        ...delivery,
        coverage: () => Promise.resolve('missing'),
      } as unknown as DeliveryRepo,
    });
    const res = await h.service.send({
      userId: 'u1',
      sessionId: 's1',
      content: 'عايز كشري',
    });
    expect(res.prompt).toBe('delivery_details');
    expect(res.food).toBeNull();
    expect(res.message).toContain('مكان التوصيل');
    expect(h.alerted).toHaveLength(0);
  });
});
