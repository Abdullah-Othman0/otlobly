-- 005: lock down functions that anyone could call through /rest/v1/rpc.
-- Applied to production on 2026-12-11.
--
-- Who calls what (checked in mobile/, server/, supabase/functions/):
--   mobile app, signed in: upsert_taste_tag, write_memory,
--                          my_delivery_details, set_delivery_details
--   recommend function (user's JWT): upsert_taste_tag, write_memory,
--                                    rank_menu_items(uuid, int)
--   api function / server: direct DB connection, not affected by these grants
-- Nothing calls any of these without signing in, so anon loses all of them.

-- 1. A second rank_menu_items (8 arguments, not in this repo) ranked for any
--    user id without checking who asked. Locked down here, not dropped.
--    It also makes every rank_menu_items(user, limit) call fail with
--    "function is not unique"; see supabase/archive/ for its definition.
revoke execute on function public.rank_menu_items(
  uuid, integer, text, numeric, text[], text[], numeric, uuid[]
) from public, anon, authenticated;

-- 2. Trigger / event-trigger functions: never called over the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- 3. Used by the app only when signed in.
revoke execute on function public.upsert_taste_tag(text, numeric, text) from public, anon;
revoke execute on function public.write_memory(text, text, text, timestamptz) from public, anon;
grant execute on function public.upsert_taste_tag(text, numeric, text) to authenticated, service_role;
grant execute on function public.write_memory(text, text, text, timestamptz) to authenticated, service_role;

-- 4. Not called by the app at all.
revoke execute on function public.set_recommendation_outcome(uuid, text) from public, anon, authenticated;
grant execute on function public.set_recommendation_outcome(uuid, text) to service_role;

-- 5. Fixed search_path on the two flagged helpers.
alter function public.normalize_avoid(text) set search_path = public;
alter function public.is_open_now(time, time) set search_path = public;
