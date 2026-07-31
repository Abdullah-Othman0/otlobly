-- Zawq real schema (architecture v2). Run in Supabase SQL editor.
-- Auth: disable "Confirm email" for instant sign-up login.
-- Optional: set Edge Function secrets OPENAI_API_KEY + OPENAI_BASE_URL for LLM extract/explain.

create extension if not exists postgis;
create extension if not exists pgcrypto;
create extension if not exists vector;

-- ─── 1. users ───────────────────────────────────────────────
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text,
  name text,
  email text,
  city text default 'Cairo',
  -- nullable: distance ranking stays neutral until a client sends coordinates
  location geography(Point, 4326),
  created_at timestamptz not null default now()
);
alter table public.users add column if not exists location geography(Point, 4326);
create index if not exists users_location_idx on public.users using gist (location);

alter table public.users enable row level security;
create policy "users read own" on public.users for select to authenticated using (auth.uid() = id);
create policy "users update own" on public.users for update to authenticated using (auth.uid() = id);
create policy "users insert own" on public.users for insert to authenticated with check (auth.uid() = id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── 2. conversation_memory ─────────────────────────────────
create table if not exists public.conversation_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null,
  value text not null,
  source text not null default 'chat' check (source in ('onboarding', 'chat')),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists conversation_memory_user_idx on public.conversation_memory (user_id, created_at desc);

alter table public.conversation_memory enable row level security;
create policy "mem read own" on public.conversation_memory for select to authenticated using (auth.uid() = user_id);
create policy "mem insert own" on public.conversation_memory for insert to authenticated with check (auth.uid() = user_id);
create policy "mem delete own" on public.conversation_memory for delete to authenticated using (auth.uid() = user_id);

-- ─── 3. taste_tags ──────────────────────────────────────────
create table if not exists public.taste_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  tag text not null,
  parent_tag text,
  weight numeric not null default 1,
  updated_at timestamptz not null default now(),
  unique (user_id, tag)
);
create index if not exists taste_tags_user_idx on public.taste_tags (user_id);

alter table public.taste_tags enable row level security;
create policy "tags read own" on public.taste_tags for select to authenticated using (auth.uid() = user_id);
create policy "tags upsert own" on public.taste_tags for insert to authenticated with check (auth.uid() = user_id);
create policy "tags update own" on public.taste_tags for update to authenticated using (auth.uid() = user_id);

-- ─── 4. restaurants (PostGIS from day one) ───────────────────
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  name text not null,
  location geography(Point, 4326),
  price_level int not null default 2 check (price_level between 1 and 4),
  delivery_mode text not null default 'self_delivery'
    check (delivery_mode in ('pickup_only', 'self_delivery')),
  created_at timestamptz not null default now()
);
create index if not exists restaurants_location_idx on public.restaurants using gist (location);

alter table public.restaurants enable row level security;
create policy "restaurants readable" on public.restaurants for select to authenticated using (true);

-- ─── 5. menu_items ──────────────────────────────────────────
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  name text not null,
  description text not null default '',
  image_url text not null default '',
  price numeric(10,2) not null,
  category text not null default 'Mains',
  tags text[] not null default '{}',
  available boolean not null default true,
  taste_vector_base jsonb not null default '{}'::jsonb,
  -- 1536 = text-embedding-3-small; must match EMBEDDING_DIMS. Fill with
  -- `npm run embed` in server/.
  embedding vector(1536),
  created_at timestamptz not null default now()
);
alter table public.menu_items add column if not exists embedding vector(1536);
create index if not exists menu_items_restaurant_idx on public.menu_items (restaurant_id);
create index if not exists menu_items_tags_idx on public.menu_items using gin (tags);
-- hnsw, not ivfflat: no lists to tune, works on a table that is still filling up
create index if not exists menu_items_embedding_idx
  on public.menu_items using hnsw (embedding vector_cosine_ops);

alter table public.menu_items enable row level security;
create policy "menu readable" on public.menu_items for select to authenticated using (true);

-- ─── 6. recommendation_log ──────────────────────────────────
create table if not exists public.recommendation_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  shown_at timestamptz not null default now(),
  final_score numeric,
  outcome text check (outcome is null or outcome in ('opened', 'ordered', 'ignored', 'rejected'))
);
create index if not exists recommendation_log_user_idx on public.recommendation_log (user_id, shown_at desc);

alter table public.recommendation_log enable row level security;
create policy "rec log read own" on public.recommendation_log for select to authenticated using (auth.uid() = user_id);
create policy "rec log insert own" on public.recommendation_log for insert to authenticated with check (auth.uid() = user_id);
create policy "rec log update own" on public.recommendation_log for update to authenticated using (auth.uid() = user_id);

-- ─── 7. orders / order_items ────────────────────────────────
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  restaurant_id uuid references public.restaurants(id),
  status text not null default 'placed'
    check (status in ('placed', 'confirmed', 'ready', 'picked_up', 'completed', 'cancelled')),
  fulfillment_type text not null default 'vendor_delivery'
    check (fulfillment_type in ('pickup', 'vendor_delivery')),
  subtotal numeric(10,2) not null default 0,
  tax numeric(10,2) not null default 0,
  delivery_fee numeric(10,2) not null default 0,
  total numeric(10,2) not null default 0,
  estimated_delivery timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists orders_user_created on public.orders (user_id, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name text not null,
  qty int not null default 1,
  price_at_order numeric(10,2) not null
);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "orders read own" on public.orders for select to authenticated using (auth.uid() = user_id);
create policy "orders insert own" on public.orders for insert to authenticated with check (auth.uid() = user_id);
create policy "orders update own" on public.orders for update to authenticated using (auth.uid() = user_id);

create policy "order items read own" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "order items insert own" on public.order_items for insert to authenticated
  with check (exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

-- ─── ranking_config ─────────────────────────────────────────
create table if not exists public.ranking_config (
  id int primary key default 1 check (id = 1),
  weights jsonb not null default '{"taste":45,"context":20,"distance":15,"price_match":10,"freshness":10,"semantic":30}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.ranking_config (id) values (1) on conflict (id) do nothing;

alter table public.ranking_config enable row level security;
create policy "ranking config readable" on public.ranking_config for select to authenticated using (true);

-- ─── chat UI tables ─────────────────────────────────────────
create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  -- agent conversation state, written only by the NestJS server
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.chat_sessions
  add column if not exists state jsonb not null default '{}'::jsonb;
create index if not exists chat_sessions_user_created on public.chat_sessions (user_id, created_at desc);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references public.chat_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  type text not null default 'text'
    check (type in ('text', 'food_card', 'order_details', 'order_confirmation')),
  payload jsonb,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_user_created on public.chat_messages (user_id, created_at);
create index if not exists chat_messages_session on public.chat_messages (session_id, created_at);

alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;

create policy "sessions read own" on public.chat_sessions for select to authenticated using (auth.uid() = user_id);
create policy "sessions insert own" on public.chat_sessions for insert to authenticated with check (auth.uid() = user_id);

create policy "messages read own" on public.chat_messages for select to authenticated using (auth.uid() = user_id);
create policy "messages insert own" on public.chat_messages for insert to authenticated with check (auth.uid() = user_id);

-- ─── rank (Postgres function, no cron) ──────────────────────
-- Signature changed in 004: a default param overloads rather than replaces,
-- which makes every 2-arg call ambiguous.
drop function if exists public.rank_menu_items(uuid, int);

create or replace function public.rank_menu_items(
  p_user_id uuid,
  p_limit int default 5,
  p_embedding text default null
)
returns table (
  menu_item_id uuid,
  restaurant_id uuid,
  name text,
  description text,
  image_url text,
  price numeric,
  category text,
  tags text[],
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
  w_semantic numeric;
  budget_max numeric;
  user_loc geography;
  q vector(1536);
begin
  select weights into w from public.ranking_config where id = 1;
  w_taste := coalesce((w->>'taste')::numeric, 45);
  w_context := coalesce((w->>'context')::numeric, 20);
  w_distance := coalesce((w->>'distance')::numeric, 15);
  w_price := coalesce((w->>'price_match')::numeric, 10);
  w_fresh := coalesce((w->>'freshness')::numeric, 10);
  w_semantic := coalesce((w->>'semantic')::numeric, 30);

  -- No query vector → the term is switched off, not scored as zero-similarity.
  -- Otherwise every dish is penalised equally and the weight just shrinks the
  -- spread of the other four.
  if p_embedding is null or p_embedding = '' then
    w_semantic := 0;
  else
    q := p_embedding::vector(1536);
  end if;

  select u.location into user_loc from public.users u where u.id = p_user_id;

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
  scored as (
    select
      mi.id as mid,
      mi.restaurant_id as rid,
      mi.name as mname,
      mi.description as mdesc,
      mi.image_url as mimg,
      mi.price as mprice,
      mi.category as mcat,
      mi.tags as mtags,
      -- taste: tag overlap + vector keys. Weights are signed — an ordered dish
      -- pushes its tags up, a skipped one pushes them down.
      (
        coalesce((
          select sum(tg.weight)
          from tags tg
          where tg.tag = any (mi.tags)
             or mi.taste_vector_base ? tg.tag
        ), 0)
      ) as taste_raw,
      -- context: penalize avoided words in name/tags
      (
        case
          when exists (
            select 1 from avoids a
            where mi.name ilike '%' || a.val || '%'
               or a.val = any (mi.tags)
          ) then 0
          else 1
        end
      )::numeric as context_raw,
      -- distance: halves every 5km. Neutral 1 while either end is unknown, so
      -- a customer who never shared a location is not ranked as if far away.
      (
        case
          when user_loc is null or r.location is null then 1
          else 1.0 / (1.0 + st_distance(user_loc, r.location) / 1000.0 / 5.0)
        end
      )::numeric as distance_raw,
      -- price match
      (
        case
          when budget_max is null then 1
          when mi.price <= budget_max then 1
          when mi.price <= budget_max * 1.25 then 0.5
          else 0.1
        end
      )::numeric as price_raw,
      -- freshness: newer dishes slightly preferred; new restaurants not penalized
      (
        1.0 / (1.0 + extract(epoch from (now() - mi.created_at)) / 86400.0 / 30.0)
      )::numeric as fresh_raw,
      -- semantic: cosine similarity to what they actually asked for. A dish
      -- with no embedding scores 0 rather than dropping out of the results.
      (
        case
          when q is null or mi.embedding is null then 0
          else greatest(1 - (mi.embedding <=> q), 0)
        end
      )::numeric as semantic_raw
    from public.menu_items mi
    left join public.restaurants r on r.id = mi.restaurant_id
    where mi.available = true
  )
  select
    s.mid,
    s.rid,
    s.mname,
    s.mdesc,
    s.mimg,
    s.mprice,
    s.mcat,
    s.mtags,
    round(
      (
        (greatest(least(s.taste_raw, 5), -5) / 5.0) * w_taste
        + s.context_raw * w_context
        + s.distance_raw * w_distance
        + s.price_raw * w_price
        + s.fresh_raw * w_fresh
        + s.semantic_raw * w_semantic
      )::numeric,
      4
    ) as final_score,
    jsonb_build_object(
      'taste', s.taste_raw,
      'context', s.context_raw,
      'distance', s.distance_raw,
      'price_match', s.price_raw,
      'freshness', s.fresh_raw,
      'semantic', s.semantic_raw
    ) as reasons
  from scored s
  where s.context_raw > 0
  order by final_score desc
  limit greatest(p_limit, 1);
end;
$$;

grant execute on function public.rank_menu_items(uuid, int, text) to authenticated, service_role;

-- ─── helpers ────────────────────────────────────────────────
create or replace function public.upsert_taste_tag(
  p_tag text,
  p_weight numeric default 1,
  p_parent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.taste_tags (user_id, tag, weight, parent_tag, updated_at)
  values (auth.uid(), lower(trim(p_tag)), p_weight, p_parent, now())
  on conflict (user_id, tag) do update
    set weight = public.taste_tags.weight + excluded.weight,
        updated_at = now();
end;
$$;

create or replace function public.write_memory(
  p_type text,
  p_value text,
  p_source text default 'chat',
  p_expires_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.conversation_memory (user_id, type, value, source, expires_at)
  values (auth.uid(), p_type, p_value, p_source, p_expires_at);
end;
$$;

create or replace function public.set_recommendation_outcome(
  p_menu_item_id uuid,
  p_outcome text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.recommendation_log
  set outcome = p_outcome
  where id = (
    select id from public.recommendation_log
    where user_id = auth.uid() and menu_item_id = p_menu_item_id
    order by shown_at desc
    limit 1
  );
end;
$$;

grant execute on function public.upsert_taste_tag(text, numeric, text) to authenticated;
grant execute on function public.write_memory(text, text, text, timestamptz) to authenticated;
grant execute on function public.set_recommendation_outcome(uuid, text) to authenticated;

-- ─── seed: one Cairo neighborhood kitchen ───────────────────
insert into public.restaurants (id, name, location, price_level, delivery_mode)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Zawq Kitchen',
   ST_SetSRID(ST_MakePoint(31.2357, 30.0444), 4326)::geography, 2, 'self_delivery'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Maadi Spice House',
   ST_SetSRID(ST_MakePoint(31.2500, 29.9600), 4326)::geography, 2, 'self_delivery')
on conflict (id) do nothing;

insert into public.menu_items (restaurant_id, name, description, image_url, price, category, tags, taste_vector_base)
select r.id, v.name, v.description, v.image_url, v.price, v.category, v.tags, v.vec
from public.restaurants r
cross join lateral (values
  (
    'Roasted Cauliflower Steak',
    'Charred cauliflower with tahini drizzle, pomegranate seeds, and fresh herbs.',
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400',
    18.00, 'Mains',
    array['vegetarian','vegan','healthy'],
    '{"vegetarian":1,"vegan":1,"healthy":0.9,"light":0.7}'::jsonb
  ),
  (
    'Sichuan Mapo Tofu',
    'Silken tofu in fermented chili bean sauce, Sichuan peppercorns.',
    'https://images.unsplash.com/photo-1525755662778-989d0524087e?w=400',
    19.00, 'Mains',
    array['spicy','sichuan','bold','vegetarian'],
    '{"spicy":1,"bold":0.9,"vegetarian":0.8,"sichuan":1}'::jsonb
  ),
  (
    'Wagyu Burger',
    'A5 wagyu patty, truffle aioli, aged cheddar, caramelized onions.',
    'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400',
    28.00, 'Mains',
    array['beef','premium','burger'],
    '{"burger":1,"beef":1,"premium":0.9,"comfort":0.7}'::jsonb
  ),
  (
    'Wild Mushroom Risotto',
    'Creamy arborio rice with foraged mushrooms, truffle oil.',
    'https://images.unsplash.com/photo-1476124369491-e7addf5db371?w=400',
    24.00, 'Mains',
    array['vegetarian','comfort','premium'],
    '{"vegetarian":0.9,"comfort":1,"premium":0.8,"creamy":0.8}'::jsonb
  ),
  (
    'Korean Fire Chicken',
    'Gochujang-marinated chicken, sweet potato noodles, mozzarella.',
    'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=400',
    26.00, 'Mains',
    array['spicy','korean','sharing','chicken'],
    '{"spicy":1,"korean":1,"chicken":0.9,"sharing":0.7}'::jsonb
  )
) as v(name, description, image_url, price, category, tags, vec)
where r.id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  and not exists (select 1 from public.menu_items mi where mi.restaurant_id = r.id and mi.name = v.name);

insert into public.menu_items (restaurant_id, name, description, image_url, price, category, tags, taste_vector_base)
select r.id, v.name, v.description, v.image_url, v.price, v.category, v.tags, v.vec
from public.restaurants r
cross join lateral (values
  (
    'Koshari Bowl',
    'Rice, lentils, pasta, chickpeas, crispy onions, spicy tomato sauce.',
    'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=400',
    12.00, 'Mains',
    array['egyptian','comfort','vegetarian','budget'],
    '{"egyptian":1,"comfort":1,"vegetarian":0.8,"budget":0.9}'::jsonb
  ),
  (
    'Grilled Kofta Plate',
    'Charcoal kofta, tahini, salad, warm baladi bread.',
    'https://images.unsplash.com/photo-1529042410759-befb1204b468?w=400',
    16.00, 'Mains',
    array['egyptian','beef','grill'],
    '{"egyptian":1,"beef":0.9,"grill":0.8,"comfort":0.7}'::jsonb
  )
) as v(name, description, image_url, price, category, tags, vec)
where r.id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
  and not exists (select 1 from public.menu_items mi where mi.restaurant_id = r.id and mi.name = v.name);
