-- The approved package already lives in Storage. Its verified digest serves as
-- the photo receipt, without duplicating media or changing the cover reader.
begin;
set local lock_timeout='4s';
alter table udtl_xp.catalogue_photos
 add column if not exists product_digest bytea,
 alter column jpeg drop not null;
alter table udtl_xp.catalogue_photos drop constraint if exists catalogue_photo_source;
alter table udtl_xp.catalogue_photos add constraint catalogue_photo_source check (
 (jpeg is not null and product_digest is null) or
 (jpeg is null and product_digest is not null and octet_length(product_digest)=32)
);
-- One award per GTIN (existing PK) and one per image across both sources.
create unique index if not exists catalogue_photo_receipt
 on udtl_xp.catalogue_photos((coalesce(digest,product_digest)));

-- A package and its review are accepted in one transaction. If the rating
-- fails, both the photo receipt and the XP must roll back with it.
create or replace function udtl_xp.credit_product_photo()
returns trigger language plpgsql security invoker set search_path='' as $$
declare author_id uuid;
begin
 select t.account into author_id from udtl_xp.tickets94 t
 where t.ticket=new.ticket and t.kind='product' and t.data->>'code'=new.code
   and t.data->>'sha'=new.sha and t.account is not null;
 if not found then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.code,853));
 perform pg_advisory_xact_lock(hashtextextended(author_id::text,852));
 with credited as (
  insert into udtl_xp.catalogue_photos(account,code,product_digest)
  values(author_id,new.code,decode(new.sha,'hex'))
  on conflict do nothing returning account,award_id,created_at
 )
 insert into udtl_xp.bonuses(account,award_id,points,awarded_at)
 select account,award_id,50,created_at from credited;
 return null;
end $$;
revoke all on function udtl_xp.credit_product_photo() from public,anon,authenticated;
create or replace trigger product_photo_credit after insert on udtl_xp.catalogue_additions
 for each row execute function udtl_xp.credit_product_photo();

-- Restore only verifiable prior approvals. Keep the time of approval for
-- medal dates and leaderboards. Do not replay ratings, streaks or notices.
with credited as (
 insert into udtl_xp.catalogue_photos(account,code,product_digest,created_at)
 select t.account,p.code,decode(p.sha,'hex'),a.happened
 from udtl_xp.catalogue_additions p
 join udtl_xp.tickets94 t on t.ticket=p.ticket and t.kind='product' and t.resolved
   and t.data->>'code'=p.code and t.data->>'sha'=p.sha and t.account is not null
 join udtl_xp.activity a on a.unique_key='product:'||p.ticket and a.kind='product'
   and a.data->>'outcome'='approved' and a.data->>'code'=p.code
 order by a.happened,p.code
 on conflict do nothing returning account,award_id,created_at
)
insert into udtl_xp.bonuses(account,award_id,points,awarded_at)
select account,award_id,50,created_at from credited;

-- Only independent JPEG covers can be listed or replaced. Keep original
-- service-only access and reject repeated images before they enter the queue.
create or replace function public.udtl_published_covers(reviewer uuid, after_code text)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when udtl_xp.is_cover_owner(reviewer) then jsonb_build_object('items',coalesce(
   (select jsonb_agg(q order by q.code) from (
     select code,jpeg as image,encode(digest,'hex') as revision from udtl_xp.catalogue_photos
     where jpeg is not null and code>coalesce(after_code,'') order by code limit 7) q),'[]'::jsonb))
 else jsonb_build_object('error','forbidden') end
$$;
revoke all on function public.udtl_published_covers(uuid,text) from public,anon,authenticated;
grant execute on function public.udtl_published_covers(uuid,text) to service_role;

create or replace function public.udtl_replace_cover(actor uuid, gtin text, photo text, expected text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prev text; new_digest bytea:=sha256(decode(photo,'base64'));
begin
 if not udtl_xp.is_cover_owner(actor) then return jsonb_build_object('error','forbidden'); end if;
 perform pg_advisory_xact_lock(hashtextextended(gtin,853));
 select encode(digest,'hex') into prev from udtl_xp.catalogue_photos where code=gtin and jpeg is not null for update;
 if not found or prev is distinct from expected then return jsonb_build_object('error','changed'); end if;
 if prev=encode(new_digest,'hex') or exists(select from udtl_xp.cover_requests where digest=new_digest)
 then return jsonb_build_object('error','duplicate'); end if;
 update udtl_xp.catalogue_photos set jpeg=photo where code=gtin;
 return jsonb_build_object('status','replaced','image',photo,'revision',encode(new_digest,'hex'));
exception when unique_violation then return jsonb_build_object('error','duplicate');
end $$;
revoke all on function public.udtl_replace_cover(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.udtl_replace_cover(uuid,text,text,text) to service_role;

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
 if not found or exists(select from udtl_xp.catalogue_photos where coalesce(digest,product_digest)=sha256(decode(photo,'base64'))) then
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
notify pgrst,'reload schema';
commit;
