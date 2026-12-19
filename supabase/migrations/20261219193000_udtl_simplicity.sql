-- Keep all previous ratings, awards, posts and results in place. Restrict the
-- existing API, including calls from cached clients. No recalculation of XP.
begin;
set local lock_timeout='4s';

-- These functions keep their original ACLs on replacement. The 1.0 wrappers
-- for play and compass still run as the authenticated caller.
create or replace function public.udtl_duels97(op text default 'list',payload jsonb default '{}')
returns jsonb language sql security invoker set search_path=''
as $$ select '{"error":"closed"}'::jsonb $$;
revoke all on function public.udtl_duels97(text,jsonb) from public,anon;
grant execute on function public.udtl_duels97(text,jsonb) to authenticated;

-- Only the owner's evidence used by profile-style and the medal gallery.
create or replace function udtl_xp.play99(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); earned jsonb; league jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if op is distinct from 'list' then return '{"error":"closed"}'; end if;
 select jsonb_build_object('finished',count(*),'hits',coalesce(sum(q.exact),0),
   'perfect',count(*) filter(where q.exact=5)) into earned
 from udtl_xp.quiz99 q join udtl_social.connections c on c.ticket=q.pair
 where q.player=actor and q.done is not null and c.accepted and actor in(c.sender,c.recipient);
 league:=udtl_xp.league99(actor);
 return jsonb_build_object('earned',earned,'league',jsonb_build_object(
   'table',coalesce((select jsonb_agg(r) from jsonb_array_elements(league->'table') r where r->>'me'='true'),'[]'),
   'awards',league->'awards'));
end $$;

create or replace function udtl_xp.compass100(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if op is null or op not in ('brief','list') then return '{"error":"closed"}'; end if;
 select jsonb_build_object('serial',(select serial from udtl_xp.founder100 where account=actor)) into result;
 if op='brief' then return result; end if;
 -- Use only confirmed friends and their already visible catalogue photo keys.
 with peers as (
  select c.ticket,m.account,coalesce(nullif(trim(m.nickname),''),'Друг') as nickname
  from udtl_social.connections c join udtl_social.members m on
   m.account=case when c.sender=actor then c.recipient else c.sender end
  where c.accepted and actor in(c.sender,c.recipient)
 )
 select result||jsonb_build_object('people',coalesce((
  select jsonb_agg(jsonb_build_object('pair',p.ticket,'name',p.nickname,'images',coalesce((
   select jsonb_agg(e.id) from udtl_private.entries21 e where e.uid=p.account and e.hidden is not true),'[]'))
   order by p.nickname,p.ticket) from peers p),'[]'),
  'items','[]'::jsonb) into result;
 return result;
end $$;

-- Keep verified awards, rarity, favourite brand, reactions and profile lighting.
create or replace function public.udtl_collector110(op text default 'read',payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); who uuid; link uuid; badge text:=payload->>'medal';
 value text:=payload->>'value'; result jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if op in ('reaction','detail','peer') and payload ? 'code' then
  select m.account,c.ticket into who,link from udtl_social.connections c
   join udtl_social.members m on m.code=payload->>'code'
   where c.accepted and ((c.sender=actor and c.recipient=m.account) or (c.recipient=actor and c.sender=m.account));
  if who is null then return '{"error":"friend"}'; end if;
 else who:=actor; end if;
 if op='reaction' then
  if link is null or value is null or value not in ('','heart','fire','clap')
    or not exists(select from udtl_xp.medals110 where account=who and medal=badge)
    then return '{"error":"invalid"}'; end if;
  if value='' then
   delete from udtl_xp.reacts110 where pair=link and owner_id=who and medal=badge;
  else
   insert into udtl_xp.reacts110 values(link,who,badge,value)
    on conflict(pair,owner_id,medal) do update set reaction=excluded.reaction;
  end if;
 end if;
 if op in ('detail','reaction') then
  select jsonb_build_object('counts',coalesce(jsonb_object_agg(reaction,n),'{}'),'mine',max(mine),
   'earned',exists(select from udtl_xp.medals110 where account=who and medal=badge)) into result
  from (select r.reaction,count(*) n,max(r.reaction) filter(where r.pair=link) mine
    from udtl_xp.reacts110 r join udtl_social.connections c on c.ticket=r.pair and c.accepted
    where r.owner_id=who and r.medal=badge group by r.reaction) f;
  return result;
 end if;
 if op='peer' then return jsonb_build_object('aura',(select aura from udtl_xp.collectors110 where account=who));end if;
 if op in ('board','alerts','seen') then return '{"error":"closed"}'; end if;
 if op='favorite' and length(value)<=60 then
  update udtl_xp.collectors110 set favorite=nullif(value,'') where account=actor;
 elsif op='aura' and (value='' or exists(select from udtl_xp.medals110 where account=actor and
    ((value='ice' and medal='founder') or (value='sun' and medal like 'brand:%')))) then
  update udtl_xp.collectors110 set aura=value where account=actor;
 elsif op is distinct from 'read' then return '{"error":"invalid"}';
 end if;
 select jsonb_build_object('favorite',s.favorite,'aura',s.aura,
  'owned',coalesce((select jsonb_agg(medal order by medal) from udtl_xp.medals110 where account=actor),'[]'),
  'total',(select count(*) from udtl_xp.collectors110),
  'counts',coalesce((select jsonb_object_agg(medal,n) from (select medal,count(*) n from udtl_xp.medals110
   where medal<>'founder' group by medal) t),'{}'),
  'news','[]'::jsonb) into result
 from udtl_xp.collectors110 s where s.account=actor;
 return coalesce(result,'{}');
end $$;

-- A profile can wear an already earned frame. Never invoke stats(), which
-- starts a new season and issues fresh awards as a side effect of reading it.
create or replace function public.udtl_club160(op text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); chosen date;
begin
 if actor_id is null then raise exception 'authentication required'; end if;
 if jsonb_typeof(payload) is distinct from 'object' then return '{"error":"invalid"}'; end if;
 if op='badge' then
  return (select jsonb_build_object('frame',a.month,'code',m.code)
    from udtl_social.members m left join udtl_club.awards a on a.actor=m.account and a.worn
    where case when payload?'code' then m.code=payload->>'code' else m.account=actor_id end);
 end if;
 if op is null or op not in ('archive','wear') then return '{"error":"closed"}'; end if;
 if op='wear' then
  if not payload?'month' then return '{"error":"invalid"}'; end if;
  perform pg_advisory_xact_lock(161,hashtext(actor_id::text));
  chosen:=(payload->>'month')::date;
  if chosen is not null and not exists(select from udtl_club.awards where actor=actor_id and month=chosen) then
   return '{"error":"locked"}';
  end if;
  update udtl_club.awards set worn=false where actor=actor_id and worn;
  update udtl_club.awards set worn=true where actor=actor_id and month=chosen;
 end if;
 return jsonb_build_object('medals',coalesce((select jsonb_agg(month order by month desc)
  from udtl_club.awards where actor=actor_id),'[]'),'frame',(select month from udtl_club.awards where actor=actor_id and worn));
exception when invalid_datetime_format or datetime_field_overflow then return '{"error":"invalid"}';
end $$;

-- Disable pending Telegram deliveries even before the workers are updated.
create or replace function udtl_xp.alerts99(topic text,onoff boolean)
returns jsonb language sql security invoker set search_path=''
as $$ select '{"error":"closed"}'::jsonb $$;
create or replace function udtl_xp.claim99()
returns jsonb language sql security invoker set search_path=''
as $$ select '[]'::jsonb $$;

create or replace function public.udtl_preferences97(kind text default null, enabled boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); saved jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if not exists(select from public.telegram_accounts where user_id=actor and telegram_user_id is not null)
 then return '{"error":"unlinked"}'; end if;
 if kind is not null then
  if kind not in('passed','lead','summary') or enabled is null then return '{"error":"invalid"}'; end if;
  insert into udtl_xp.prefs97 as p(account,flags) values(actor,jsonb_build_object(kind,enabled))
   on conflict(account) do update set flags=p.flags||excluded.flags,
   last_board=case when kind in('lead','passed') then null else p.last_board end;
  if kind in ('lead','passed') and enabled then
   update udtl_xp.prefs97 set last_board=udtl_xp.sample97(actor,(now() at time zone 'Europe/Moscow')::date),sampled=now() where account=actor;
  end if;
  if not enabled then update udtl_xp.news97 n set reserved=now() where n.account=actor and n.kind=$1 and reserved is null; end if;
 end if;
 select flags into saved from udtl_xp.prefs97 where account=actor;
 return jsonb_build_object('flags',coalesce(saved,'{}')-'invite');
end $$;
revoke all on function public.udtl_preferences97(text,boolean) from public,anon;
grant execute on function public.udtl_preferences97(text,boolean) to authenticated;

create or replace function udtl_xp.claim97()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare batch jsonb;
begin
 with work as (
  select n.account,n.kind,n.event,t.telegram_user_id from udtl_xp.news97 n
  join udtl_xp.prefs97 p using(account) join public.telegram_accounts t on t.user_id=n.account
  where n.reserved is null and t.telegram_user_id is not null and p.flags->>n.kind='true'
   and n.kind in ('lead','passed','summary') and n.created>now()-interval '24 hours'
  order by n.created limit 10 for update of n skip locked
 ), dispatched as (
  update udtl_xp.news97 n set reserved=now() from work w
  where n.account=w.account and n.kind=w.kind and n.event=w.event
  returning jsonb_build_object('chat',w.telegram_user_id::text,'kind',w.kind,'event',w.event) msg
 ) select jsonb_agg(msg) into batch from dispatched;
 return coalesce(batch,'[]');
end $$;
revoke all on function udtl_xp.claim97() from public,anon,authenticated;
commit;
