-- Still in production as of 2026-12-11 (locked down by 005_lock_down_functions.sql).
-- It was never in this repo; it overlapped rank_menu_items(uuid, int) and made
-- calls with (user, limit) ambiguous. Copied here so it is on record if it is dropped:
-- rename it before restoring, and add an auth.uid() check like the 2-arg one.
CREATE OR REPLACE FUNCTION public.rank_menu_items(p_user_id uuid, p_limit integer DEFAULT 5, p_embedding text DEFAULT NULL::text, p_max_price numeric DEFAULT NULL::numeric, p_exclude text[] DEFAULT NULL::text[], p_diet text[] DEFAULT NULL::text[], p_max_distance_km numeric DEFAULT NULL::numeric, p_exclude_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(menu_item_id uuid, restaurant_id uuid, name text, description text, image_url text, price numeric, category text, tags text[], final_score numeric, reasons jsonb)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  ex_lower text[];
  ex_expanded text[];
  diet_lower text[];
  avoid_expanded text[];
begin
  select weights into w from public.ranking_config where id = 1;
  w_taste := coalesce((w->>'taste')::numeric, 45);
  w_context := coalesce((w->>'context')::numeric, 20);
  w_distance := coalesce((w->>'distance')::numeric, 15);
  w_price := coalesce((w->>'price_match')::numeric, 10);
  w_fresh := coalesce((w->>'freshness')::numeric, 10);
  w_semantic := coalesce((w->>'semantic')::numeric, 30);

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

  select coalesce(array_agg(lower(x)), '{}') into ex_lower
  from unnest(coalesce(p_exclude, '{}')) x;
  select coalesce(array_agg(distinct e), '{}') into ex_expanded
  from (select unnest(public.normalize_avoid(x)) as e from unnest(coalesce(p_exclude, '{}')) x) s;
  select coalesce(array_agg(lower(x)), '{}') into diet_lower
  from unnest(coalesce(p_diet, '{}')) x;

  -- Conversation memory avoids go through the same normalizer.
  select coalesce(array_agg(distinct e), '{}') into avoid_expanded
  from (
    select unnest(public.normalize_avoid(cm.value)) as e
    from public.conversation_memory cm
    where cm.user_id = p_user_id and cm.type = 'avoid'
      and (cm.expires_at is null or cm.expires_at > now())
  ) s;

  return query
  with
  tags as (
    select t.tag, t.weight
    from public.taste_tags t
    where t.user_id = p_user_id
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
            select 1 from unnest(avoid_expanded) a
            where mi.name ilike '%' || a || '%'
               or mi.description ilike '%' || a || '%'
               or exists (select 1 from unnest(mi.tags) t where lower(t) ilike '%' || a || '%')
          ) then 0
          else 1
        end
      )::numeric as context_raw,
      (
        case
          when user_loc is null or r.location is null then 1
          else 1.0 / (1.0 + st_distance(user_loc, r.location) / 1000.0 / 5.0)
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
      )::numeric as fresh_raw,
      (
        case
          when q is null or mi.embedding is null then 0
          else greatest(1 - (mi.embedding <=> q), 0)
        end
      )::numeric as semantic_raw
    from public.menu_items mi
    left join public.restaurants r on r.id = mi.restaurant_id
    where mi.available = true
      and (p_max_price is null or mi.price <= p_max_price)
      and (p_exclude_ids is null or not (mi.id = any (p_exclude_ids)))
      -- p_exclude: substring match against text fields AND array entries.
      and not exists (
        select 1 from unnest(ex_expanded) e
        where lower(mi.name) ilike '%' || e || '%'
           or lower(mi.description) ilike '%' || e || '%'
           or exists (select 1 from unnest(mi.tags) t where lower(t) like '%' || e || '%')
           or exists (select 1 from unnest(mi.allergens) t where lower(t) like '%' || e || '%')
           or exists (select 1 from unnest(mi.ingredients_tags) t where lower(t) like '%' || e || '%')
      )
      and (
        coalesce(cardinality(diet_lower), 0) = 0
        or (select array_agg(lower(t)) from unnest(mi.diet_tags) t) @> diet_lower
      )
      and (
        p_max_distance_km is null
        or user_loc is null
        or r.location is null
        or st_distance(user_loc, r.location) <= p_max_distance_km * 1000.0
      )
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
  -- Avoids now hard-filter too (previously only zeroed the context weight).
  where s.context_raw > 0
  order by final_score desc
  limit greatest(p_limit, 1);
end;
$function$;
