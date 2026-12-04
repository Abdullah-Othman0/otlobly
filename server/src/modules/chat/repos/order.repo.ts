import { Injectable } from '@nestjs/common';
import { DbService } from '../../../db/db.service';
import { CartLine, Money } from '../agent/state';

@Injectable()
export class OrderRepo {
  constructor(private readonly db: DbService) {}

  /**
   * The delivery pin, phone and address are copied from the customer's row
   * at the moment of ordering — editing them later must not move an order
   * that is already on its way.
   */
  async create(args: {
    userId: string;
    restaurantId: string | null;
    cart: CartLine[];
    money: Money;
    estimatedDelivery: Date;
    distanceKm: number;
    flags: string[];
  }): Promise<string> {
    return this.db.tx(async (client) => {
      const order = await client.query<{ id: string }>(
        `insert into public.orders
           (user_id, restaurant_id, status, fulfillment_type,
            subtotal, tax, delivery_fee, total, estimated_delivery,
            distance_km, flags, payment_method, payment_status,
            delivery_location, contact_phone, address_line, address_floor,
            address_apartment, address_landmark)
         select $1, $2, 'placed', 'vendor_delivery', $3, $4, $5, $6, $7,
                $8, $9, 'cash', 'unpaid',
                u.delivery_location, u.phone, u.address_line, u.address_floor,
                u.address_apartment, u.address_landmark
         from public.users u
         where u.id = $1
         returning id`,
        [
          args.userId,
          args.restaurantId,
          args.money.subtotal,
          args.money.tax,
          args.money.delivery_fee,
          args.money.total,
          args.estimatedDelivery.toISOString(),
          args.distanceKm,
          args.flags,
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
