-- 006: first order without friction.
-- Part 1 (drop) was applied to production on 2026-12-11. Part 2
-- (set_delivery_details) is NOT applied yet; the app works either way.
--
-- 1. Drop the 8-argument rank_menu_items (pre-pilot, revoked in 005, kept in
--    supabase/archive/). With defaults on every extra argument it made every
--    rank_menu_items(user, limit) call fail with "function is not unique",
--    so every chat search returned 500 once the customer had a pin.
drop function if exists public.rank_menu_items(
  uuid, integer, text, numeric, text[], text[], numeric, uuid[]
);

-- 2. set_delivery_details: the pin alone is enough to start searching.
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
  -- Phone and address may come later: a first search only needs the pin.
  -- The server still asks for both before it places an order.
  if coalesce(trim(p_phone), '') <> ''
     and trim(p_phone) !~ '^\+?[0-9 ]{8,16}$' then
    raise exception 'invalid phone';
  end if;

  update public.users set
    delivery_location = ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
    delivery_gps = case
      when p_gps_lat is null or p_gps_lng is null then null
      else ST_SetSRID(ST_MakePoint(p_gps_lng, p_gps_lat), 4326)::geography
    end,
    delivery_gps_accuracy_m = p_gps_accuracy_m,
    delivery_gps_mocked = coalesce(p_gps_mocked, false),
    -- A blank phone or address keeps what was saved before.
    phone = coalesce(nullif(trim(p_phone), ''), phone),
    address_line = coalesce(left(nullif(trim(p_address_line), ''), 200), address_line),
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
