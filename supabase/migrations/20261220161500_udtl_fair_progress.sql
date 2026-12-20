-- 1.10.5. Preserve source evidence, closed periods and original timestamps.
begin;
set local lock_timeout='4s';

-- Legacy packages predate catalogue_additions. Only credit an untouched,
-- unambiguous Storage publication whose complete JSON matches its stored ETag.
with matched as (
 select a.happened,t.ticket,t.account,t.data->>'code' as code,a.data->>'name' as label,
 d.created_at as decision,o.created_at as linked,o.updated_at as changed,o.metadata as meta
 from udtl_xp.activity a join udtl_xp.tickets94 t on t.ticket=a.data->>'ticket' and t.kind='product' and t.resolved and t.data->>'code'=a.data->>'code'
 left join storage.objects d on d.bucket_id='udtl-catalogue-v1' and d.name='decisions/'||t.ticket||'.json'
 left join storage.objects o on o.bucket_id='udtl-drink-codes-v1' and o.name='codes/'||(t.data->>'code')||'.json'
 where a.account is null and a.kind='product' and a.data->>'outcome'='approved' and not(t.data?'sha') and a.unique_key='product:'||t.ticket
), photos as (select m.*,substring(o.name from '^photos/([0-9a-f]{64})[.]json$') as sha,count(*) over(partition by m.ticket) as matches
 from matched m join storage.objects o on o.bucket_id='udtl-catalogue-v1' and o.name like 'photos/%.json' and o.created_at between m.decision and m.linked and o.created_at=o.updated_at
), linked as (select p.*,e.cat,count(*) over(partition by p.ticket) as reviews, '{"udtl":'||to_json(p.code)::text||',"name":'||to_json(p.label)::text||',"cat":'||to_json(e.cat)::text||',"sha":'||to_json(p.sha)::text||'}' as payload
 from photos p join udtl_private.entries21 e on e.uid=p.account and e.title=p.label
), credited as (
 insert into udtl_xp.catalogue_photos(account,code,product_digest,created_at)
 select account,code,decode(sha,'hex'),happened from linked
 where matches=1 and reviews=1 and sha is not null and account is not null
   and linked=changed and linked-decision<interval '1 minute'
   and happened between linked and linked+interval '1 minute'
   and md5(payload)=trim(both '"' from meta->>'eTag')
   and octet_length(payload)::text=meta->>'size'
 order by happened,code
 on conflict do nothing returning account,award_id,created_at
)
insert into udtl_xp.bonuses(account,award_id,points,awarded_at)
select account,award_id,50,created_at from credited;

-- A founder is a member of the frozen launch cohort, never a new signup.
-- These receipts are display records. They do not pay the medal bonus again.
insert into udtl_xp.collectors110(account)
 select account from udtl_xp.founder100 union select account from udtl_xp.catalogue_photos
 on conflict do nothing;
insert into udtl_xp.medals110(account,medal,earned,rare)
 select f.account,'founder',l.released,false from udtl_xp.founder100 f
 cross join udtl_xp.launch100 l where l.edition=1
 on conflict do nothing;
insert into udtl_xp.medals110(account,medal,earned,rare)
 select account,'photo'||goal,created_at,false from (
  select account,created_at,row_number() over(partition by account order by created_at,code) goal
  from udtl_xp.catalogue_photos
 ) p where goal in (1,5,10,25,50)
 on conflict do nothing;

-- Mirror only the approved redirects. The browser has no write access.
create table if not exists udtl_xp.catalogue_rules1105(
 singleton boolean primary key default true check(singleton),
 revision bigint not null check(revision>0), links jsonb not null check(jsonb_typeof(links)='object')
);
alter table udtl_xp.catalogue_rules1105 enable row level security;
revoke all on udtl_xp.catalogue_rules1105 from public,anon,authenticated;
create or replace function public.udtl_catalogue_rules1105(revision bigint,links jsonb)
returns void language sql security definer set search_path='' as $$
 insert into udtl_xp.catalogue_rules1105 as r(revision,links) values($1,$2)
 on conflict(singleton) do update set revision=excluded.revision,links=excluded.links
 where r.revision<excluded.revision
$$;
revoke all on function public.udtl_catalogue_rules1105(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_catalogue_rules1105(bigint,jsonb) to service_role;

-- Historical timestamps can be epoch seconds, milliseconds or an ISO timestamp.
create or replace function udtl_xp.origin1105(v text) returns bigint
language plpgsql stable strict set search_path='' as $$
begin
 if v ~ '^[0-9]{1,14}$' then
  return v::bigint*case when v::bigint between 1000000000 and 99999999999 then 1000 else 1 end;
 elsif v ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T]' then
  return floor(extract(epoch from v::timestamptz)*1000)::bigint;
 end if;
 return null;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then return null;
end $$;
revoke all on function udtl_xp.origin1105(text) from public,anon,authenticated;

-- Match catalogueEntry, whole-name aliases, explicit redirects and packageName.
create or replace function udtl_xp.card1105(c text,label text,links jsonb)
returns table(cat text,key text)
language plpgsql immutable set search_path='' as $$
declare m text[]; target jsonb;
begin
 cat:=c;
 if c='Лимонады' then
  cat:='Газированные напитки';
  label:=regexp_replace(label,'^\[UDTL1:G\] (?=.)','');
 elsif c='Саке' and label like '[UDTL1:S] _%' then
  cat:='Соджу'; label:=substr(label,11);
 elsif c='Кофе' and label like '[UDTL1:C] _%' then
  cat:='Цикорий'; label:=substr(label,11);
 elsif c='Вода' then
  m:=regexp_match(label,'^\[UDTL2:([а-яёa-z0-9 -]{2,32})\] (.+)$','i');
  if m is not null then cat:=m[1]; label:=m[2]; end if;
 elsif c='Энергетики' and label ~* '^lit\s*energy\s*фейхоа$' then cat:='Газированные напитки';
 end if;
 label:=trim(regexp_replace(label,'\s+',' ','g'));
 if cat='Газированные напитки' then
  label:=regexp_replace(label,'^(.+?) газированный напиток (?=[«"“„])','\1 ','i');
 end if;
 key:=udtl_xp.drink_id(cat,label);
 target:=links->(cat||':'||key);
 if target is null then
  m:=regexp_match(label,'^(.+?)\s+(\(?)([0-9]{1,5}(?:[.,][0-9]{1,3})?)\s*(мл|ml|л|l|cl|сл)(\)?)$','i');
  if m is not null and length(m[2])=length(m[5]) and m[1] ~* '[а-яёa-z]'
     and m[1] !~* '([0-9]\s*[xх×*]|[/+.,-])$' and
     replace(m[3],',','.')::numeric * (case when lower(m[4]) in ('л','l') then 1000
                when lower(m[4]) in ('сл','cl') then 10 else 1 end) between 10 and 20000 then
   key:=udtl_xp.drink_id(cat,trim(m[1]));
   target:=links->(cat||':'||key);
  end if;
 end if;
 if target->>'cat' is not null and target->>'name' is not null then
  cat:=target->>'cat'; key:=udtl_xp.drink_id(cat,target->>'name');
 end if;
 return next;
end $$;
revoke all on function udtl_xp.card1105(text,text,jsonb) from public,anon,authenticated;

create or replace function udtl_xp.score96(who uuid, thru date)
returns table(on_day date,points int,drinks int,reviews int,photos int,run int)
language sql stable security invoker set search_path='' as $$
 with rules as (
  select coalesce((select links from udtl_xp.catalogue_rules1105),'{}'::jsonb) links
 ), inputs as (
  select e.cat c,e.title label,x.first_ms ms,
   case when x.account is null then floor(extract(epoch from e.stamp)*1000)::bigint
    else udtl_xp.origin1105(x.original_at) end origin,
   x.own_photo own,x.added,x.shared,coalesce(trim(e.body),'')<>'' reviewed,
   case when e.body ~ '^По сравнению с «[^»]{1,100}»[[:space:]]+' and
    length(regexp_replace(regexp_replace(e.body,'^По сравнению с «[^»]{1,100}»[[:space:]]+',''),'[^[:alpha:]]','','g'))>=20
    then substring(e.body from '^По сравнению с «([^»]{1,100})»') end comparison,
   false retained,e.stamp,e.id::text tie,r.credit is not null replay
  from udtl_private.entries21 e left join udtl_xp.ratings x on x.account=e.uid and x.photo_id=e.id::text
    and x.category=e.cat and x.drink=udtl_xp.drink_id(e.cat,e.title)
   left join udtl_xp.receipts r on r.account=e.uid and r.category=e.cat and r.drink=udtl_xp.drink_id(e.cat,e.title)
  where e.uid=who and e.hidden is not true and e.grade in ('S','A','B','C','D','F')
  union all
  select credit->>'cat',credit->>'name',(credit#>>'{xpMeta,first}')::bigint,
   udtl_xp.origin1105(case when credit?'xpMeta' then credit#>>'{xpMeta,originalAt}' else credit->>'at' end),
   credit#>>'{xpMeta,own}'='true',credit#>>'{xpMeta,added}'='true',credit#>>'{xpMeta,shared}'='true',
   credit->>'reviewed'='true',credit->>'comparisonId',true,null,category||':'||drink,false
  from udtl_xp.receipts where account=who and credit is not null and credit<>'{}'::jsonb
    and credit#>>'{xpMeta,repeat}' is distinct from 'true'
 ), merged as (
  select distinct on (k.cat,k.key) k.cat,k.key,i.*,case when k.cat=v.cat then v.key end ref
  from inputs i cross join rules cross join lateral udtl_xp.card1105(i.c,i.label,links) k
  left join lateral udtl_xp.card1105(k.cat,i.comparison,links) v on i.comparison is not null
  where k.key<>'' order by k.cat,k.key,retained desc,stamp desc,tie desc
 ), raw as (
  select *,coalesce(ms,origin) actual from merged where not replay
 ), events as (
  select *, (to_timestamp(actual/1000.0) at time zone 'Europe/Moscow')::date d
  from raw where actual>extract(epoch from timestamptz '2026-12-15 00:11:57+00')*1000
 ), ranked as (
  select *, d-(extract(isodow from d)::int-1) monday,
   row_number() over(partition by cat order by ms nulls first,actual,key) cat_n,
   row_number() over(partition by cat,least(key,ref),greatest(key,ref) order by ms nulls first,actual,key) pair_n
  from events where d<=thru
 ), ordered as (
  select *,20 + case when reviewed then 10 else 0 end + case when added then 30 else 0 end
    + case when shared then 30 else 0 end + case when cat_n=1 then 40 else 0 end
    + case when ref<>key and pair_n=1 and exists(select from raw z where z.cat=o.cat and z.key=o.ref) then 60 else 0 end basic
  from ranked o
 ), seq as (
  select o.*,row_number() over(partition by monday order by ms,cat,key) week_n,
   row_number() over(partition by monday,cat order by ms,key) depth_n,
   dense_rank() over(partition by monday order by d) day_n,
   (basic + case when cat=(array['Газированные напитки','Чай','Соки','Кофе','Смузи','Вода','Молочные коктейли','Какао','Морсы','Квас'])[1+(d-date '1970-01-01')%10] then 20 else 0 end) base
  from ordered o where ms is not null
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
  from udtl_xp.catalogue_photos where account=who
 ), lines as (
  -- A legacy save counts once for basic XP only. It cannot create an activity day.
  select d,basic+case when own then 10 else 0 end xp,0 n,0 rev,0 pics,0 streak from ordered where ms is null
  union all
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

notify pgrst,'reload schema';
commit;
