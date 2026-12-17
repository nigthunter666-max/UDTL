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
-- Keep just one delivery slot per subscription or confirmed friendship.
-- Replacing a slot requires a new event key. Repeated ticks never reopen it.
create table if not exists udtl_xp.news97(
 account uuid references auth.users on delete cascade, kind text check(kind in ('invite','lead','passed','summary')),
 event text not null, created timestamptz not null default now(), reserved timestamptz,
 pair uuid references udtl_social.connections(ticket) on delete cascade,
 slot text generated always as (coalesce(pair::text,kind)) stored,
 check((kind='invite')=(pair is not null)),
 primary key(account,kind,slot)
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
commit;
