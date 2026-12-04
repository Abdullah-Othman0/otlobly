import { ConfigService } from '@nestjs/config';
import { DbService } from '../../db/db.service';
import {
  OrderRow,
  TelegramService,
  orderMessage,
  statusButtons,
} from './telegram.service';

const ORDER_ID = '3f2a9c1e-1111-4222-8333-444455556666';

const order = (over: Partial<OrderRow> = {}): OrderRow => ({
  id: ORDER_ID,
  status: 'placed',
  subtotal: '260',
  delivery_fee: '25',
  total: '285',
  distance_km: '1.8',
  contact_phone: '01001234567',
  address_line: '12 Road 9 <b>',
  address_floor: '3',
  address_apartment: '5',
  address_landmark: 'next to the metro',
  flags: ['first_order'],
  lat: 29.96,
  lng: 31.257,
  restaurant_name: 'Maadi Grill House',
  telegram_chat_id: '1001',
  items: [{ name: 'Kofta Plate', qty: 1, price: '260' }],
  ...over,
});

function harness(row: OrderRow | null) {
  const updates: unknown[][] = [];
  const db = {
    query: (text: string, params: unknown[]) => {
      if (text.includes('update public.orders')) {
        updates.push(params);
        return Promise.resolve({ rowCount: 1, rows: [] });
      }
      return Promise.resolve({ rowCount: row ? 1 : 0, rows: row ? [row] : [] });
    },
  } as unknown as DbService;
  const config = new ConfigService({
    telegram: { botToken: 'TOKEN', opsChatId: '999' },
  });
  const calls: { method: string; body: Record<string, unknown> }[] = [];
  global.fetch = jest.fn((url: string, init: { body: string }) => {
    calls.push({
      method: url.split('/').pop() ?? '',
      body: JSON.parse(init.body) as Record<string, unknown>,
    });
    return Promise.resolve({ ok: true } as Response);
  });
  return { service: new TelegramService(config, db), updates, calls };
}

const tap = (chatId: string, status: string) => ({
  callbackId: 'cb1',
  chatId,
  messageId: 7,
  data: `s:${ORDER_ID}:${status}`,
});

describe('restaurant order message', () => {
  it('carries what the rider needs and escapes customer text', () => {
    const text = orderMessage(order());
    expect(text).toContain('1× Kofta Plate — EGP 260');
    expect(text).toContain('Total EGP 285');
    expect(text).toContain('cash on delivery');
    expect(text).toContain('📞 01001234567');
    expect(text).toContain('12 Road 9 &lt;b&gt;, floor 3, apt 5');
    expect(text).toContain('https://maps.google.com/?q=29.960000,31.257000');
    expect(text).toContain('call before cooking');
  });

  it('offers only the next steps for each status', () => {
    const next = (s: Parameters<typeof statusButtons>[1]) =>
      statusButtons(ORDER_ID, s)
        .flat()
        .map((b) => b.callback_data.split(':')[2]);
    expect(next('placed')).toEqual(['confirmed', 'cancelled']);
    expect(next('confirmed')).toEqual(['out_for_delivery', 'cancelled']);
    expect(next('out_for_delivery')).toEqual(['completed']);
    expect(next('completed')).toEqual([]);
  });
});

describe('status buttons', () => {
  it('the restaurant chat moves its order forward', async () => {
    const h = harness(order());
    await h.service.handleButton(tap('1001', 'confirmed'));
    expect(h.updates).toEqual([[ORDER_ID, 'confirmed', 'placed']]);
  });

  it('ops can move any order', async () => {
    const h = harness(order());
    await h.service.handleButton(tap('999', 'cancelled'));
    expect(h.updates).toHaveLength(1);
  });

  it('another chat cannot touch the order', async () => {
    const h = harness(order());
    await h.service.handleButton(tap('5555', 'completed'));
    expect(h.updates).toHaveLength(0);
    expect(h.calls[0].body.text).toBe('Not your order');
  });

  it('a restaurant with no chat linked cannot be impersonated by an empty id', async () => {
    const h = harness(order({ telegram_chat_id: null }));
    await h.service.handleButton(tap('', 'confirmed'));
    expect(h.updates).toHaveLength(0);
  });

  it('cannot skip or go backwards', async () => {
    const h = harness(order({ status: 'placed' }));
    await h.service.handleButton(tap('1001', 'completed'));
    expect(h.updates).toHaveLength(0);

    const done = harness(order({ status: 'completed' }));
    await done.service.handleButton(tap('1001', 'confirmed'));
    expect(done.updates).toHaveLength(0);
  });

  it('ignores malformed button data', async () => {
    const h = harness(order());
    await h.service.handleButton({
      ...tap('1001', 'x'),
      data: 's:not-a-uuid:x',
    });
    expect(h.updates).toHaveLength(0);
  });
});

describe('order alert', () => {
  it('goes to the restaurant chat with buttons', async () => {
    const h = harness(order());
    await h.service.orderPlaced(ORDER_ID);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].body.chat_id).toBe('1001');
  });

  it('falls back to ops when the restaurant has no chat', async () => {
    const h = harness(order({ telegram_chat_id: null }));
    await h.service.orderPlaced(ORDER_ID);
    expect(h.calls).toHaveLength(1);
    expect(h.calls[0].body.chat_id).toBe('999');
    expect(String(h.calls[0].body.text)).toContain('call them');
  });

  it('never throws when Telegram is down', async () => {
    const h = harness(order());
    global.fetch = jest.fn(() => Promise.reject(new Error('network')));
    await expect(h.service.orderPlaced(ORDER_ID)).resolves.toBeUndefined();
  });
});
