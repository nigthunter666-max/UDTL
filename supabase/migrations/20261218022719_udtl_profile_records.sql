-- Only the caller's aggregate results. No account argument, opponent or receipt IDs.
begin;
set local lock_timeout='4s';
create or replace function udtl_xp.records98()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date:=(now() at time zone 'Europe/Moscow')::date;
begin
 if actor is null then raise exception 'authentication required'; end if;
 return (
  with days as materialized (select * from udtl_xp.score96(actor,today)),
  matches as (
    select case when d.host=actor then d.home_score-d.away_score else d.away_score-d.home_score end margin
    from udtl_xp.duels97 d join udtl_social.connections c on c.ticket=d.pair and c.accepted
    where actor in (d.host,d.guest) and d.phase='done'
  )
  select jsonb_build_object(
   'bestXP',coalesce((select max(points) from days),0),
   'bestDate',(select on_day from days where points>0 order by points desc,on_day limit 1),
   'bestRun',coalesce((select max(run) from days),0),
   'bestCount',coalesce((select max(drinks) from days),0),
   'photos',(select count(*) from udtl_xp.catalogue_photos where account=actor),
   'weeks',(select count(*) from udtl_xp.week96 where account=actor and result->>'rank'='1'
           and (result->>'xp')::int>0 and (result->>'members')::int>=2),
   'months',(select count(*) from udtl_xp.months97 where account=actor and result->>'rank'='1'
           and (result->>'xp')::int>0 and (result->>'members')::int>=2),
   'won',count(*) filter(where margin>0),'drawn',count(*) filter(where margin=0),
   'lost',count(*) filter(where margin<0)
  ) from matches
 );
end $$;
revoke all on function udtl_xp.records98() from public,anon,authenticated;
grant execute on function udtl_xp.records98() to authenticated;
-- Resolve the private function at definition time. No schema usage or table grants.
create or replace function public.udtl_records98()
returns jsonb language sql stable security invoker set search_path=''
return udtl_xp.records98();
revoke all on function public.udtl_records98() from public,anon,authenticated;
grant execute on function public.udtl_records98() to authenticated;
commit;
