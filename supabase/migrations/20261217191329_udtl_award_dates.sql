-- Personal milestone dates only. Friends continue to receive medal_stats without dates.
begin;
set local lock_timeout='4s';
create or replace function udtl_xp.cover_stats(actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with milestones as (
   select row_number() over (order by created_at,code) as goal,created_at
   from udtl_xp.catalogue_photos where account=actor
   order by created_at,code limit 50
 )
 select m||jsonb_build_object('coverOwner',udtl_xp.is_cover_owner(actor),
   'photoDates',coalesce((select jsonb_object_agg(goal,floor(extract(epoch from created_at)*1000)::bigint)
      from milestones where goal in (1,5,10,25,50)),'{}'::jsonb),
   'xpBonus',coalesce((select sum(points) from udtl_xp.bonuses where account=actor),0)+(m->>'medalXP')::integer)
 from udtl_xp.medal_stats(actor) m
$$;
revoke all on function udtl_xp.cover_stats(uuid) from public,anon,authenticated;
commit;
