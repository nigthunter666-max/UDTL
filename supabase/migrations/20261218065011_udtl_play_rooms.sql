begin;
set local lock_timeout='4s';
-- Only a confirmed connection can own a room. Re-adding a friend creates a new ticket.
create table if not exists udtl_xp.quiz99(
 id uuid primary key default gen_random_uuid(), pair uuid not null references udtl_social.connections(ticket) on delete cascade,
 player uuid not null references auth.users on delete cascade, opened timestamptz not null default now(),
 items jsonb not null check(jsonb_array_length(items)=5), answers text not null default '' check(answers ~ '^[SABCDF]{0,5}$'),
 done timestamptz, exact int not null default 0, near int not null default 0
);
create index if not exists quiz_player99 on udtl_xp.quiz99(player,opened desc);
create unique index if not exists quiz_open99 on udtl_xp.quiz99(player,pair) where done is null;
create table if not exists udtl_xp.taste99(
 id uuid primary key default gen_random_uuid(), pair uuid not null references udtl_social.connections(ticket) on delete cascade,
 host uuid not null references auth.users on delete cascade, guest uuid not null references auth.users on delete cascade,
 opened timestamptz not null default now(), title text not null, category text not null,
 a jsonb,b jsonb,done timestamptz,closed boolean not null default false,check(host<>guest)
);
create unique index if not exists taste_open99 on udtl_xp.taste99(pair) where done is null and not closed;
create index if not exists taste_sent99 on udtl_xp.taste99(host,opened desc);
create index if not exists taste_received99 on udtl_xp.taste99(guest,opened desc);
alter table udtl_xp.quiz99 enable row level security;
alter table udtl_xp.taste99 enable row level security;
revoke all on udtl_xp.quiz99,udtl_xp.taste99 from public,anon,authenticated;

-- The caller supplies only the slot and the guess. Scores and answers stay on the server.
create or replace function udtl_xp.move99(actor uuid,op text,p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare q udtl_xp.quiz99; t udtl_xp.taste99; peer uuid; link uuid; entry record;
 n int; gap int; vote jsonb; items jsonb; g text:=p->>'grade'; room uuid; axis text;
begin
 if op in ('quiz','invite') then
  link:=(p->>'pair')::uuid;
  select case when sender=actor then recipient else sender end into peer from udtl_social.connections
    where ticket=link and accepted and actor in(sender,recipient) for update;
  if peer is null then return '{"error":"friend"}'; end if;
  if op='quiz' then
   select id into room from udtl_xp.quiz99 where player=actor and pair=link and done is null;
   if found then return jsonb_build_object('focus',room); end if;
   if (select count(*) from udtl_xp.quiz99 where player=actor and opened>now()-interval '24 hours')>=60
    then return '{"error":"limit"}'; end if;
   select jsonb_agg(jsonb_build_object('name',s.title,'cat',s.cat,'grade',s.grade,'own',s.own)) into items
   from (
    select * from (
     select distinct on (f.cat,f.norm) f.cat,f.title,f.grade,m.grade as own
     from udtl_private.entries21 f join udtl_private.entries21 m on m.cat=f.cat and m.norm=f.norm
     where m.uid=actor and f.uid=peer and not coalesce(m.hidden,false) and not coalesce(f.hidden,false)
      and f.grade in ('S','A','B','C','D','F') and m.grade in ('S','A','B','C','D','F')
     order by f.cat,f.norm,f.stamp desc,m.stamp desc
    ) common order by random() limit 5
   ) s;
   if coalesce(jsonb_array_length(items),0)<5 then return '{"error":"few"}'; end if;
   insert into udtl_xp.quiz99(pair,player,items) values(link,actor,items) returning id into room;
  else
   update udtl_xp.taste99 set closed=true,a=null,b=null where pair=link and not closed and done is null and opened<=now()-interval '48 hours';
   if exists(select from udtl_xp.taste99 where pair=link and not closed and done is null) then return '{"error":"duplicate"}'; end if;
   if (select count(*) from udtl_xp.taste99 where host=actor and opened>now()-interval '24 hours')>=12
    then return '{"error":"limit"}'; end if;
   select e.title,e.cat into entry from udtl_private.entries21 e where e.id=(p->>'drink')::uuid and e.hidden is not true;
   if not found then return '{"error":"drink"}'; end if;
   insert into udtl_xp.taste99(pair,host,guest,title,category) values(link,actor,peer,entry.title,entry.cat) returning id into room;
  end if;
 elsif op='guess' then
  select * into q from udtl_xp.quiz99 where id=(p->>'id')::uuid and player=actor and done is null for update;
  if not found or not exists(select from udtl_social.connections where ticket=q.pair and accepted and actor in(sender,recipient))
    then return '{"error":"closed"}'; end if;
  n:=length(q.answers);
  if p->>'slot' is distinct from n::text or coalesce(g,'') not in ('S','A','B','C','D','F') then return '{"error":"turn"}';end if;
  gap:=abs(strpos('FDCBAS',g)-strpos('FDCBAS',q.items->n->>'grade'));
  update udtl_xp.quiz99 set answers=answers||g,exact=exact+(gap=0)::int,near=near+(gap=1)::int,
   done=case when n=4 then now() end where id=q.id;
  room:=q.id;
 elsif op in ('taste','leave') then
  select * into t from udtl_xp.taste99 where id=(p->>'id')::uuid and actor in(host,guest) and not closed
   and done is null and opened>now()-interval '48 hours' for update;
  if not found or not exists(select from udtl_social.connections where ticket=t.pair and accepted and actor in(sender,recipient))
   then return '{"error":"closed"}'; end if;
  if op='leave' then
   update udtl_xp.taste99 set closed=true,a=null,b=null where id=t.id;
   return '{}';
  end if;
  if (case when actor=t.host then t.a else t.b end) is not null then return '{"error":"voted"}'; end if;
  if coalesce(g,'') not in ('S','A','B','C','D','F') then return '{"error":"vote"}'; end if;
  vote:=jsonb_build_object('grade',g);
  foreach axis in array array['sweetness','acidity','intensity','finish'] loop
   if jsonb_typeof(p->axis) is distinct from 'number' or (p->>axis)!~'^[1-5]$' then return '{"error":"vote"}';end if;
   vote:=vote||jsonb_build_object(axis,p->axis);
  end loop;
  if actor=t.host then t.a:=vote; else t.b:=vote; end if;
  update udtl_xp.taste99 set a=t.a,b=t.b,done=case when t.a is not null and t.b is not null then now() end where id=t.id;
  room:=t.id;
 else return '{"error":"invalid"}'; end if;
 return jsonb_build_object('focus',room);
exception when invalid_text_representation then return '{"error":"invalid"}';
end $$;
revoke all on function udtl_xp.move99(uuid,text,jsonb) from public,anon,authenticated;
commit;
