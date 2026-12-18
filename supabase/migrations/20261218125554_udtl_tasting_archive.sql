-- Retire paired tastings without modifying any user data or sending pending invites.
-- Keep the existing RPCs for quiz, season, history and duel alerts.
begin;
set local lock_timeout='4s';

create or replace function udtl_xp.move99(actor uuid,op text,p jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare q udtl_xp.quiz99; peer uuid; link uuid;
 n int; gap int; items jsonb; g text:=p->>'grade'; room uuid;
begin
 if op='quiz' then
  link:=(p->>'pair')::uuid;
  select case when sender=actor then recipient else sender end into peer from udtl_social.connections
    where ticket=link and accepted and actor in(sender,recipient) for update;
  if peer is null then return '{"error":"friend"}'; end if;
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
 elsif op in ('invite','taste','leave') then return '{"error":"closed"}';
 else return '{"error":"invalid"}'; end if;
 return jsonb_build_object('focus',room);
exception when invalid_text_representation then return '{"error":"invalid"}';
end $$;
revoke all on function udtl_xp.move99(uuid,text,jsonb) from public,anon,authenticated;

create or replace function udtl_xp.play99(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb:='{}'; friends jsonb; quizzes jsonb; archive jsonb; earned jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if op is distinct from 'list' then
  perform pg_advisory_xact_lock(hashtextextended(actor::text,99));
  result:=udtl_xp.move99(actor,op,payload);
  if result?'error' then return result;end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('pair',c.ticket,'name',coalesce(nullif(trim(m.nickname),''),'Друг'))
   order by m.nickname,c.ticket),'[]') into friends
 from udtl_social.connections c join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
 where c.accepted and actor in(c.sender,c.recipient);
 -- Answers and friend grades never travel with an unplayed slot.
 with history as materialized (
  select q.* from udtl_xp.quiz99 q join udtl_social.connections c on c.ticket=q.pair
   where q.player=actor and c.accepted and actor in(c.sender,c.recipient)
 ), recent as (select * from history where done is not null order by done desc limit 30),
 visible as (select * from history where done is null union all select * from recent)
 select (select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'pair',v.pair,'opened',v.opened,'done',v.done,
   'exact',v.exact,'near',v.near,'slot',length(v.answers),'items',(
    select jsonb_agg(case when i<length(v.answers) then (v.items->i)||jsonb_build_object('guess',substr(v.answers,i+1,1))
     else (v.items->i)-'grade' end order by i)
    from generate_series(0,least(4,length(v.answers))) i
   )) order by coalesce(v.done,v.opened) desc),'[]') from visible v),
  (select jsonb_build_object('finished',count(*),'hits',coalesce(sum(exact),0),'perfect',count(*) filter(where exact=5))
    from history where done is not null)
 into quizzes,earned;
 -- Historical results only. Require both answers and the original confirmed friendship.
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'pair',t.pair,'name',t.title,'cat',t.category,
   'done',t.done,'my',case when actor=t.host then t.a else t.b end,
   'their',case when actor=t.host then t.b else t.a end)
   order by t.done desc,t.id),'[]') into archive
 from udtl_xp.taste99 t join udtl_social.connections c on c.ticket=t.pair
 where c.accepted and actor in(t.host,t.guest) and t.host in(c.sender,c.recipient) and t.guest in(c.sender,c.recipient)
   and t.done is not null and not t.closed and t.a is not null and t.b is not null;
 return result||jsonb_build_object('friends',friends,'quizzes',quizzes,'earned',earned,'rooms',archive,
  'league',udtl_xp.league99(actor),'now',now());
end $$;
revoke all on function udtl_xp.play99(text,jsonb) from public,anon,authenticated;
grant execute on function udtl_xp.play99(text,jsonb) to authenticated;

create or replace function udtl_xp.alerts99(topic text,onoff boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'authentication required'; end if;
 if not exists(select from public.telegram_accounts where user_id=actor and telegram_user_id is not null)
 then return '{"error":"unlinked"}'; end if;
 if topic is not null then
  if topic<>'finish' or onoff is null then return '{"error":"invalid"}'; end if;
  insert into udtl_xp.flags99 as f(account,kind,enabled) values(actor,topic,onoff)
   on conflict(account,kind) do update set enabled=excluded.enabled,since=now() where f.enabled<>excluded.enabled;
 end if;
 return jsonb_build_object('flags',coalesce((select jsonb_object_agg(kind,enabled) from udtl_xp.flags99 where account=actor and kind='finish'),'{}'));
end $$;
revoke all on function udtl_xp.alerts99(text,boolean) from public,anon,authenticated;
grant execute on function udtl_xp.alerts99(text,boolean) to authenticated;

create or replace function udtl_xp.pending99()
returns table(recipient_id uuid,topic text,event_id uuid,link uuid) language sql stable security invoker set search_path='' as $$
 with events as (
  select f.account,f.kind,d.id,d.pair,d.ends stamp from udtl_xp.flags99 f join udtl_xp.duels97 d on f.account in(d.host,d.guest)
   where f.kind='finish' and f.enabled and d.phase='done' and d.ends>=f.since and d.ends<=now() and d.ends>now()-interval '24 hours'
 )
 select e.account,e.kind,e.id,e.pair from events e join udtl_social.connections c on c.ticket=e.pair and c.accepted
 join public.telegram_accounts t on t.user_id=e.account and t.telegram_user_id is not null
 where not exists(select from udtl_xp.sent99 s where s.account=e.account and s.kind=e.kind and s.event=e.id)
 order by e.stamp,e.id limit 10
$$;
revoke all on function udtl_xp.pending99() from public,anon,authenticated;

create or replace function udtl_xp.compass100(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ticket_id uuid; drink record; result jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if op in ('send','want','remove') then
  ticket_id:=(payload->>'pair')::uuid;
  perform 1 from udtl_social.connections where ticket=ticket_id and accepted and actor in(sender,recipient) for update;
  if not found then return '{"error":"friend"}'; end if;
  if op='remove' then
   delete from udtl_xp.pair100 where pair=ticket_id and id=(payload->>'id')::uuid;
  else
   select e.cat,e.title,e.norm into drink from udtl_private.entries21 e
     where e.id=(payload->>'photo')::uuid and e.hidden is not true;
   if not found then return '{"error":"drink"}'; end if;
   if (select count(*) from udtl_xp.pair100 where pair=ticket_id and kind=op)>=100 then return '{"error":"limit"}'; end if;
   insert into udtl_xp.pair100(pair,author,kind,cat,title,norm)
    values(ticket_id,actor,op,drink.cat,drink.title,drink.norm) on conflict do nothing;
  end if;
 elsif op is null or op not in ('brief','list') then return '{"error":"invalid"}';
 end if;
 select jsonb_build_object('serial',(select serial from udtl_xp.founder100 where account=actor),
  'duels',(select count(*) from udtl_xp.duels97 d join udtl_social.connections c on c.ticket=d.pair
    where c.accepted and actor in(d.host,d.guest) and d.phase in ('pending','active') and d.ends>now()),
  'received',(select count(*) from udtl_xp.pair100 w join udtl_social.connections c on c.ticket=w.pair
    where c.accepted and actor in(c.sender,c.recipient) and w.kind='send' and w.author<>actor)) into result;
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
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'pair',w.pair,'cat',w.cat,'name',w.title,
    'kind',w.kind,'mine',w.author=actor) order by w.made desc,w.id)
    from udtl_xp.pair100 w join peers p on p.ticket=w.pair),'[]')) into result;
 return result;
exception when invalid_text_representation then return '{"error":"invalid"}';
end $$;
revoke all on function udtl_xp.compass100(text,jsonb) from public,anon,authenticated;
grant execute on function udtl_xp.compass100(text,jsonb) to authenticated;

commit;
