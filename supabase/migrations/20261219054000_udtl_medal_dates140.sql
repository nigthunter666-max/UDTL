-- The receipt timestamp is the first server confirmation of a currently held medal.
-- No actor parameter, profile identifiers, other people's timelines or table access.
begin;
create or replace function public.udtl_medal_dates140()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('medal',m.medal,'earned',m.earned)
                          order by m.earned desc,m.medal),'[]'::jsonb)
 from udtl_xp.medals110 m
 where m.account=(select auth.uid())
$$;
revoke all on function public.udtl_medal_dates140() from public,anon;
grant execute on function public.udtl_medal_dates140() to authenticated;
commit;
