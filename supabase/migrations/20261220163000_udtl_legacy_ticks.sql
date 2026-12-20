begin;
set local lock_timeout='4s';
-- Historical timestamps can be epoch seconds, milliseconds or an ISO timestamp.
create or replace function udtl_xp.origin1105(v text) returns bigint
language plpgsql stable strict set search_path='' as $$
begin
 if v ~ '^[0-9]{1,14}([.][0-9]{1,9})?$' then
  return floor(v::numeric*case when v::numeric>=1000000000 and v::numeric<100000000000 then 1000 else 1 end)::bigint;
 elsif v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T]' then
  return floor(extract(epoch from v::timestamptz)*1000)::bigint;
 end if;
 return null;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then return null;
end $$;
revoke all on function udtl_xp.origin1105(text) from public,anon,authenticated;

-- Historical personal bests can exceed the recalculated run after two
-- catalogue cards merge. Preserve verified milestones without generating
-- activity days, granting XP or changing today's multiplier.
create or replace function udtl_xp.best_run1105(who uuid,observed int)
returns int language sql stable security invoker set search_path='' as $$
 select greatest(coalesce(observed,0),coalesce(max(case medal
  when 'fire3' then 3 when 'fire7' then 7 when 'fire30' then 30 end),0))
 from udtl_xp.medals110
 where account=who and medal in ('fire3','fire7','fire30')
$$;
revoke all on function udtl_xp.best_run1105(uuid,int) from public,anon,authenticated;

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
   'bestRun',udtl_xp.best_run1105(actor,(select max(run) from days)),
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

commit;
