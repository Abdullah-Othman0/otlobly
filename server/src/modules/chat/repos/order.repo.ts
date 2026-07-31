import { Injectable } from '@nestjs/common';
import { DbService } from '../db.service';
import { CartLine, Money } from '../agent/state';

@Injectable()
export class OrderRepo {
  constructor(private readonly db: DbService) {}

  async create(args: {
    userId: string;
    restaurantId: string | null;
    cart: CartLine[];
    money: Money;
    estimatedDelivery: Date;
  }): Promise<string> {
    return this.db.tx(async (client) => {
      const order = await client.query<{ id: string }>(
        `insert into public.orders
           (user_id, restaurant_id, status, fulfillment_type,
            subtotal, tax, delivery_fee, total, estimated_delivery)
         values ($1, $2, 'placed', 'vendor_delivery', $3, $4, $5, $6, $7)
         returning id`,
        [
          args.userId,
          args.restaurantId,
          args.money.subtotal,
          args.money.tax,
          args.money.delivery_fee,
          args.money.total,
          args.estimatedDelivery.toISOString(),
        ],
      );
      const orderId = order.rows[0].id;
      for (const line of args.cart) {
        await client.query(
          `insert into public.order_items (order_id, menu_item_id, name, qty, price_at_order)
           values ($1, $2, $3, $4, $5)`,
          [orderId, line.menu_item_id, line.name, line.qty, line.price],
        );
      }
      return orderId;
    });
  }
}
