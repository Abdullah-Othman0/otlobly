import { Injectable } from '@nestjs/common';
import { DbService } from '../../../db/db.service';
import { Quote } from '../agent/state';

export type Coverage = 'missing' | 'out_of_zone' | 'all_closed' | 'ok';

export interface DeliveryProfile {
  has_location: boolean;
  phone: string | null;
  address_line: string | null;
  /** Metres between the confirmed pin and where the phone actually was. */
  gps_gap_m: number | null;
  mocked: boolean;
  prior_orders: number;
}

// ponytail: rider speed is a flat 4 min/km + 10 min handoff; replace with
// real rider timings once the pilot has delivered orders to measure
const etaMinutes = (prep: number, km: number): number =>
  Math.round(prep + km * 4 + 10);

@Injectable()
export class DeliveryRepo {
  constructor(private readonly db: DbService) {}

  /** Can anyone deliver to this customer right now? Checked before a search
   *  so "no results" never hides "we don't deliver to you". */
  async coverage(userId: string): Promise<Coverage> {
    const res = await this.db.query<{
      has_location: boolean;
      covered: boolean;
      open: boolean;
    }>(
      `select
         u.delivery_location is not null as has_location,
         exists (
           select 1 from public.restaurants r
           where r.is_active
             and ST_DWithin(r.location, u.delivery_location, r.delivery_radius_km * 1000)
         ) as covered,
         exists (
           select 1 from public.restaurants r
           where r.is_active
             and public.is_open_now(r.opens_at, r.closes_at)
             and ST_DWithin(r.location, u.delivery_location, r.delivery_radius_km * 1000)
         ) as open
       from public.users u
       where u.id = $1`,
      [userId],
    );
    const row = res.rows[0];
    if (!row?.has_location) return 'missing';
    if (!row.covered) return 'out_of_zone';
    if (!row.open) return 'all_closed';
    return 'ok';
  }

  /** 'HH:MM' (Cairo time) when the first kitchen that delivers to them opens
   *  next, or null when none does. */
  async nextOpening(userId: string): Promise<string | null> {
    const res = await this.db.query<{ opens_at: string }>(
      `select to_char(r.opens_at, 'HH24:MI') as opens_at
       from public.restaurants r, public.users u
       where u.id = $1
         and r.is_active
         and ST_DWithin(r.location, u.delivery_location, r.delivery_radius_km * 1000)
       order by (
         (extract(epoch from r.opens_at)
           - extract(epoch from (now() at time zone 'Africa/Cairo')::time)
           + 86400)::int % 86400
       )
       limit 1`,
      [userId],
    );
    return res.rows[0]?.opens_at ?? null;
  }

  async quote(
    userId: string,
    restaurantId: string,
    lang: 'ar' | 'en' = 'en',
  ): Promise<Quote | null> {
    const res = await this.db.query<{
      restaurant_name: string;
      in_range: boolean | null;
      open: boolean;
      distance_km: string | null;
      delivery_fee: string;
      min_order: string;
      prep_minutes: number;
    }>(
      `select
         case when $3 = 'ar' then coalesce(nullif(r.name_ar, ''), r.name)
              else r.name end as restaurant_name,
         r.is_active
           and ST_DWithin(r.location, u.delivery_location, r.delivery_radius_km * 1000) as in_range,
         r.is_active and public.is_open_now(r.opens_at, r.closes_at) as open,
         round((ST_Distance(r.location, u.delivery_location) / 1000.0)::numeric, 2) as distance_km,
         r.delivery_fee,
         r.min_order,
         r.prep_minutes
       from public.restaurants r, public.users u
       where r.id = $2 and u.id = $1`,
      [userId, restaurantId, lang],
    );
    const row = res.rows[0];
    if (!row || row.distance_km === null) return null;
    const km = Number(row.distance_km);
    return {
      restaurant_name: row.restaurant_name,
      in_range: row.in_range === true,
      open: row.open,
      distance_km: km,
      delivery_fee: Number(row.delivery_fee),
      min_order: Number(row.min_order),
      eta_minutes: etaMinutes(row.prep_minutes, km),
    };
  }

  async profile(userId: string): Promise<DeliveryProfile> {
    const res = await this.db.query<{
      has_location: boolean;
      phone: string | null;
      address_line: string | null;
      gps_gap_m: string | null;
      mocked: boolean;
      prior_orders: number;
    }>(
      `select
         u.delivery_location is not null as has_location,
         u.phone,
         u.address_line,
         case when u.delivery_gps is null or u.delivery_location is null then null
              else ST_Distance(u.delivery_location, u.delivery_gps) end as gps_gap_m,
         u.delivery_gps_mocked as mocked,
         (select count(*) from public.orders o where o.user_id = u.id)::int as prior_orders
       from public.users u
       where u.id = $1`,
      [userId],
    );
    const row = res.rows[0];
    return {
      has_location: row?.has_location ?? false,
      phone: row?.phone ?? null,
      address_line: row?.address_line ?? null,
      gps_gap_m: row && row.gps_gap_m !== null ? Number(row.gps_gap_m) : null,
      mocked: row?.mocked ?? false,
      prior_orders: row?.prior_orders ?? 0,
    };
  }
}
