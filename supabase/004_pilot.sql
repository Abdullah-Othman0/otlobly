-- Pilot: GPS delivery zones, restaurant ops fields, cash orders, server-only
-- order writes. Run after schema.sql and 003_conversation_state.sql.
-- Safe to re-run.

-- ─── restaurants: what the pilot needs to route and alert ────
alter table public.restaurants
  add column if not exists name_ar text,
  add column if not exists cuisine text,
  add column if not exists area text,
  add column if not exists phone text,
  add column if not exists telegram_chat_id text,
  add column if not exists is_active boolean not null default true,
  add column if not exists opens_at time not null default '10:00',
  add column if not exists closes_at time not null default '02:00',
  add column if not exists delivery_radius_km numeric(5,2) not null default 5,
  add column if not exists delivery_fee numeric(10,2) not null default 25,
  add column if not exists min_order numeric(10,2) not null default 0,
  add column if not exists prep_minutes int not null default 20,
  add column if not exists is_demo boolean not null default false;

-- The original seed kitchens are test data too.
update public.restaurants set is_demo = true
where id in ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');

-- Customers type Arabic ("عايز كشري"); English-only names never match.
alter table public.menu_items add column if not exists name_ar text;

-- ─── users: one delivery point per customer ─────────────────
-- delivery_location = the pin they confirmed; delivery_gps = where the phone
-- actually was when they confirmed it. The gap between the two is the
-- wrong-address signal.
alter table public.users
  add column if not exists delivery_location geography(Point, 4326),
  add column if not exists delivery_gps geography(Point, 4326),
  add column if not exists delivery_gps_accuracy_m numeric,
  add column if not exists delivery_gps_mocked boolean not null default false,
  add column if not exists address_line text,
  add column if not exists address_floor text,
  add column if not exists address_apartment text,
  add column if not exists address_landmark text,
  add column if not exists delivery_updated_at timestamptz;

-- ─── orders: frozen delivery snapshot + payment slot ────────
alter table public.orders
  add column if not exists delivery_location geography(Point, 4326),
  add column if not exists distance_km numeric(6,2),
  add column if not exists contact_phone text,
  add column if not exists address_line text,
  add column if not exists address_floor text,
  add column if not exists address_apartment text,
  add column if not exists address_landmark text,
  add column if not exists flags text[] not null default '{}',
  -- ponytail: cash only until an online provider is chosen; widen the check then
  add column if not exists payment_method text not null default 'cash',
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists status_updated_at timestamptz not null default now();

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('cash'));
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'refunded'));
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('placed', 'confirmed', 'ready', 'picked_up', 'out_for_delivery', 'completed', 'cancelled'));

-- ─── RLS: only the server writes orders ─────────────────────
-- The app could insert an order at any price or mark its own order delivered.
drop policy if exists "orders insert own" on public.orders;
drop policy if exists "orders update own" on public.orders;
drop policy if exists "order items insert own" on public.order_items;

-- ─── column-level writes: the server owns agent state and delivery data ──
-- RLS says WHICH rows a user may write; these grants say WHICH columns.
-- chat_sessions.state holds the cart: a client that could write it could
-- order at any price. users.delivery_* feeds the fraud flags: writes go
-- through set_delivery_details() (checked) only.
revoke insert, update on public.chat_sessions from anon, authenticated;
grant insert (id, user_id, title, created_at) on public.chat_sessions to authenticated;

revoke insert, update on public.users from anon, authenticated;
grant insert (id, email, name, city) on public.users to authenticated;
grant update (id, email, name, city) on public.users to authenticated;
drop policy if exists "users update own" on public.users;
create policy "users update own" on public.users for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- ─── hours ──────────────────────────────────────────────────
-- Cairo kitchens often close after midnight: 12:00–02:00 wraps.
create or replace function public.is_open_now(p_opens time, p_closes time)
returns boolean
language sql
stable
as $$
  select case
    when p_opens = p_closes then true
    when p_opens < p_closes then
      (now() at time zone 'Africa/Cairo')::time >= p_opens
      and (now() at time zone 'Africa/Cairo')::time < p_closes
    else
      (now() at time zone 'Africa/Cairo')::time >= p_opens
      or (now() at time zone 'Africa/Cairo')::time < p_closes
  end;
$$;

-- ─── app writes its delivery details through one checked call ─
create or replace function public.set_delivery_details(
  p_lat double precision,
  p_lng double precision,
  p_gps_lat double precision,
  p_gps_lng double precision,
  p_gps_accuracy_m numeric,
  p_gps_mocked boolean,
  p_phone text,
  p_address_line text,
  p_floor text,
  p_apartment text,
  p_landmark text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  -- Greater Cairo with margin; anything else is a bad fix or a fake one.
  if p_lat is null or p_lng is null
     or p_lat not between 29.5 and 30.6 or p_lng not between 30.7 and 31.9 then
    raise exception 'location outside service area';
  end if;
  if coalesce(trim(p_phone), '') !~ '^\+?[0-9 ]{8,16}$' then
    raise exception 'invalid phone';
  end if;
  if coalesce(trim(p_address_line), '') = '' then
    raise exception 'address required';
  end if;

  update public.users set
    delivery_location = ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
    delivery_gps = case
      when p_gps_lat is null or p_gps_lng is null then null
      else ST_SetSRID(ST_MakePoint(p_gps_lng, p_gps_lat), 4326)::geography
    end,
    delivery_gps_accuracy_m = p_gps_accuracy_m,
    delivery_gps_mocked = coalesce(p_gps_mocked, false),
    phone = trim(p_phone),
    address_line = left(trim(p_address_line), 200),
    address_floor = left(nullif(trim(p_floor), ''), 20),
    address_apartment = left(nullif(trim(p_apartment), ''), 20),
    address_landmark = left(nullif(trim(p_landmark), ''), 200),
    delivery_updated_at = now()
  where id = auth.uid();
end;
$$;

grant execute on function public.set_delivery_details(
  double precision, double precision, double precision, double precision,
  numeric, boolean, text, text, text, text, text
) to authenticated;

-- PostgREST returns geography as hex WKB; the app wants plain lat/lng.
create or replace function public.my_delivery_details()
returns table (
  lat double precision,
  lng double precision,
  phone text,
  address_line text,
  address_floor text,
  address_apartment text,
  address_landmark text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    ST_Y(u.delivery_location::geometry),
    ST_X(u.delivery_location::geometry),
    u.phone, u.address_line, u.address_floor, u.address_apartment, u.address_landmark
  from public.users u
  where u.id = auth.uid();
$$;

grant execute on function public.my_delivery_details() to authenticated;

-- ─── rank: now knows where the customer is ──────────────────
-- Return shape changed (restaurant + distance columns), so drop first.
drop function if exists public.rank_menu_items(uuid, int);

create function public.rank_menu_items(
  p_user_id uuid,
  p_limit int default 5
)
returns table (
  menu_item_id uuid,
  restaurant_id uuid,
  restaurant_name text,
  name text,
  name_ar text,
  description text,
  image_url text,
  price numeric,
  category text,
  tags text[],
  distance_km numeric,
  delivery_fee numeric,
  final_score numeric,
  reasons jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  w jsonb;
  w_taste numeric;
  w_context numeric;
  w_distance numeric;
  w_price numeric;
  w_fresh numeric;
  budget_max numeric;
  loc geography;
begin
  -- Distances from someone else's pin would locate their home. The server's
  -- pooled role has no JWT (auth.uid() null) and may rank for anyone.
  if auth.uid() is not null and p_user_id is distinct from auth.uid() then
    raise exception 'forbidden';
  end if;

  select weights into w from public.ranking_config where id = 1;
  w_taste := coalesce((w->>'taste')::numeric, 45);
  w_context := coalesce((w->>'context')::numeric, 20);
  w_distance := coalesce((w->>'distance')::numeric, 15);
  w_price := coalesce((w->>'price_match')::numeric, 10);
  w_fresh := coalesce((w->>'freshness')::numeric, 10);

  select u.delivery_location into loc from public.users u where u.id = p_user_id;

  select nullif(regexp_replace(cm.value, '[^0-9.]', '', 'g'), '')::numeric
    into budget_max
  from public.conversation_memory cm
  where cm.user_id = p_user_id
    and cm.type = 'budget'
    and (cm.expires_at is null or cm.expires_at > now())
  order by cm.created_at desc
  limit 1;

  return query
  with
  tags as (
    select t.tag, t.weight
    from public.taste_tags t
    where t.user_id = p_user_id
  ),
  avoids as (
    select lower(cm.value) as val
    from public.conversation_memory cm
    where cm.user_id = p_user_id
      and cm.type = 'avoid'
      and (cm.expires_at is null or cm.expires_at > now())
  ),
  reachable as (
    -- No pin yet → nothing is filtered by distance; the server asks for a pin
    -- before it searches, so this branch is only hit by tools and tests.
    select
      r.id,
      r.name,
      r.delivery_fee,
      r.delivery_radius_km,
      case when loc is null then null
           else (ST_Distance(r.location, loc) / 1000.0)::numeric end as dist
    from public.restaurants r
    where r.is_active
      and public.is_open_now(r.opens_at, r.closes_at)
      and (loc is null or ST_DWithin(r.location, loc, r.delivery_radius_km * 1000))
  ),
  scored as (
    select
      mi.id as mid,
      mi.restaurant_id as rid,
      rr.name as rname,
      mi.name as mname,
      mi.name_ar as mname_ar,
      mi.description as mdesc,
      mi.image_url as mimg,
      mi.price as mprice,
      mi.category as mcat,
      mi.tags as mtags,
      rr.dist as rdist,
      rr.delivery_fee as rfee,
      (
        coalesce((
          select sum(tg.weight)
          from tags tg
          where tg.tag = any (mi.tags)
             or mi.taste_vector_base ? tg.tag
        ), 0)
      ) as taste_raw,
      (
        case
          when exists (
            select 1 from avoids a
            where mi.name ilike '%' || a.val || '%'
               or coalesce(mi.name_ar, '') ilike '%' || a.val || '%'
               or a.val = any (mi.tags)
          ) then 0
          else 1
        end
      )::numeric as context_raw,
      -- distance: 1 at the kitchen door, 0 at the edge of its delivery radius
      (
        case
          when rr.dist is null then 1
          else greatest(0, 1 - rr.dist / nullif(rr.delivery_radius_km, 0))
        end
      )::numeric as distance_raw,
      (
        case
          when budget_max is null then 1
          when mi.price <= budget_max then 1
          when mi.price <= budget_max * 1.25 then 0.5
          else 0.1
        end
      )::numeric as price_raw,
      (
        1.0 / (1.0 + extract(epoch from (now() - mi.created_at)) / 86400.0 / 30.0)
      )::numeric as fresh_raw
    from public.menu_items mi
    join reachable rr on rr.id = mi.restaurant_id
    where mi.available = true
  )
  select
    s.mid,
    s.rid,
    s.rname,
    s.mname,
    s.mname_ar,
    s.mdesc,
    s.mimg,
    s.mprice,
    s.mcat,
    s.mtags,
    round(s.rdist, 2),
    s.rfee,
    round(
      (
        (least(s.taste_raw, 5) / 5.0) * w_taste
        + s.context_raw * w_context
        + s.distance_raw * w_distance
        + s.price_raw * w_price
        + s.fresh_raw * w_fresh
      )::numeric,
      4
    ) as final_score,
    jsonb_build_object(
      'taste', s.taste_raw,
      'context', s.context_raw,
      'distance', s.distance_raw,
      'price_match', s.price_raw,
      'freshness', s.fresh_raw
    ) as reasons
  from scored s
  where s.context_raw > 0
  order by final_score desc
  limit greatest(p_limit, 1);
end;
$$;

-- Functions are executable by PUBLIC (= anon on Supabase) unless revoked.
revoke execute on function public.rank_menu_items(uuid, int) from public, anon;
grant execute on function public.rank_menu_items(uuid, int) to authenticated, service_role;

revoke execute on function public.set_delivery_details(
  double precision, double precision, double precision, double precision,
  numeric, boolean, text, text, text, text, text
) from public, anon;
revoke execute on function public.my_delivery_details() from public, anon;
