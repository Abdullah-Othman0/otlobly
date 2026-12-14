import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DbService } from '../../db/db.service';

export type OrderStatus =
  'placed' | 'confirmed' | 'out_for_delivery' | 'completed' | 'cancelled';

// Only forward: a restaurant cannot un-deliver or un-cancel an order.
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'cancelled'],
  confirmed: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['completed'],
  completed: [],
  cancelled: [],
};

const BUTTON_LABEL: Record<OrderStatus, string> = {
  placed: '',
  confirmed: '✅ Accept',
  out_for_delivery: '🛵 Out for delivery',
  completed: '✔️ Delivered',
  cancelled: '❌ Cancel',
};

const FLAG_TEXT: Record<string, string> = {
  pin_far_from_gps:
    'Pin is far from where the phone was — call to confirm the address',
  mock_location: 'Phone reported a fake GPS location',
  first_order: 'First order from this customer — call before cooking',
};

export interface OrderRow {
  id: string;
  status: OrderStatus;
  subtotal: string;
  delivery_fee: string;
  total: string;
  distance_km: string | null;
  contact_phone: string | null;
  address_line: string | null;
  address_floor: string | null;
  address_apartment: string | null;
  address_landmark: string | null;
  flags: string[];
  lat: number | null;
  lng: number | null;
  restaurant_name: string | null;
  telegram_chat_id: string | null;
  items: { name: string; qty: number; price: string }[] | null;
}

interface InlineButton {
  text: string;
  callback_data: string;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const egp = (n: string | number): string => `EGP ${Number(n).toFixed(0)}`;

export const shortId = (id: string): string => id.slice(0, 8).toUpperCase();

export function statusButtons(
  orderId: string,
  status: OrderStatus,
): InlineButton[][] {
  const next = NEXT_STATUS[status] ?? [];
  return next.length
    ? [
        next.map((s) => ({
          text: BUTTON_LABEL[s],
          callback_data: `s:${orderId}:${s}`,
        })),
      ]
    : [];
}

export function orderMessage(o: OrderRow): string {
  const items = (o.items ?? [])
    .map((i) => `${i.qty}× ${esc(i.name)} — ${egp(Number(i.price) * i.qty)}`)
    .join('\n');
  const address = [
    o.address_line,
    o.address_floor && `floor ${o.address_floor}`,
    o.address_apartment && `apt ${o.address_apartment}`,
  ]
    .filter(Boolean)
    .join(', ');
  const lines = [
    `🆕 <b>Order #${shortId(o.id)}</b> — ${esc(o.restaurant_name ?? '')}`,
    '',
    items,
    '',
    `Subtotal ${egp(o.subtotal)} · Delivery ${egp(o.delivery_fee)}`,
    `<b>Total ${egp(o.total)} — 💵 cash on delivery</b>`,
    '',
    `📞 ${esc(o.contact_phone ?? 'no phone')}`,
    `📍 ${esc(address || 'no address')}`,
  ];
  if (o.address_landmark) lines.push(`🏷 ${esc(o.address_landmark)}`);
  if (o.lat !== null && o.lng !== null) {
    lines.push(
      `🗺 https://maps.google.com/?q=${o.lat.toFixed(6)},${o.lng.toFixed(6)}` +
        (o.distance_km ? ` (${Number(o.distance_km).toFixed(1)} km)` : ''),
    );
  }
  for (const f of o.flags ?? []) {
    lines.push(`⚠️ ${FLAG_TEXT[f] ?? esc(f)}`);
  }
  return lines.join('\n');
}

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly db: DbService,
  ) {}

  private get token(): string {
    return this.config.get<string>('telegram.botToken') ?? '';
  }

  private get opsChat(): string {
    return this.config.get<string>('telegram.opsChatId') ?? '';
  }

  /** Never throws: a Telegram outage must not fail the order. */
  async orderPlaced(orderId: string): Promise<void> {
    try {
      const order = await this.loadOrder(orderId);
      if (!order) return;
      const text = orderMessage(order);
      const sent =
        !!order.telegram_chat_id &&
        (await this.call('sendMessage', {
          chat_id: order.telegram_chat_id,
          text,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: statusButtons(order.id, order.status),
          },
        }));
      if (!sent) {
        // Ops gets the buttons too, so they can drive the order by phone.
        await this.call('sendMessage', {
          chat_id: this.opsChat,
          text: `☎️ Restaurant did not get this order on Telegram — call them.\n\n${text}`,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: statusButtons(order.id, order.status),
          },
        });
      }
    } catch (e) {
      this.logger.error(`order alert failed for ${orderId}: ${String(e)}`);
    }
  }

  /** Plain-text message to the ops chat. Never throws. */
  async alert(text: string): Promise<void> {
    if (!this.opsChat) return;
    await this.call('sendMessage', {
      chat_id: this.opsChat,
      text: text.slice(0, 4000),
    });
  }

  /**
   * A restaurant tapped a status button. Only the chat that received the
   * order (or ops) may move it, and only forward.
   */
  async handleButton(args: {
    callbackId: string;
    chatId: string;
    messageId: number;
    data: string;
  }): Promise<void> {
    const match = /^s:([0-9a-f-]{36}):([a-z_]+)$/.exec(args.data);
    if (!match) return this.answer(args.callbackId, 'Unknown button');
    const [, orderId, target] = match;

    const order = await this.loadOrder(orderId);
    const allowedChat =
      !!order &&
      ((!!order.telegram_chat_id && args.chatId === order.telegram_chat_id) ||
        (!!this.opsChat && args.chatId === this.opsChat));
    if (!order || !allowedChat) {
      return this.answer(args.callbackId, 'Not your order');
    }
    if (!NEXT_STATUS[order.status]?.includes(target as OrderStatus)) {
      return this.answer(args.callbackId, `Order is already ${order.status}`);
    }

    // `and status = $3` makes a double tap a no-op instead of a double move.
    const res = await this.db.query(
      `update public.orders
       set status = $2, status_updated_at = now()
       where id = $1 and status = $3`,
      [orderId, target, order.status],
    );
    if (!res.rowCount) {
      return this.answer(args.callbackId, 'Order changed, refresh');
    }
    await this.call('editMessageReplyMarkup', {
      chat_id: args.chatId,
      message_id: args.messageId,
      reply_markup: {
        inline_keyboard: statusButtons(orderId, target as OrderStatus),
      },
    });
    await this.answer(args.callbackId, `#${shortId(orderId)} → ${target}`);
  }

  /** Any message to the bot: tell the sender their chat id so ops can link it. */
  async replyWithChatId(chatId: string): Promise<void> {
    await this.call('sendMessage', {
      chat_id: chatId,
      text: `Otlobly orders bot.\nThis chat ID: <code>${esc(chatId)}</code>\nSend it to the Otlobly team to start receiving orders here.`,
      parse_mode: 'HTML',
    });
  }

  private async answer(callbackId: string, text: string): Promise<void> {
    await this.call('answerCallbackQuery', {
      callback_query_id: callbackId,
      text,
    });
  }

  private async loadOrder(orderId: string): Promise<OrderRow | null> {
    const res = await this.db.query<OrderRow>(
      `select o.id, o.status, o.subtotal, o.delivery_fee, o.total, o.distance_km,
              o.contact_phone, o.address_line, o.address_floor,
              o.address_apartment, o.address_landmark, o.flags,
              ST_Y(o.delivery_location::geometry) as lat,
              ST_X(o.delivery_location::geometry) as lng,
              r.name as restaurant_name, r.telegram_chat_id,
              (select json_agg(json_build_object(
                        'name', coalesce(nullif(mi.name_ar, ''), oi.name),
                        'qty', oi.qty, 'price', oi.price_at_order))
               from public.order_items oi
               left join public.menu_items mi on mi.id = oi.menu_item_id
               where oi.order_id = o.id) as items
       from public.orders o
       left join public.restaurants r on r.id = o.restaurant_id
       where o.id = $1`,
      [orderId],
    );
    return res.rows[0] ?? null;
  }

  /** True when Telegram accepted the call. No token or chat → no-op. */
  private async call(
    method: string,
    body: Record<string, unknown>,
  ): Promise<boolean> {
    if (!this.token || body.chat_id === '') {
      this.logger.warn(`telegram not configured, skipped ${method}`);
      return false;
    }
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${this.token}/${method}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!res.ok) {
        this.logger.error(`telegram ${method} ${res.status}`);
        return false;
      }
      return true;
    } catch (e) {
      this.logger.error(`telegram ${method} failed: ${String(e)}`);
      return false;
    }
  }
}
