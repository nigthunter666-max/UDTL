-- 0.93.0. Run after udtl_cover_moderation. No photos, Telegram IDs or messages in the event log.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.photo_events(
 id uuid primary key,
 account uuid not null references auth.users on delete cascade,
 code text not null,
 outcome text not null check(outcome in ('approved','rejected','other')),
 reason text check(reason in ('wrong','blur','privacy','crop','other')),
 created_at timestamptz not null default now(),
 seen boolean not null default false,
 check((outcome='rejected')=(reason is not null))
);
create index if not exists photo_events_by_author on udtl_xp.photo_events(account,created_at desc,id);
alter table udtl_xp.photo_events enable row level security;
revoke all on udtl_xp.photo_events from public,anon,authenticated;

-- The winning request is removed before publication. Competing requests are removed afterwards.
create or replace function udtl_xp.other_photo() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from udtl_xp.catalogue_photos where code=old.code and account<>old.account)
    and exists(select from auth.users where id=old.account) then
  insert into udtl_xp.photo_events(id,account,code,outcome) values(old.id,old.account,old.code,'other')
   on conflict do nothing;
 end if;
 return null;
end $$;
revoke all on function udtl_xp.other_photo() from public,anon,authenticated;
create or replace trigger cover_alternative after delete on udtl_xp.cover_requests
 for each row execute function udtl_xp.other_photo();

-- Reuse the locked winner/XP transaction. Record an outcome only if it actually committed.
create or replace function public.udtl_decide_cover(reviewer uuid,decision text,request_id uuid,reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item udtl_xp.cover_requests%rowtype; result jsonb;
begin
 if not udtl_xp.is_cover_owner(reviewer) then return jsonb_build_object('error','forbidden'); end if;
 if decision='reject' and (reason is null or reason not in ('wrong','blur','privacy','crop','other'))
    or decision='approve' and reason is not null or decision not in ('reject','approve') or decision is null
 then return jsonb_build_object('error','reason'); end if;
 select * into item from udtl_xp.cover_requests where id=request_id;
 if not found then return jsonb_build_object('error','changed'); end if;
 result:=public.udtl_review_cover(reviewer,decision,request_id);
 if result->>'status' in ('approved','rejected') then
  insert into udtl_xp.photo_events(id,account,code,outcome,reason)
  values(item.id,item.account,item.code,result->>'status',reason);
 end if;
 return result;
end $$;
revoke all on function public.udtl_decide_cover(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.udtl_decide_cover(uuid,text,uuid,text) to service_role;

create or replace function public.udtl_photo_events(seen_ids uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or cardinality(seen_ids)>30 then raise exception 'account'; end if;
 update udtl_xp.photo_events set seen=true where account=actor and not seen and id=any(seen_ids);
 return udtl_xp.cover_stats(actor)||jsonb_build_object('items',coalesce((select jsonb_agg(e order by e.created_at desc,e.id)
  from (select id,code,outcome,reason,created_at,seen from udtl_xp.photo_events where account=actor
        order by created_at desc,id limit 30) e),'[]'::jsonb));
end $$;
revoke all on function public.udtl_photo_events(uuid[]) from public,anon;
grant execute on function public.udtl_photo_events(uuid[]) to authenticated;

create or replace function public.udtl_photo_count(reviewer uuid)
returns bigint language sql stable security definer set search_path='' as $$
 select case when udtl_xp.is_cover_owner(reviewer)
 then (select count(*) from udtl_xp.cover_requests where account<>reviewer) end
$$;
revoke all on function public.udtl_photo_count(uuid) from public,anon,authenticated;
grant execute on function public.udtl_photo_count(uuid) to service_role;

create or replace function public.udtl_published_covers(reviewer uuid, after_code text)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when udtl_xp.is_cover_owner(reviewer) then jsonb_build_object('items',coalesce(
   (select jsonb_agg(q order by q.code) from (
     select code,jpeg as image,encode(digest,'hex') as revision from udtl_xp.catalogue_photos
     where code>coalesce(after_code,'') order by code limit 7) q),'[]'::jsonb))
 else jsonb_build_object('error','forbidden') end
$$;
revoke all on function public.udtl_published_covers(uuid,text) from public,anon,authenticated;
grant execute on function public.udtl_published_covers(uuid,text) to service_role;

create or replace function public.udtl_read_cover(gtin text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('image',p.jpeg,'pending',exists(select from udtl_xp.cover_requests
     where code=gtin and account=auth.uid())) ||
    case when p.digest is not null and udtl_xp.is_cover_owner(auth.uid())
     then jsonb_build_object('revision',encode(p.digest,'hex')) else '{}'::jsonb end
 from (select auth.uid() as actor) u left join udtl_xp.catalogue_photos p on p.code=gtin and u.actor is not null
$$;
revoke all on function public.udtl_read_cover(text) from public,anon;
grant execute on function public.udtl_read_cover(text) to authenticated;

-- Keep the original account, award_id, timestamp and signed review photos intact.
create or replace function public.udtl_replace_cover(actor uuid, gtin text, photo text, expected text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prev text; new_digest bytea:=sha256(decode(photo,'base64'));
begin
 if not udtl_xp.is_cover_owner(actor) then return jsonb_build_object('error','forbidden'); end if;
 perform pg_advisory_xact_lock(hashtextextended(gtin,853));
 select encode(digest,'hex') into prev from udtl_xp.catalogue_photos where code=gtin for update;
 if not found or prev is distinct from expected then return jsonb_build_object('error','changed'); end if;
 if prev=encode(new_digest,'hex') or exists(select from udtl_xp.cover_requests where digest=new_digest)
 then return jsonb_build_object('error','duplicate'); end if;
 update udtl_xp.catalogue_photos set jpeg=photo where code=gtin;
 return jsonb_build_object('status','replaced','image',photo,'revision',encode(new_digest,'hex'));
exception when unique_violation then return jsonb_build_object('error','duplicate');
end $$;
revoke all on function public.udtl_replace_cover(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.udtl_replace_cover(uuid,text,text,text) to service_role;

-- Only the service can queue and lease a bounded batch. Always resolve the recipient on the server.
create table if not exists udtl_xp.owner_alerts(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('photo','product','category','duplicate')),
 ticket text not null check(length(ticket) between 1 and 80),
 attempts integer not null default 0,
 next_try timestamptz not null default now(),
 sent_at timestamptz,
 unique(kind,ticket)
);
create index if not exists alert_due on udtl_xp.owner_alerts(next_try) where sent_at is null and attempts<5;
alter table udtl_xp.owner_alerts enable row level security;
revoke all on udtl_xp.owner_alerts from public,anon,authenticated;
create or replace function public.udtl_owner_alert(topic text, event_id text, delivered uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare recipient text; batch jsonb;
begin
 if delivered is not null then
  update udtl_xp.owner_alerts set sent_at=now() where id=any(delivered) and sent_at is null;
  return '{}'::jsonb;
 end if;
 if topic is not null then
  insert into udtl_xp.owner_alerts(kind,ticket) values(topic,event_id) on conflict do nothing;
 end if;
 select t.telegram_user_id::text into recipient from udtl_xp.cover_owner o
 join public.telegram_accounts t on t.user_id=o.account where udtl_xp.is_cover_owner(o.account);
 if recipient is null then return '{}'::jsonb; end if;
 with due as (select id from udtl_xp.owner_alerts where sent_at is null and attempts<5 and next_try<=now()
   order by next_try limit 8 for update skip locked),
 claimed as (update udtl_xp.owner_alerts a set attempts=attempts+1,
   next_try=now()+interval '1 minute'*(1<<attempts) from due where a.id=due.id returning a.id,a.kind)
 select jsonb_agg(claimed) into batch from claimed;
 return jsonb_build_object('chat',recipient,'items',coalesce(batch,'[]'::jsonb));
end $$;
revoke all on function public.udtl_owner_alert(text,text,uuid[]) from public,anon,authenticated;
grant execute on function public.udtl_owner_alert(text,text,uuid[]) to service_role;
-- A repeated upload returns pending without making another event. Direct publication is silent.
create or replace function udtl_xp.alert_photo() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if not udtl_xp.is_cover_owner(new.account) and exists(select from udtl_xp.cover_requests where id=new.id) then
  insert into udtl_xp.owner_alerts(kind,ticket) values('photo',new.id::text) on conflict do nothing;
 end if;
 return null;
end $$;
revoke all on function udtl_xp.alert_photo() from public,anon,authenticated;
drop trigger if exists photo_submitted on udtl_xp.cover_requests;
create constraint trigger photo_submitted after insert on udtl_xp.cover_requests deferrable initially deferred
 for each row execute function udtl_xp.alert_photo();
notify pgrst,'reload schema';
commit;
