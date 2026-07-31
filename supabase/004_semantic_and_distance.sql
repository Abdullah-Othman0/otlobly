-- Semantic search (pgvector) + real distance (PostGIS), and a taste term that
-- can now go negative because outcomes feed back into taste_tags.
-- Safe to re-run. Already folded into schema.sql for fresh projects.

create extension if not exists vector;

-- 1536 = text-embedding-3-small. Changing models means changing this type and
-- re-running `npm run embed`; EMBEDDING_DIMS must match or the server refuses
-- to search rather than writing vectors Postgres will reject.
alter table public.menu_items
  add column if not exists embedding vector(1536);

-- hnsw, not ivfflat: no lists to tune and it works on a table that is still
-- filling up. Cosine, because the embeddings come back normalised.
create index if not exists menu_items_embedding_idx
  on public.menu_items using hnsw (embedding vector_cosine_ops);

-- Where the customer is. Nullable — distance stays neutral until a client
-- sends coordinates, so nothing breaks before one does.
alter table public.users
  add column if not exists location geography(Point, 4326);
create index if not exists users_location_idx on public.users using gist (location);

update public.ranking_config
set weights = weights || '{"semantic":30}'::jsonb,
    updated_at = now()
where id = 1 and not weights ? 'semantic';

-- The new signature has a default, which would overload rather than replace —
-- and then every 2-arg call is ambiguous. Drop the old one first.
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
  -- Otherwise every dish would be penalised equally and the weight would just
  -- shrink the spread of the other four.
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
      -- taste: tag overlap + vector keys. Weights are signed now — an ordered
      -- dish pushes its tags up, a skipped one pushes them down.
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
