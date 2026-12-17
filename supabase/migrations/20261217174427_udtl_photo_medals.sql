-- Photography milestones are derived from credited covers, never claimed by a device.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.photo_showcase(
 account uuid primary key references auth.users on delete cascade,
 pin integer not null default 0 check(pin in (0,1,5,10,25,50)),
 prism boolean not null default false
);
alter table udtl_xp.photo_showcase enable row level security;
revoke all on udtl_xp.photo_showcase from public,anon,authenticated;

create or replace function udtl_xp.medal_stats(actor uuid)
returns jsonb language sql stable set search_path='' as $$
 with totals as (select count(*) as n from udtl_xp.catalogue_photos where account=actor)
 select jsonb_build_object('photoCount',n,'photoPin',case when p.pin<=n then p.pin else 0 end,
   'photoPrism',coalesce(n>=50 and p.prism,false),
   'medalXP',coalesce((select sum(amount) from (values (1,25),(5,50),(10,100),(25,250),(50,500)) t(goal,amount) where goal<=n),0))
 from totals left join udtl_xp.photo_showcase p on p.account=actor
$$;
revoke all on function udtl_xp.medal_stats(uuid) from public,anon,authenticated;

-- Included in startup, refresh, approval notices, replacement and direct publication.
-- Once per threshold even on concurrent approvals. A reversal recomputes the same total.
create or replace function udtl_xp.cover_stats(actor uuid)
returns jsonb language sql stable set search_path='' as $$
 select m||jsonb_build_object('coverOwner',udtl_xp.is_cover_owner(actor),
   'xpBonus',coalesce((select sum(points) from udtl_xp.bonuses where account=actor),0)+(m->>'medalXP')::integer)
 from udtl_xp.medal_stats(actor) m
$$;
revoke all on function udtl_xp.cover_stats(uuid) from public,anon,authenticated;

-- Do not send a friend's private XP ledger, catalogue images or internal user ID.
create or replace function public.udtl_photo_medals(op text,args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); peer uuid; n bigint; goal integer;
begin
 if actor is null then return jsonb_build_object('error','forbidden'); end if;
 if op='friend' then
  select m.account into peer from udtl_social.members m join udtl_social.connections c
   on (c.sender=actor and c.recipient=m.account) or (c.recipient=actor and c.sender=m.account)
   where c.accepted and m.code=args->>'target' and m.nickname is not null;
  if peer is null then return jsonb_build_object('error','forbidden'); end if;
  return udtl_xp.medal_stats(peer)-'medalXP';
 end if;
 if op='get' then return udtl_xp.cover_stats(actor); end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,852));
 select count(*) into n from udtl_xp.catalogue_photos where account=actor;
 if op='pin' and args->'goal' in ('0'::jsonb,'1'::jsonb,'5'::jsonb,'10'::jsonb,'25'::jsonb,'50'::jsonb) then
  goal:=(args->>'goal')::integer;
  if goal>n then return jsonb_build_object('error','locked'); end if;
  insert into udtl_xp.photo_showcase(account,pin) values(actor,goal)
   on conflict(account) do update set pin=excluded.pin;
 elsif op='prism' and jsonb_typeof(args->'enabled')='boolean' then
  if (args->>'enabled')::boolean and n<50 then return jsonb_build_object('error','locked'); end if;
  insert into udtl_xp.photo_showcase(account,prism) values(actor,(args->>'enabled')::boolean)
   on conflict(account) do update set prism=excluded.prism;
 else return jsonb_build_object('error','invalid'); end if;
 return udtl_xp.cover_stats(actor);
end $$;
revoke all on function public.udtl_photo_medals(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_photo_medals(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
