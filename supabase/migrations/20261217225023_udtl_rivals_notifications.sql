begin;
set local lock_timeout='4s';
-- Private samples identify actual overtakes by connection, so adding a friend
-- or starting a new week cannot by itself generate a position alert.
create or replace function udtl_xp.sample97(who uuid,today date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with players as (
  select who account,'self' peer union all
  select case when sender=who then recipient else sender end,ticket::text from udtl_social.connections
   where accepted and who in(sender,recipient)
 ), totals as (
  select p.peer,coalesce(sum(s.points),0) xp from players p left join lateral udtl_xp.score96(p.account,today) s
   on s.on_day>=today-extract(isodow from today)::int+1 group by p.peer
 )
 select jsonb_build_object('scores',jsonb_object_agg(peer,xp),'week',today-extract(isodow from today)::int+1,
  'leading',max(xp) filter(where peer='self')=max(xp) and count(*) filter(where xp>0)>1) from totals
$$;
revoke all on function udtl_xp.sample97(uuid,date) from public,anon,authenticated;

create or replace function public.udtl_preferences97(kind text default null, enabled boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); saved jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if not exists(select from public.telegram_accounts where user_id=actor and telegram_user_id is not null)
 then return '{"error":"unlinked"}'; end if;
 if kind is not null then
  if kind not in('invite','passed','lead','summary') or enabled is null then return '{"error":"invalid"}'; end if;
  insert into udtl_xp.prefs97 as p(account,flags) values(actor,jsonb_build_object(kind,enabled))
   on conflict(account) do update set flags=p.flags||excluded.flags,
   last_board=case when kind in('lead','passed') then null else p.last_board end;
  if kind in ('lead','passed') and enabled then
   update udtl_xp.prefs97 set last_board=udtl_xp.sample97(actor,(now() at time zone 'Europe/Moscow')::date),sampled=now() where account=actor;
  end if;
  if not enabled then update udtl_xp.news97 n set reserved=now() where n.account=actor and n.kind=$1 and reserved is null; end if;
 end if;
 select flags into saved from udtl_xp.prefs97 where account=actor;
 return jsonb_build_object('flags',coalesce(saved,'{}'));
end $$;
revoke all on function public.udtl_preferences97(text,boolean) from public,anon,authenticated;
grant execute on function public.udtl_preferences97(text,boolean) to authenticated;

create or replace function udtl_xp.tick97()
returns void language plpgsql security invoker set search_path='' as $$
declare t timestamp:=now() at time zone 'Europe/Moscow'; today date:=t::date;
 pref record; prev jsonb; board jsonb; week_start date:=today-extract(isodow from today)::int+1;
begin
 perform udtl_xp.close97(null);
 if extract(day from today)=1 and extract(hour from t)=0 and extract(minute from t) in(0,5,30) then
  perform udtl_xp.finish97((today-interval '1 month')::date);
 end if;
 if extract(minute from t)::int%5=0 then
  for pref in select * from udtl_xp.prefs97 where flags->>'passed'='true' or flags->>'lead'='true'
    order by sampled nulls first limit 100 for update skip locked loop
   prev:=pref.last_board;
   board:=udtl_xp.sample97(pref.account,today);
   if board->'week'=prev->'week' then
    if pref.flags->>'lead'='true' and board->>'leading'='true' and prev->>'leading'='false'
      and (board#>>'{scores,self}')::int>(prev#>>'{scores,self}')::int then
     insert into udtl_xp.news97(account,kind,event) values(pref.account,'lead',today::text) on conflict(account,kind,slot) do update
   set event=excluded.event,created=excluded.created,reserved=null
   where udtl_xp.news97.event<>excluded.event;
    end if;
    if pref.flags->>'passed'='true' and exists(
     select from jsonb_each_text(board->'scores') n
     where n.key<>'self' and (prev->'scores'->>n.key)::int<=(prev#>>'{scores,self}')::int
      and n.value::int>(board#>>'{scores,self}')::int and n.value::int> (prev->'scores'->>n.key)::int) then
     insert into udtl_xp.news97(account,kind,event) values(pref.account,'passed',today::text) on conflict(account,kind,slot) do update
   set event=excluded.event,created=excluded.created,reserved=null
   where udtl_xp.news97.event<>excluded.event;
    end if;
   end if;
   update udtl_xp.prefs97 set last_board=board,sampled=now() where account=pref.account;
  end loop;
 end if;
 if today=week_start and extract(hour from t)=9 then
  insert into udtl_xp.news97(account,kind,event)
   select p.account,'summary',w.monday::text from udtl_xp.prefs97 p join udtl_xp.week96 w on w.account=p.account
   where w.monday=today-7 and p.flags->>'summary'='true' and (w.result->>'xp')::int>0
   on conflict(account,kind,slot) do update
   set event=excluded.event,created=excluded.created,reserved=null
   where udtl_xp.news97.event<>excluded.event;
 end if;
 update udtl_xp.news97 n set reserved=now() where reserved is null and (created<=now()-interval '24 hours' or
   (kind='invite' and not exists(select from udtl_xp.duels97 d where d.id::text=n.event and d.phase='pending')));
end $$;
revoke all on function udtl_xp.tick97() from public,anon,authenticated;

create or replace function udtl_xp.claim97()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare batch jsonb;
begin
 with work as (
  select n.account,n.kind,n.event,t.telegram_user_id,m.nickname,d.days
  from udtl_xp.news97 n join udtl_xp.prefs97 p using(account)
  join public.telegram_accounts t on t.user_id=n.account
  left join udtl_xp.duels97 d on n.kind='invite' and n.event=d.id::text and d.guest=n.account
  left join udtl_social.members m on m.account=d.host
  where n.reserved is null and t.telegram_user_id is not null and p.flags->>n.kind='true'
   and n.created>now()-interval '24 hours' and (n.kind<>'invite' or (d.phase='pending' and d.invited>now()-interval '24 hours'
    and exists(select from udtl_social.connections c where c.ticket=d.pair and c.accepted)))
  order by n.created limit 10 for update of n skip locked
 ), dispatched as (
  update udtl_xp.news97 n set reserved=now() from work w
  where n.account=w.account and n.kind=w.kind and n.event=w.event
  returning jsonb_build_object('chat',w.telegram_user_id::text,'kind',w.kind,'name',w.nickname,'days',w.days,'event',w.event) msg
 ) select jsonb_agg(msg) into batch from dispatched;
 return coalesce(batch,'[]');
end $$;
revoke all on function udtl_xp.claim97() from public,anon,authenticated;
commit;
