-- UDTL 0.96. Opt-in only. All dates in the application calendar are Moscow dates.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.calendar96(
 singleton boolean primary key default true check(singleton),
 first_day date not null default (now() at time zone 'Europe/Moscow')::date
);
insert into udtl_xp.calendar96 default values on conflict do nothing;
create table if not exists udtl_xp.reminders96(
 account uuid primary key references auth.users on delete cascade,
 enabled boolean not null default false,
 last_attempt date
);
alter table udtl_xp.calendar96 enable row level security;
alter table udtl_xp.reminders96 enable row level security;
revoke all on udtl_xp.calendar96, udtl_xp.reminders96 from public,anon,authenticated;

-- Expose the rollout date (same for everyone), never subscription or send history.
-- Keeping it stable across redeployments prevents retroactive streaks.
create or replace function udtl_xp.cover_stats(actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with milestones as (
   select row_number() over (order by created_at,code) as goal,created_at
   from udtl_xp.catalogue_photos where account=actor
   order by created_at,code limit 50
 )
 select m||jsonb_build_object('coverOwner',udtl_xp.is_cover_owner(actor),
   'freezeFrom',(select first_day-date '1970-01-01' from udtl_xp.calendar96),
   'photoDates',coalesce((select jsonb_object_agg(goal,floor(extract(epoch from created_at)*1000)::bigint)
      from milestones where goal in (1,5,10,25,50)),'{}'::jsonb),
   -- Exclude catalogue photos by their receipt ID, not their amount.
   'otherGrants',coalesce((select jsonb_agg(jsonb_build_object('points',b.points,
        'at',floor(extract(epoch from b.awarded_at)*1000)::bigint) order by b.awarded_at,b.award_id)
      from udtl_xp.bonuses b where b.account=actor and not exists
       (select from udtl_xp.catalogue_photos p where p.account=actor and p.award_id=b.award_id)),'[]'::jsonb),
   'xpBonus',coalesce((select sum(points) from udtl_xp.bonuses where account=actor),0)+(m->>'medalXP')::integer)
 from udtl_xp.medal_stats(actor) m
$$;
revoke all on function udtl_xp.cover_stats(uuid) from public,anon,authenticated;

-- A null input only reads the caller's setting. Never accept a recipient from a client.
create or replace function public.udtl_streak96(remind boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select from public.telegram_accounts where user_id=actor and telegram_user_id is not null)
 then return jsonb_build_object('error','unlinked'); end if;
 if remind is not null then
  insert into udtl_xp.reminders96(account,enabled) values(actor,remind)
   on conflict(account) do update set enabled=excluded.enabled;
 end if;
 return jsonb_build_object('enabled',coalesce((select enabled from udtl_xp.reminders96 where account=actor),false));
end $$;
revoke all on function public.udtl_streak96(boolean) from public,anon,authenticated;
grant execute on function public.udtl_streak96(boolean) to authenticated;

-- Shared by reminders and the competition ledger. Emit all active days
-- plus the length still alive at the start of an unrated reporting date.
create or replace function udtl_xp.runs96(dates date[], thru date)
returns table(stamp date, streak int) language plpgsql stable security invoker set search_path='' as $$
declare previous_day date; gap date; budget_month date; left_now int;
 first_day96 date:=(select first_day from udtl_xp.calendar96);
begin
 streak:=0;
 for stamp in select distinct d from unnest(array_append(dates,thru)) d where d<=thru order by d loop
  gap:=previous_day+1;
  while gap<stamp loop
   if budget_month is distinct from date_trunc('month',gap::timestamp)::date then
    budget_month:=date_trunc('month',gap::timestamp)::date;
    left_now:=3;
   end if;
   if gap<first_day96 or left_now=0 then streak:=0;exit;end if;
   left_now:=left_now-1;
   gap:=gap+1;
  end loop;
  if stamp<>thru or stamp=any(dates) then streak:=streak+1;end if;
  previous_day:=stamp;
  return next;
 end loop;
end $$;
revoke all on function udtl_xp.runs96(date[],date) from public,anon,authenticated;

-- A retained receipt replaces (never supplements) a recreated review.
create or replace function udtl_xp.at_risk96(who uuid, today date)
returns boolean language sql stable security invoker set search_path='' as $$
 with events(ms) as (
  select r.first_ms from udtl_xp.ratings r
   where r.account=who and not exists(
    select from udtl_xp.receipts x where x.account=r.account and x.category=r.category and x.drink=r.drink and x.credit is not null)
  union all
  select (x.credit#>>'{xpMeta,first}')::bigint from udtl_xp.receipts x
   where x.account=who and x.credit#>>'{xpMeta,first}' ~ '^[0-9]{1,14}$'
    and (x.credit#>>'{xpMeta,repeat}') is distinct from 'true'
 ), days as (
  select distinct (to_timestamp(ms/1000.0) at time zone 'Europe/Moscow')::date as d from events
   where ms>extract(epoch from timestamptz '2026-12-15 00:11:57+00')*1000
 )
 select not exists(select from days where d=today) and exists(
   select from udtl_xp.runs96(array(select d from days),today)
    where stamp=today and streak>0)
$$;
revoke all on function udtl_xp.at_risk96(uuid,date) from public,anon,authenticated;

-- Use the existing minute cron. Reserve each chat once per day, even on an
-- ambiguous Telegram timeout, or if the user toggles twice during the window.
create or replace function udtl_xp.claim_streak96(at_time timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare local_time timestamp:=at_time at time zone 'Europe/Moscow'; today date:=local_time::date; batch jsonb;
begin
 if local_time::time < time '14:00' or local_time::time >= time '14:05' then
  return jsonb_build_object('items','[]'::jsonb);
 end if;
 with jobs as (
  select r.account,t.telegram_user_id from udtl_xp.reminders96 r
   join public.telegram_accounts t on t.user_id=r.account
   where r.enabled and (r.last_attempt is null or r.last_attempt<today)
    and t.telegram_user_id is not null and udtl_xp.at_risk96(r.account,today)
   order by r.account limit 20 for update of r skip locked
 ), claimed as (
  update udtl_xp.reminders96 r set last_attempt=today
   from jobs where jobs.account=r.account returning jobs.telegram_user_id::text as chat
 )
 select jsonb_agg(jsonb_build_object('chat',chat)) into batch from claimed;
 return jsonb_build_object('items',coalesce(batch,'[]'::jsonb));
end $$;
revoke all on function udtl_xp.claim_streak96(timestamptz) from public,anon,authenticated;
commit;
