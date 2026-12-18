-- UDTL 1.1.0. Only the server verifier issues receipts. Clients can set preferences
-- and react to an earned medal of a currently confirmed friend.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.collectors110(
 account uuid primary key references auth.users on delete cascade,
 favorite text, alerts boolean not null default true,
 aura text not null default '', seen timestamptz not null default now()
);
create table if not exists udtl_xp.medals110(
 account uuid references udtl_xp.collectors110 on delete cascade,
 medal text not null check(length(medal) between 1 and 80),
 earned timestamptz not null default now(), rare boolean not null default false,
 primary key(account,medal)
);
create index if not exists by_medal110 on udtl_xp.medals110(medal,account);
create table if not exists udtl_xp.reacts110(
 pair uuid references udtl_social.connections(ticket) on delete cascade,
 owner_id uuid, medal text, reaction text not null check(reaction in ('heart','fire','clap')),
 foreign key(owner_id,medal) references udtl_xp.medals110 on delete cascade,
 primary key(pair,owner_id,medal)
);
alter table udtl_xp.collectors110 enable row level security;
alter table udtl_xp.medals110 enable row level security;
alter table udtl_xp.reacts110 enable row level security;
revoke all on udtl_xp.collectors110,udtl_xp.medals110,udtl_xp.reacts110 from public,anon,authenticated;

create or replace function public.udtl_issue110(actor uuid, badges text[])
returns text[] language plpgsql security definer set search_path='' as $$
declare first_sync boolean; total bigint; fresh text[];
begin
 insert into udtl_xp.collectors110(account) values(actor) on conflict do nothing;
 first_sync:=found;
 perform 1 from udtl_xp.collectors110 where account=actor for update;
 -- Catalogues grow. Only completed brand collections get a permanent receipt.
 delete from udtl_xp.medals110 where account=actor and medal not like 'brand:%' and not(medal=any(badges));
 select count(*) into total from udtl_xp.collectors110;
 with granted as (
  insert into udtl_xp.medals110(account,medal,rare)
   select actor,b,not first_sync and b<>'founder' and 5*(1+(select count(*) from udtl_xp.medals110 m where m.medal=b))<total
    from (select distinct unnest(badges) b) t
   on conflict do nothing returning medal
 ) select coalesce(array_agg(medal),'{}') into fresh from granted;
 return case when first_sync then '{}'::text[] else fresh end;
end $$;
revoke all on function public.udtl_issue110(uuid,text[]) from public,anon,authenticated;
grant execute on function public.udtl_issue110(uuid,text[]) to service_role;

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
 if op='board' then
  with people as (
   select actor id union select case when c.sender=actor then c.recipient else c.sender end
    from udtl_social.connections c where c.accepted and actor in (c.sender,c.recipient)
  ), scores as (
   select p.id=actor me,coalesce(m.nickname,'Участник') as name,
    count(r.medal) filter(where r.medal like 'brand:%') n,count(r.medal) medals
   from people p join udtl_xp.collectors110 s on s.account=p.id
    left join udtl_social.members m on m.account=p.id left join udtl_xp.medals110 r on r.account=p.id
    group by p.id,m.nickname
  ), places as (select *,rank() over(order by n desc,medals desc) pos from scores)
  select jsonb_build_object('rows',coalesce(jsonb_agg(to_jsonb(p) order by pos,me desc,name),'[]')) into result from places p;
  return result;
 end if;
 if op='favorite' and length(value)<=60 then
  update udtl_xp.collectors110 set favorite=nullif(value,'') where account=actor;
 elsif op='alerts' and value in ('true','false') then
  update udtl_xp.collectors110 set alerts=value::boolean,seen=now() where account=actor;
 elsif op='aura' and (value='' or exists(select from udtl_xp.medals110 where account=actor and
    ((value='ice' and medal='founder') or (value='sun' and medal like 'brand:%')))) then
  update udtl_xp.collectors110 set aura=value where account=actor;
 elsif op='seen' then
  update udtl_xp.collectors110 set seen=now() where account=actor;
 elsif op is distinct from 'read' then return '{"error":"invalid"}';
 end if;
 select jsonb_build_object('favorite',s.favorite,'alerts',s.alerts,'aura',s.aura,
  'owned',coalesce((select jsonb_agg(medal order by medal) from udtl_xp.medals110 where account=actor),'[]'),
  'total',(select count(*) from udtl_xp.collectors110),
  'counts',coalesce((select jsonb_object_agg(medal,n) from (select medal,count(*) n from udtl_xp.medals110
   where medal<>'founder' group by medal) t),'{}'),
  'news',coalesce((select jsonb_agg(to_jsonb(n) order by n.earned desc) from (
   select m.nickname as name,r.medal,r.earned,r.earned>s.seen as unread
    from udtl_social.connections c join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
    join udtl_xp.medals110 r on r.account=m.account
    where s.alerts and c.accepted and actor in (c.sender,c.recipient) and r.rare and r.earned>now()-interval '30 days'
    order by r.earned desc limit 20) n),'[]')) into result
 from udtl_xp.collectors110 s where s.account=actor;
 return coalesce(result,'{}');
end $$;
revoke all on function public.udtl_collector110(text,jsonb) from public,anon;
grant execute on function public.udtl_collector110(text,jsonb) to authenticated;
commit;
