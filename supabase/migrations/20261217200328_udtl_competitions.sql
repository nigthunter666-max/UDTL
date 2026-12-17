-- UDTL 0.96. Scoring uses only the verified credit ledger. There is no client
-- score, recipient, time, or friend id parameter in the public API.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.week96(
 account uuid references auth.users on delete cascade, monday date not null,
 result jsonb not null, primary key(account,monday)
);
alter table udtl_xp.week96 enable row level security;
revoke all on udtl_xp.week96 from public,anon,authenticated;

-- Match experience.js: one credit per original save, including deleted reviews,
-- daily/weekly/challenge milestones and per-award rounding. Never scale photos.
create or replace function udtl_xp.score96(who uuid, thru date)
returns table(on_day date,points int,drinks int,reviews int,photos int,run int)
language sql stable security invoker set search_path='' as $$
 with raw as (
  select x.category cat,x.drink key,x.first_ms ms,x.own_photo own,x.added,x.shared,
   coalesce(trim(e.body),'')<>'' reviewed,
   case when e.body ~ '^По сравнению с «[^»]{1,100}»[[:space:]]+' and
    length(regexp_replace(regexp_replace(e.body,'^По сравнению с «[^»]{1,100}»[[:space:]]+',''),'[^[:alpha:]]','','g'))>=20
    then udtl_xp.drink_id(x.category,substring(e.body from '^По сравнению с «([^»]{1,100})»')) end ref
  from udtl_xp.ratings x left join udtl_private.entries21 e on e.uid=x.account and e.id::text=x.photo_id and e.hidden is not true
  where x.account=who and not exists(select from udtl_xp.receipts r where r.account=x.account and r.category=x.category and r.drink=x.drink and r.credit is not null)
  union all
  select category,drink,(credit#>>'{xpMeta,first}')::bigint,credit#>>'{xpMeta,own}'='true',
   credit#>>'{xpMeta,added}'='true',credit#>>'{xpMeta,shared}'='true',credit->>'reviewed'='true',credit->>'comparisonId'
  from udtl_xp.receipts where account=who and credit is not null and credit<>'{}'::jsonb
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
   count(*) filter(where depth_n=1) cats,max(depth_n) depth,max(day_n) ndays,
   lead(d) over(order by d) following_day
  from seq group by d
 ), gaps as (
  select d+1 missing,row_number() over(partition by date_trunc('month',(d+1)::timestamp) order by d) gap_n
   from activity where following_day>d+1 and d+1>=(select first_day from udtl_xp.calendar96)
 ), tracks as (
  select a.*,sum(case when following_day=d+1 or (following_day=d+2 and gap_n=1) then 0 else 1 end)
    over(order by d desc) chain,
   sum(cats) over(partition by monday order by d) categories
  from activity a left join gaps on missing=d+1
 ), hits as (
  select *,row_number() over(partition by chain order by d)::int streak,
   min(d) filter(where monday>=date '2026-12-14' and case ((monday-date '2026-12-14')/7)%3
     when 0 then categories>=4 when 1 then depth>=6 else ndays>=4 end)
     over(partition by monday) challenge
  from tracks
 ), factors as (
  select *,least(3,1+0.5*(streak/3)) mult from hits
 ), catalogue as (
  select award_id,(created_at at time zone 'Europe/Moscow')::date d,row_number() over(order by created_at,code) goal
  from udtl_xp.catalogue_photos where account=who
 ), lines as (
  select d,round((base+case when n>=3 then 80 else 0 end+case when weekly then 100 else 0 end+
   case when streak%3=0 then 60 else 0 end)*mult) + pics*10 +
   case when d=challenge then round(75*mult) else 0 end xp,n,rev,pics,streak from factors
  union all
  select b.d,round(b.points*case when c.award_id is null then coalesce(f.mult,1) else 1 end),0,0,0,0
   from (select award_id,points,(awarded_at at time zone 'Europe/Moscow')::date d from udtl_xp.bonuses where account=who) b
   left join catalogue c using(award_id) left join factors f on f.d=b.d
  union all
  select d,case goal when 1 then 25 when 5 then 50 when 10 then 100 when 25 then 250 when 50 then 500 else 0 end,0,0,1,0 from catalogue
 )
 select d,sum(xp)::int,sum(n)::int,sum(rev)::int,sum(pics)::int,max(streak)::int
 from lines where d<=thru group by d order by d
$$;
revoke all on function udtl_xp.score96(uuid,date) from public,anon,authenticated;

create or replace function udtl_xp.race96(who uuid, thru date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with people as (
  select who account union select case when sender=who then recipient else sender end from udtl_social.connections
   where accepted and who in (sender,recipient)
 ), daily as materialized (
  select p.account,s.* from people p cross join lateral udtl_xp.score96(p.account,thru) s
   where on_day>=thru-(extract(isodow from thru)::int-1)
 ), totals as (
  select p.account,p.account=who me,coalesce(nullif(trim(m.nickname),''),'Друг') nick,
   coalesce(sum(points) filter(where on_day=thru),0) today,coalesce(sum(points),0) xp
  from people p left join udtl_social.members m using(account) left join daily using(account)
  group by p.account,m.nickname
 ), places as (
  select *,rank() over(order by today desc) day_rank,rank() over(order by xp desc) week_rank from totals
 )
 select jsonb_build_object(
   'people',(select jsonb_agg(jsonb_build_object('me',me,'name',case when me then 'Ты' else nick end,
    'day',today,'week',xp,'dayRank',day_rank,'weekRank',week_rank) order by xp desc,me desc,nick) from places),
   'summary',(select jsonb_build_object('start',thru-(extract(isodow from thru)::int-1),'xp',xp,'rank',week_rank,
    'members',(select count(*) from totals where xp>0),
    'days',(select count(*) from daily where account=who and drinks>0),
    'drinks',coalesce((select sum(drinks) from daily where account=who),0),
    'reviews',coalesce((select sum(reviews) from daily where account=who),0),
    'photos',coalesce((select sum(photos) from daily where account=who),0),
    'bars',(select jsonb_agg(coalesce(points,0) order by i) from generate_series(1,7) i left join daily
     on account=who and on_day=thru-extract(isodow from thru)::int+i))
    from places where me))
$$;
revoke all on function udtl_xp.race96(uuid,date) from public,anon,authenticated;

-- Only the owner's summary is archived. Closed weeks and winner badges are immutable.
create or replace function udtl_xp.finish96(monday date)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if extract(isodow from monday)<>1 or monday+6<(select first_day from udtl_xp.calendar96) then return; end if;
 insert into udtl_xp.week96(account,monday,result)
 select account,monday,udtl_xp.race96(account,monday+6)->'summary'
 from (select account from udtl_social.members union select account from udtl_xp.ratings
       union select account from udtl_xp.bonuses union select account from udtl_xp.receipts) users96
 on conflict do nothing;
end $$;
revoke all on function udtl_xp.finish96(date) from public,anon,authenticated;

create or replace function public.udtl_competitions96()
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date:=(now() at time zone 'Europe/Moscow')::date;
begin
 if actor is null then raise exception 'authentication required'; end if;
 return udtl_xp.race96(actor,today)||jsonb_build_object('date',today,
  'last',(select result from udtl_xp.week96 where account=actor and monday=today-extract(isodow from today)::int-6),
  'wins',coalesce((select jsonb_agg(monday order by monday desc) from udtl_xp.week96
    where account=actor and result->>'rank'='1' and (result->>'xp')::int>0 and (result->>'members')::int>=2),'[]'::jsonb));
end $$;
revoke all on function public.udtl_competitions96() from public,anon,authenticated;
grant execute on function public.udtl_competitions96() to authenticated;
commit;
