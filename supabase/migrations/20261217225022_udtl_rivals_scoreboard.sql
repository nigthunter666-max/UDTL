begin;
set local lock_timeout='4s';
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
  insert into udtl_xp.news97(account,kind,event,pair) select other_id,'invite',duel.id::text,duel.pair
    from udtl_xp.prefs97 where account=other_id and flags->>'invite'='true'
   on conflict(account,kind,slot) do update
   set event=excluded.event,created=excluded.created,reserved=null
   where udtl_xp.news97.event<>excluded.event;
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
commit;
