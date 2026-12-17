-- 0.97. Additive deployment. Published 0.96 RPCs and daily reminders stay intact.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.duels97(
 id uuid primary key default gen_random_uuid(),
 pair uuid not null references udtl_social.connections(ticket) on delete cascade,
 host uuid not null references auth.users on delete cascade,
 guest uuid not null references auth.users on delete cascade,
 days int not null check(days in (1,3,7)), invited timestamptz not null default now(),
 phase text not null default 'pending' check(phase in ('pending','active','done','declined','expired')),
 started timestamptz, ends timestamptz, home_base int, away_base int, home_score int, away_score int,
 check(host<>guest)
);
create unique index if not exists one_duel97 on udtl_xp.duels97(pair) where phase in ('pending','active');
create index if not exists by_host97 on udtl_xp.duels97(host,invited);
create index if not exists by_guest97 on udtl_xp.duels97(guest,invited);
create table if not exists udtl_xp.months97(
 account uuid references auth.users on delete cascade, period date, result jsonb not null, primary key(account,period)
);
create table if not exists udtl_xp.prefs97(
 account uuid primary key references auth.users on delete cascade, flags jsonb not null default '{}',
 last_board jsonb, sampled timestamptz, since timestamptz not null default now()
);
create table if not exists udtl_xp.news97(
 account uuid references auth.users on delete cascade, kind text check(kind in ('invite','lead','passed','summary')),
 event text, created timestamptz not null default now(), reserved timestamptz,
 primary key(account,kind,event)
);
create index if not exists pending97 on udtl_xp.news97(created) where reserved is null;
alter table udtl_xp.duels97 enable row level security;
alter table udtl_xp.months97 enable row level security;
alter table udtl_xp.prefs97 enable row level security;
alter table udtl_xp.news97 enable row level security;
revoke all on udtl_xp.duels97,udtl_xp.months97,udtl_xp.prefs97,udtl_xp.news97 from public,anon,authenticated;

-- Same award calculation as score96, restricted to first saves and grants
-- strictly before an instant. The last minute cannot credit post-match saves.
create or replace function udtl_xp.score97(who uuid, thru date, cutoff timestamptz)
returns table(on_day date,points int,drinks int,reviews int,photos int,run int)
language sql stable security invoker set search_path='' as $$
 with raw as (
  select x.category cat,x.drink key,x.first_ms ms,x.own_photo own,x.added,x.shared,
   coalesce(trim(e.body),'')<>'' reviewed,
   case when e.body ~ '^По сравнению с «[^»]{1,100}»[[:space:]]+' and
    length(regexp_replace(regexp_replace(e.body,'^По сравнению с «[^»]{1,100}»[[:space:]]+',''),'[^[:alpha:]]','','g'))>=20
    then udtl_xp.drink_id(x.category,substring(e.body from '^По сравнению с «([^»]{1,100})»')) end ref
  from udtl_xp.ratings x left join udtl_private.entries21 e on e.uid=x.account and e.id::text=x.photo_id and e.hidden is not true
  where x.account=who and x.first_ms<extract(epoch from cutoff)*1000 and not exists(select from udtl_xp.receipts r where r.account=x.account and r.category=x.category and r.drink=x.drink and r.credit is not null)
  union all
  select category,drink,(credit#>>'{xpMeta,first}')::bigint,credit#>>'{xpMeta,own}'='true',
   credit#>>'{xpMeta,added}'='true',credit#>>'{xpMeta,shared}'='true',credit->>'reviewed'='true',credit->>'comparisonId'
  from udtl_xp.receipts where account=who and (credit#>>'{xpMeta,first}')::bigint<extract(epoch from cutoff)*1000 and credit is not null and credit<>'{}'::jsonb
    and credit#>>'{xpMeta,repeat}' is distinct from 'true'
 ), events as (
  select *, (to_timestamp(ms/1000.0) at time zone 'Europe/Moscow')::date d
  from raw where ms>extract(epoch from timestamptz '2026-12-15 00:11:57+00')*1000
 ), ordered as (
  select *, d-(extract(isodow from d)::int-1) monday,
   row_number() over(partition by cat order by ms,key) cat_n,
   row_number() over(partition by cat,least(key,ref),greatest(key,ref) order by ms,key) pair_n
  from events where d<=thru
 ), seq as (
  select o.*,row_number() over(partition by monday order by ms,cat,key) week_n,
   row_number() over(partition by monday,cat order by ms,key) depth_n,
   dense_rank() over(partition by monday order by d) day_n,
   (20 + case when reviewed then 10 else 0 end + case when added then 30 else 0 end
    + case when shared then 30 else 0 end + case when cat_n=1 then 40 else 0 end
    + case when ref<>key and pair_n=1 and exists(select from raw z where z.cat=o.cat and z.key=o.ref) then 60 else 0 end
    + case when cat=(array['Газированные напитки','Чай','Соки','Кофе','Смузи','Вода','Молочные коктейли','Какао','Морсы','Квас'])[1+(d-date '1970-01-01')%10] then 20 else 0 end) base
  from ordered o
 ), activity as (
  select d,min(monday) monday,count(*)::int n,count(*) filter(where reviewed)::int rev,
   count(*) filter(where own)::int pics,sum(base)::int base,bool_or(week_n=10) weekly,
   count(*) filter(where depth_n=1) cats,max(depth_n) depth,max(day_n) ndays
  from seq group by d
 ), tracks as (
  select a.*,r.streak,sum(cats) over(partition by monday order by d) categories
  from activity a join udtl_xp.runs96(array(select d from activity),thru) r on r.stamp=a.d
 ), hits as (
  select *,
   min(d) filter(where monday>=date '2026-12-14' and case ((monday-date '2026-12-14')/7)%3
     when 0 then categories>=4 when 1 then depth>=6 else ndays>=4 end)
     over(partition by monday) challenge
  from tracks
 ), factors as (
  select *,least(3,1+0.5*(streak/3)) mult from hits
 ), catalogue as (
  select award_id,(created_at at time zone 'Europe/Moscow')::date d,row_number() over(order by created_at,code) goal
  from udtl_xp.catalogue_photos where account=who and created_at<cutoff
 ), lines as (
  select d,round((base+case when n>=3 then 80 else 0 end+case when weekly then 100 else 0 end+
   case when streak%3=0 then 60 else 0 end)*mult) + pics*10 +
   case when d=challenge then round(75*mult) else 0 end xp,n,rev,pics,streak from factors
  union all
  select b.d,round(b.points*case when c.award_id is null then coalesce(f.mult,1) else 1 end),0,0,0,0
   from (select award_id,points,(awarded_at at time zone 'Europe/Moscow')::date d from udtl_xp.bonuses where account=who and awarded_at<cutoff) b
   left join catalogue c using(award_id) left join factors f on f.d=b.d
  union all
  select d,case goal when 1 then 25 when 5 then 50 when 10 then 100 when 25 then 250 when 50 then 500 else 0 end,0,0,1,0 from catalogue
 )
 select d,sum(xp)::int,sum(n)::int,sum(rev)::int,sum(pics)::int,max(streak)::int
 from lines where d<=thru group by d order by d
$$;
revoke all on function udtl_xp.score97(uuid,date,timestamptz) from public,anon,authenticated;

create or replace function udtl_xp.balance97(who uuid, cutoff timestamptz)
returns int language sql stable security invoker set search_path='' as $$
 select coalesce(sum(points),0)::int from udtl_xp.score97(who,(cutoff at time zone 'Europe/Moscow')::date,cutoff)
$$;
revoke all on function udtl_xp.balance97(uuid,timestamptz) from public,anon,authenticated;

create or replace function udtl_xp.close97(who uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
 update udtl_xp.duels97 set phase='expired'
 where phase='pending' and invited<=now()-interval '24 hours' and (who is null or who in(host,guest));
 update udtl_xp.duels97 set phase='done',
  home_score=greatest(0,udtl_xp.balance97(host,ends)-home_base),
  away_score=greatest(0,udtl_xp.balance97(guest,ends)-away_base)
 where phase='active' and ends<=now() and (who is null or who in(host,guest));
end $$;
revoke all on function udtl_xp.close97(uuid) from public,anon,authenticated;

-- Only the caller's side of a confirmed connection can act. Tickets isolate
-- re-friending and the partial unique index serializes simultaneous challenges.
create or replace function public.udtl_duels97(op text default 'list',payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); other_id uuid; duel udtl_xp.duels97; span int; outcome text; matches jsonb; rivals jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 perform udtl_xp.close97(actor);
 if op='challenge' then
  if coalesce(payload->>'days','') not in ('1','3','7') then return '{"error":"period"}'; end if;
  span:=(payload->>'days')::int;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,97));
  select case when sender=actor then recipient else sender end into other_id
   from udtl_social.connections where ticket=(payload->>'pair')::uuid and accepted and actor in(sender,recipient) for update;
  if other_id is null then return '{"error":"friend"}'; end if;
  if exists(select from udtl_xp.duels97 where pair=(payload->>'pair')::uuid and phase in('active','pending'))
   then return '{"error":"duplicate"}'; end if;
  if (select count(*) from udtl_xp.duels97 where host=actor and invited>now()-interval '24 hours')>=12
    or exists(select from udtl_xp.duels97 where host=actor and guest=other_id and phase='declined' and invited>now()-interval '24 hours')
    then return '{"error":"limit"}'; end if;
  insert into udtl_xp.duels97(pair,host,guest,days)
    values((payload->>'pair')::uuid,actor,other_id,span) returning * into duel;
  insert into udtl_xp.news97(account,kind,event) select other_id,'invite',duel.id::text
    from udtl_xp.prefs97 where account=other_id and flags->>'invite'='true';
  outcome:='sent';
 elsif op in ('accept','decline','cancel') then
  select d.* into duel from udtl_xp.duels97 d join udtl_social.connections c on c.ticket=d.pair and c.accepted
   where d.id=(payload->>'id')::uuid and d.phase='pending' and
    (case when op='cancel' then d.host else d.guest end)=actor for update of d;
  if not found then return '{"error":"closed"}'; end if;
  if op='accept' then
   update udtl_xp.duels97 set phase='active',started=now(),ends=now()+duel.days*interval '24 hours',
    home_base=udtl_xp.balance97(host,now()),away_base=udtl_xp.balance97(guest,now()) where id=duel.id;
  else
   update udtl_xp.duels97 set phase='declined' where id=duel.id;
  end if;
  outcome:=op;
 elsif op is distinct from 'list' then return '{"error":"invalid"}'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('pair',c.ticket,'name',coalesce(nullif(trim(m.nickname),''),'Друг')) order by m.nickname,c.ticket),'[]')
 into rivals from udtl_social.connections c join udtl_social.members m on
  m.account=case when c.sender=actor then c.recipient else c.sender end where c.accepted and actor in(c.sender,c.recipient);
 with records as materialized (
  select d.*,host=actor mine from udtl_xp.duels97 d join udtl_social.connections c on c.ticket=d.pair and c.accepted
  where actor in(host,guest) and phase in ('pending','active','done')
 ), scores as (
  select *,case when phase='active' then greatest(0,udtl_xp.balance97(host,now())-home_base) else home_score end h,
   case when phase='active' then greatest(0,udtl_xp.balance97(guest,now())-away_base) else away_score end g from records
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'pair',pair,'sent',mine,'phase',phase,'days',days,
   'end',coalesce(ends,invited+interval '24 hours'),'my',case when mine then h else g end,
   'their',case when mine then g else h end) order by invited desc),'[]') into matches from scores;
 return jsonb_build_object('matches',matches,'friends',rivals,'now',now(),'result',outcome);
end $$;
revoke all on function public.udtl_duels97(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_duels97(text,jsonb) to authenticated;

-- One computation per participant for all three time windows. Previous
-- weekly/monthly rank is calculated as of last midnight, before today's XP.
create or replace function udtl_xp.board97(who uuid, thru date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with bounds as (
  select date_trunc('month',thru::timestamp)::date first_day,thru-extract(isodow from thru)::int+1 monday
 ), people as (
  select who account,null::uuid pair union all select case when sender=who then recipient else sender end,ticket
   from udtl_social.connections where accepted and who in(sender,recipient)
 ), daily as materialized (
  select p.account,s.* from people p cross join lateral udtl_xp.score96(p.account,thru) s,bounds
   where on_day>=least(first_day,monday,thru-1)
 ), totals as (
  select p.account,p.pair,p.account=who me,coalesce(nullif(trim(m.nickname),''),'Друг') nick,
   coalesce(sum(points) filter(where on_day=thru),0)::int today,
   coalesce(sum(points) filter(where on_day=thru-1),0)::int yesterday,
   coalesce(sum(points) filter(where on_day>=monday),0)::int wk,
   coalesce(sum(points) filter(where on_day>=first_day),0)::int mo
  from people p left join udtl_social.members m using(account) left join daily using(account) cross join bounds
  group by p.account,p.pair,m.nickname
 ), places as (
  select *,rank() over(order by today desc) dr,rank() over(order by wk desc) wr,rank() over(order by mo desc) mr,
   rank() over(order by yesterday desc) yd,rank() over(order by wk-today desc) yw,rank() over(order by mo-today desc) ym
  from totals
 ), categories as (
  select category,(to_timestamp(first_ms/1000.0) at time zone 'Europe/Moscow')::date d
   from udtl_xp.ratings x where account=who and not exists(select from udtl_xp.receipts r where r.account=x.account and r.category=x.category and r.drink=x.drink and r.credit is not null)
  union all
  select category,(to_timestamp((credit#>>'{xpMeta,first}')::bigint/1000.0) at time zone 'Europe/Moscow')::date
   from udtl_xp.receipts where account=who and credit is not null and credit#>>'{xpMeta,repeat}' is distinct from 'true'
 )
 select jsonb_build_object('date',thru,'people',(select jsonb_agg(jsonb_build_object(
   'me',me,'name',case when me then 'Ты' else nick end,'day',today,'week',wk,'month',mo,
   'dayRank',dr,'weekRank',wr,'monthRank',mr,
   'dayShift',case when yesterday>0 then yd-dr end,'weekShift',case when wk>today then yw-wr end,
   'monthShift',case when mo>today then ym-mr end) order by wk desc,me desc,nick) from places),
  'month',(select jsonb_build_object('start',first_day,'xp',mo,'rank',mr,'members',(select count(*) from totals where mo>0),
    'bars',(select jsonb_agg(coalesce(points,0) order by i) from generate_series(0,thru-first_day) i
     left join daily on account=who and on_day=first_day+i),
    'favorite',(select category from categories where d between first_day and thru group by category order by count(*) desc,category limit 1),
    'days',count(*) filter(where drinks>0),'drinks',coalesce(sum(drinks),0),'reviews',coalesce(sum(reviews),0),'photos',coalesce(sum(photos),0))
    from daily where account=who and on_day>=first_day))
 from places,bounds where me
$$;
revoke all on function udtl_xp.board97(uuid,date) from public,anon,authenticated;

create or replace function public.udtl_competitions97()
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date:=(now() at time zone 'Europe/Moscow')::date;
begin
 if actor is null then raise exception 'authentication required'; end if;
 return public.udtl_competitions96()||udtl_xp.board97(actor,today)||jsonb_build_object(
   'previousMonth',(select result from udtl_xp.months97 where account=actor and period=(date_trunc('month',today::timestamp)-interval '1 month')::date),
   'monthWins',coalesce((select jsonb_agg(period order by period desc) from udtl_xp.months97
    where account=actor and result->>'rank'='1' and (result->>'xp')::int>0 and (result->>'members')::int>=2),'[]'::jsonb));
end $$;
revoke all on function public.udtl_competitions97() from public,anon,authenticated;
grant execute on function public.udtl_competitions97() to authenticated;

create or replace function udtl_xp.finish97(period_start date)
returns void language plpgsql security invoker set search_path='' as $$
declare ending date:=(period_start+interval '1 month')::date-1;
begin
 if extract(day from period_start)<>1 or ending<(select first_day from udtl_xp.calendar96)
  or ending>=(now() at time zone 'Europe/Moscow')::date then return; end if;
 insert into udtl_xp.months97(account,period,result)
 select account,period_start,udtl_xp.board97(account,ending)->'month' from
 (select account from udtl_social.members union select account from udtl_xp.ratings
  union select account from udtl_xp.bonuses union select account from udtl_xp.receipts) x
 where not exists(select from udtl_xp.months97 m where m.account=x.account and m.period=period_start)
 on conflict do nothing;
end $$;
revoke all on function udtl_xp.finish97(date) from public,anon,authenticated;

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
  if not enabled then delete from udtl_xp.news97 n where n.account=actor and n.kind=$1 and reserved is null; end if;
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
     insert into udtl_xp.news97(account,kind,event) values(pref.account,'lead',today::text) on conflict do nothing;
    end if;
    if pref.flags->>'passed'='true' and exists(
     select from jsonb_each_text(board->'scores') n
     where n.key<>'self' and (prev->'scores'->>n.key)::int<=(prev#>>'{scores,self}')::int
      and n.value::int>(board#>>'{scores,self}')::int and n.value::int> (prev->'scores'->>n.key)::int) then
     insert into udtl_xp.news97(account,kind,event) values(pref.account,'passed',today::text) on conflict do nothing;
    end if;
   end if;
   update udtl_xp.prefs97 set last_board=board,sampled=now() where account=pref.account;
  end loop;
 end if;
 if today=week_start and extract(hour from t)=9 then
  insert into udtl_xp.news97(account,kind,event)
   select p.account,'summary',w.monday::text from udtl_xp.prefs97 p join udtl_xp.week96 w on w.account=p.account
   where w.monday=today-7 and p.flags->>'summary'='true' and (w.result->>'xp')::int>0
   on conflict do nothing;
 end if;
 delete from udtl_xp.news97 n where reserved is null and (created<=now()-interval '24 hours' or
   (kind='invite' and not exists(select from udtl_xp.duels97 d where d.id::text=n.event and d.phase='pending')));
 delete from udtl_xp.news97 where created<now()-interval '10 days';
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
