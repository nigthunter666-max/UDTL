-- Private submissions. Existing approved covers and XP receipts are untouched.
begin;
set local lock_timeout='4s';
-- Pin the sole existing moderator once. Later role changes cannot transfer ownership.
create table if not exists udtl_xp.cover_owner (
 singleton boolean primary key default true check(singleton),
 account uuid references auth.users(id) on delete set null
);
alter table udtl_xp.cover_owner enable row level security;
revoke all on udtl_xp.cover_owner from public,anon,authenticated;
do $$
declare owner_id uuid;
begin
 if not exists(select from udtl_xp.cover_owner) then
  select id into strict owner_id from udtl_private.moderators;
  if not exists(select from public.telegram_accounts where user_id=owner_id) then
   raise exception 'cover owner must have a linked account';
  end if;
  insert into udtl_xp.cover_owner(account) values(owner_id);
 end if;
end $$;
create or replace function udtl_xp.is_cover_owner(actor uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select from udtl_xp.cover_owner o join udtl_private.moderators m on m.id=o.account
               where o.account=actor)
$$;
revoke all on function udtl_xp.is_cover_owner(uuid) from public,anon,authenticated;

create table if not exists udtl_xp.cover_requests (
 id uuid primary key default gen_random_uuid(),
 code text not null check(code ~ '^[0-9]{14}$'),
 account uuid not null references auth.users(id) on delete cascade,
 jpeg text not null check(length(jpeg) between 128 and 145000 and left(jpeg,4)='/9j/'),
 digest bytea generated always as (sha256(decode(jpeg,'base64'))) stored unique,
 created_at timestamptz not null default now(),
 unique(code,account)
);
create index if not exists cover_requests_order on udtl_xp.cover_requests(created_at,id);
create index if not exists cover_requests_actor on udtl_xp.cover_requests(account);
alter table udtl_xp.cover_requests enable row level security;
revoke all on udtl_xp.cover_requests from public,anon,authenticated;

-- Both paths hold the same package and author locks. Only the first photo earns XP.
create or replace function udtl_xp.publish_cover(actor uuid, gtin text, photo text)
returns boolean language plpgsql set search_path='' as $$
declare award uuid;
begin
 insert into udtl_xp.catalogue_photos(account,code,jpeg) values(actor,gtin,photo)
 on conflict do nothing returning award_id into award;
 if award is null then return false; end if;
 insert into udtl_xp.bonuses(account,award_id,points) values(actor,award,50);
 delete from udtl_xp.cover_requests where code=gtin;
 return true;
end $$;
revoke all on function udtl_xp.publish_cover(uuid,text,text) from public,anon,authenticated;

create or replace function udtl_xp.cover_stats(actor uuid)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'coverOwner',udtl_xp.is_cover_owner(actor),
  'xpBonus',coalesce((select sum(points) from udtl_xp.bonuses where account=actor),0),
  'photoCount',(select count(*) from udtl_xp.catalogue_photos where account=actor))
$$;
revoke all on function udtl_xp.cover_stats(uuid) from public,anon,authenticated;

create or replace function udtl_xp.with_history(actor uuid, snapshot jsonb)
returns jsonb language sql stable set search_path='' as $$
  select snapshot||udtl_xp.cover_stats(actor)||jsonb_build_object(
   'xpHistory',coalesce((select jsonb_agg(credit order by category,drink)
      from udtl_xp.receipts where account=actor and credit is not null and credit<>'{}'::jsonb),'[]'::jsonb),
   'entries20',coalesce((select jsonb_agg(
     case when x.credit is null then r else r||jsonb_build_object('xpMeta',
      coalesce(r->'xpMeta','{}'::jsonb)||jsonb_build_object('repeat',true,'first',null,'originalAt',null)) end
      order by n)
     from jsonb_array_elements(snapshot->'entries20') with ordinality as e(r,n)
     left join udtl_xp.receipts x on r->>'author'='self' and x.account=actor
       and x.category=r->>'cat' and x.drink=udtl_xp.drink_id(r->>'cat',r->>'name')),'[]'::jsonb))
$$;
revoke all on function udtl_xp.with_history(uuid,jsonb) from public,anon,authenticated;

-- The Edge function authenticates the sender and re-encodes the photo.
create or replace function public.udtl_submit_cover(actor uuid, gtin text, photo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare direct boolean;
begin
 if not exists(select from public.telegram_accounts where user_id=actor) then raise exception 'account'; end if;
 perform pg_advisory_xact_lock(hashtextextended(gtin,853));
 perform pg_advisory_xact_lock(hashtextextended(actor::text,852));
 direct:=udtl_xp.is_cover_owner(actor);
 if direct and exists(select from udtl_xp.catalogue_photos where code=gtin and account=actor and jpeg=photo) then
  return udtl_xp.cover_stats(actor)||jsonb_build_object('status','published','image',photo,'points',0);
 end if;
 if exists(select from udtl_xp.catalogue_photos where code=gtin) then
  return jsonb_build_object('error','filled');
 end if;
 if exists(select from udtl_xp.cover_requests where code=gtin and account=actor) then
  return jsonb_build_object('status','pending');
 end if;
 if not direct and (select count(*) from udtl_xp.cover_requests where account=actor)>=5 then
  return jsonb_build_object('error','limit');
 end if;
 -- Reserve the digest against concurrent submissions. Direct photos never enter a visible queue.
 insert into udtl_xp.cover_requests(code,account,jpeg) values(gtin,actor,photo)
 on conflict do nothing;
 if not found or exists(select from udtl_xp.catalogue_photos where digest=sha256(decode(photo,'base64'))) then
  delete from udtl_xp.cover_requests where code=gtin and account=actor;
  return jsonb_build_object('error','duplicate');
 end if;
 if direct then
  if not udtl_xp.publish_cover(actor,gtin,photo) then raise exception 'cover conflict'; end if;
  return udtl_xp.cover_stats(actor)||jsonb_build_object('status','published','image',photo,'points',50);
 end if;
 return jsonb_build_object('status','pending');
end $$;
revoke all on function public.udtl_submit_cover(uuid,text,text) from public,anon,authenticated;
grant execute on function public.udtl_submit_cover(uuid,text,text) to service_role;

-- Older Edge deployments use exactly the same authorization and moderation policy.
create or replace function public.udtl_accept_cover(actor uuid, gtin text, photo text)
returns jsonb language sql security definer set search_path='' as $$
 select public.udtl_submit_cover(actor,gtin,photo)
$$;
revoke all on function public.udtl_accept_cover(uuid,text,text) from public,anon,authenticated;
grant execute on function public.udtl_accept_cover(uuid,text,text) to service_role;

-- Only the submitter can see the pending flag. Never expose a queued JPEG here.
create or replace function public.udtl_read_cover(gtin text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'image',(select jpeg from udtl_xp.catalogue_photos where code=gtin and auth.uid() is not null),
  'pending',exists(select from udtl_xp.cover_requests where code=gtin and account=auth.uid()))
$$;
revoke all on function public.udtl_read_cover(text) from public,anon;
grant execute on function public.udtl_read_cover(text) to authenticated;

-- Called only by drink-barcode after checking the moderator's JWT and current permissions.
create or replace function public.udtl_review_cover(reviewer uuid, decision text, request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item udtl_xp.cover_requests%rowtype;
begin
 if not udtl_xp.is_cover_owner(reviewer) then return jsonb_build_object('error','forbidden'); end if;
 if decision='queue' then
  return jsonb_build_object('items',coalesce((select jsonb_agg(q order by q.created_at,q.id) from
    (select id,code,jpeg as image,created_at from udtl_xp.cover_requests
     where account<>reviewer order by created_at,id limit 5) q),'[]'::jsonb));
 end if;
 if decision is null or decision not in ('approve','reject') then raise exception 'decision'; end if;
 select * into item from udtl_xp.cover_requests where id=request_id;
 if not found then return jsonb_build_object('error','changed'); end if;
 if item.account=reviewer then return jsonb_build_object('error','forbidden'); end if;
 -- All operations on a package take the same lock before locking rows.
 perform pg_advisory_xact_lock(hashtextextended(item.code,853));
 delete from udtl_xp.cover_requests where id=request_id returning * into item;
 if not found then return jsonb_build_object('error','changed'); end if;
 if decision='reject' then return jsonb_build_object('status','rejected'); end if;
 perform pg_advisory_xact_lock(hashtextextended(item.account::text,852));
 if not udtl_xp.publish_cover(item.account,item.code,item.jpeg) then return jsonb_build_object('error','changed'); end if;
 return jsonb_build_object('status','approved');
end $$;
revoke all on function public.udtl_review_cover(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.udtl_review_cover(uuid,text,uuid) to service_role;
notify pgrst,'reload schema';
commit;
