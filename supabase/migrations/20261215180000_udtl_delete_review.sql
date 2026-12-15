-- Additive, after udtl_xp57. The legacy catalogue/discussion DDL isn't in Git.
-- Bind the verified storage once as its owner (see RELEASE.md). Until then the
-- RPC fails closed. No client can supply a relation, author or moderator flag.
begin;
set local lock_timeout='4s';
create schema if not exists udtl_removal;
revoke all on schema udtl_removal from public,anon,authenticated;

-- Installation only. Resolve identifiers to ordinary updatable views once,
-- never run client-provided SQL in the SECURITY DEFINER function.
create or replace function udtl_removal.bind_storage(
  ratings regclass, owner_column name, photo_column name, rating_key name,
  comments regclass, comment_key name, reactions regclass, reaction_key name
) returns void language plpgsql security invoker set search_path='' as $$
declare
  link record;
begin
  if ratings=comments or ratings=reactions or comments=reactions then
    raise exception 'invalid_review_storage';
  end if;
  -- Do not let an unreviewed cascade modify another table (e.g. products).
  if exists (
    select from pg_catalog.pg_constraint c where c.contype='f'
      and c.confrelid in (ratings,comments,reactions) and c.confdeltype in ('c','n','d')
      and not (c.confrelid=ratings and c.conrelid in (comments,reactions))
  ) then raise exception 'unexpected_review_cascade'; end if;
  -- Require real, validated foreign keys. A concurrent comment cannot slip
  -- between removing the discussion and deleting its locked parent.
  for link in select * from (values (comments,comment_key),(reactions,reaction_key)) v(child,col)
  loop
    if not exists (
      select 1 from pg_catalog.pg_constraint c
      join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attname=link.col
      join pg_catalog.pg_attribute b on b.attrelid=c.confrelid and b.attname=rating_key
      where c.contype='f' and c.convalidated and c.conrelid=link.child and c.confrelid=ratings
        and c.conkey=array[a.attnum] and c.confkey=array[b.attnum]
    ) then raise exception 'missing_review_foreign_key'; end if;
  end loop;
  execute format('create or replace view udtl_removal.ratings as
    select %I as account, %I as photo, %I as id from %s',owner_column,photo_column,rating_key,ratings);
  execute format('create or replace view udtl_removal.comments as select %I as rating from %s',comment_key,comments);
  execute format('create or replace view udtl_removal.reactions as select %I as rating from %s',reaction_key,reactions);
  revoke all on all tables in schema udtl_removal from public,anon,authenticated;
end $$;
revoke all on function udtl_removal.bind_storage(regclass,name,name,name,regclass,name,regclass,name)
  from public,anon,authenticated;

create or replace function public.udtl_delete_review(args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  removed_photo text:=args->>'image';
  target record;
  snapshot jsonb;
  previous jsonb;
  affected integer;
begin
  if actor is null or not exists(select 1 from public.telegram_accounts where user_id=actor) then
    raise exception 'login_required';
  end if;
  if to_regclass('udtl_removal.ratings') is null or to_regclass('udtl_removal.comments') is null
    or to_regclass('udtl_removal.reactions') is null then raise exception 'review_storage_unavailable'; end if;
  if length(coalesce(removed_photo,''))<>36 or not (args ?& array['at','cat','name','grade','body']) then
    raise exception 'invalid_review';
  end if;
  -- Same ordering as udtl_xp57 when a first rating races the last deletion.
  perform pg_advisory_xact_lock(hashtextextended((args->>'cat')||':'||
    udtl_xp.drink_id(args->>'cat',args->>'name'),57));

  -- Never accept a raw voter ID. Check both the physical row and the caller's
  -- visible, unnormalised catalogue record (including legacy storage keys).
  begin
    select r.id into strict target from udtl_removal.ratings r
      where r.account=actor and r.photo::text=removed_photo for update;
    snapshot:=public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
    select r into strict previous from jsonb_array_elements(snapshot->'entries20') r
      where r->>'image'=removed_photo;
  exception when no_data_found or too_many_rows then
    raise exception 'changed_review';
  end;
  if previous->>'author' is distinct from 'self'
    or previous->>'cat' is distinct from args->>'cat'
    or previous->>'name' is distinct from args->>'name'
    or previous->>'grade' is distinct from args->>'grade'
    or previous->>'at' is distinct from args->>'at'
    or regexp_replace(coalesce(previous->>'body',''),'^[[:space:]]+|[[:space:]]+$','','g')
       is distinct from args->>'body' then raise exception 'changed_review'; end if;

  delete from udtl_removal.comments where rating=target.id;
  delete from udtl_removal.reactions where rating=target.id;
  delete from udtl_removal.ratings r where r.id=target.id and r.account=actor and r.photo::text=removed_photo;
  get diagnostics affected=row_count;
  if affected<>1 or exists(select from udtl_removal.comments where rating=target.id)
    or exists(select from udtl_removal.reactions where rating=target.id) then
    raise exception 'review_not_removed';
  end if;
  delete from udtl_xp.ratings x where x.account=actor and x.photo_id=removed_photo;
  update udtl_social.members set photos=array_remove(photos,removed_photo)
    where account=actor and removed_photo=any(photos);

  -- Registry objects and catalogue photos are independent of personal votes.
  snapshot:=public.udtl_xp57(op=>'get',args=>'{}')::jsonb;
  if jsonb_typeof(snapshot->'entries20') is distinct from 'array' or
    exists(select from jsonb_array_elements(snapshot->'entries20') r where r->>'image'=removed_photo) then
    raise exception 'review_not_removed';
  end if;
  return snapshot||jsonb_build_object('deleted',removed_photo);
end $$;
revoke all on function public.udtl_delete_review(jsonb) from public,anon,authenticated;
grant execute on function public.udtl_delete_review(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
