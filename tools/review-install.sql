-- UDTL. Первая установка. Сформировано командой node tools/review-install.cjs
-- Запускайте файл целиком. По умолчанию изменения будут отменены в конце проверки.
-- До включения убедитесь, что резервная копия базы восстанавливается.
-- Не запускайте поверх ранее установленных функций опыта или удаления.
begin;
set local lock_timeout='4s';
set local statement_timeout='30s';
set local search_path=pg_catalog;

do $check$
declare
  entries regclass := 'udtl_private.entries21'::regclass;
  replies regclass := 'udtl_private.comments26'::regclass;
  reactions regclass := 'udtl_private.reactions25'::regclass;
  source text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  if to_regnamespace('udtl_xp') is not null or to_regnamespace('udtl_removal') is not null
     or exists(select from pg_proc where pronamespace='public'::regnamespace
               and proname in ('udtl_delete_review','udtl_xp57')) then
    raise exception 'existing_installation_requires_review';
  end if;
  -- Resolve the signatures and dependencies without calling a production RPC.
  select lower(replace(prosrc,'"','')) into source from pg_proc
    where oid=to_regprocedure('public.udtl_tiers21(text,jsonb)')
    and proargnames[1]='op' and proargnames[2]='args'
    and prorettype in ('json'::regtype,'jsonb'::regtype);
  if source is null or strpos(source,'entries21')=0 or strpos(source,'entries20')=0
     or not exists(select from pg_proc where pronamespace='public'::regnamespace
       and proname='udtl_discuss26' and lower(prosrc) like '%entries21%'
       and lower(prosrc) like '%comments26%' and lower(prosrc) like '%reactions25%') then
    raise exception 'check_catalogue_and_discussion_contract';
  end if;
  -- The photo handle must be the entry UUID, never its JPEG. Accept a
  -- JSON object member or a SELECT alias. Unfamiliar expressions need review.
  if source !~ $rx$'image'[[:space:]]*,[[:space:]]*[(]*([a-z0-9_]+[.])?id([[:space:]]|[,):])$rx$
     and source !~ $rx$([.[:space:],])id(::text)?[[:space:]]+(as[[:space:]]+)?image([[:space:]]|[,)]|$)$rx$ then
    raise exception 'check_entries20_image_mapping';
  end if;
  if to_regprocedure('auth.uid()') is null
     or to_regclass('udtl_social.connections') is null or to_regclass('udtl_social.members') is null
     or to_regclass('public.telegram_accounts') is null then
    raise exception 'missing_auth_or_social_tables';
  end if;
  if exists(select from (values
      ('public.telegram_accounts'::regclass,'user_id','uuid'::regtype),
      ('udtl_social.connections','sender','uuid'),('udtl_social.connections','recipient','uuid'),
      ('udtl_social.connections','accepted','boolean'),('udtl_social.members','account','uuid'),
      ('udtl_social.members','photos','text[]')
    ) v(tbl,col,typ) where not exists(select from pg_attribute where attrelid=v.tbl
       and attname=v.col and atttypid=v.typ and not attisdropped)) then
    raise exception 'check_account_and_social_columns';
  end if;
  perform uid,id,title,cat,grade,body,stamp,jpeg from udtl_private.entries21 limit 0;
  if exists(select from (values (entries,'uid'),(entries,'id'),(replies,'entry_id'),(reactions,'entry_id')) v(tbl,col)
      where not exists(select from pg_attribute where attrelid=v.tbl and attname=v.col
                       and atttypid='uuid'::regtype and not attisdropped))
     or not exists(select from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid
       where c.conrelid=entries and c.contype='p' and a.attname='id' and c.conkey=array[a.attnum]) then
    raise exception 'unexpected_entry_key';
  end if;
  if exists(select from pg_trigger where tgrelid in (entries,replies,reactions) and not tgisinternal)
     or exists(select from pg_class where oid in (entries,replies,reactions)
               and (relkind<>'r' or relhassubclass or relhasrules)) then
    raise exception 'check_review_triggers_and_rules';
  end if;
  -- Require exactly the two validated incoming cascades from the supplied schema.
  -- bind_storage also checks the column pairs against the parent primary key.
  if (select count(*) from pg_constraint where contype='f'
      and confrelid in (entries,replies,reactions))<>2
     or exists(select from pg_constraint where contype='f' and confrelid=entries
              and (confdeltype<>'c' or not convalidated)) then
    raise exception 'check_incoming_review_references';
  end if;
end $check$;

-- 20261215000000_udtl_experience
create schema if not exists udtl_xp;
revoke all on schema udtl_xp from public, anon, authenticated;

-- One row per participant and drink, independent of photo replacements.
-- No counters, points, client dates, friend IDs or review text are accepted.
create table if not exists udtl_xp.ratings (
  account uuid not null references auth.users(id) on delete cascade,
  category text not null,
  drink text not null,
  photo_id text not null,
  first_ms bigint,
  own_photo boolean not null,
  added boolean not null,
  shared boolean not null,
  primary key(account,category,drink)
);
create index if not exists udtl_xp_photo on udtl_xp.ratings(photo_id);
alter table udtl_xp.ratings enable row level security;
revoke all on udtl_xp.ratings from public,anon,authenticated;

-- Same whole-name aliases as drinkId(). Custom moderation links are
-- applied to the final set of current ratings by boards() in the app.
create or replace function udtl_xp.drink_id(cat text, name text) returns text
language sql immutable strict set search_path='' as $$
  with normalized as (
    select regexp_replace(replace(lower(name),'ё','е'),'[^а-яa-z0-9]+','','g') id
  )
  select case
   when cat='Энергетики' then case
    when id in ('adrenalinerush','adrenalinrush','адреналинраш','адреналинrush','adrenalineраш','адреналин','adrenaline','adrenalin') then 'adrenalinerush'
    when id in ('редбулл','редбул') then 'redbull'
    when id='берн' then 'burn'
    when id='монстрэнерджи' then 'monsterenergy'
    else id end
   when cat='Лимонады' then case id
    when 'кокакола' then 'cocacola' when 'пепси' then 'pepsi'
    when 'спрайт' then 'sprite' when 'фанта' then 'fanta' else id end
   else id end from normalized
$$;
revoke all on function udtl_xp.drink_id(text,text) from public,anon,authenticated;

create or replace function public.udtl_xp57(op text, args jsonb default '{}', catalog_photo boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  cat text:=args->>'cat';
  key_name text:=udtl_xp.drink_id(cat,args->>'name');
  snapshot jsonb;
  same_drink jsonb;
  saved text;
  is_new boolean;
  own boolean;
  together boolean;
  enriched jsonb;
begin
  if actor is null or not exists(select from public.telegram_accounts where user_id=actor) then
    raise exception 'login_required';
  end if;
  if op is null or op not in ('get','save','hide','profile') then raise exception 'invalid_operation'; end if;
  if op='save' then
    if coalesce(key_name,'')='' or coalesce(cat,'')='' then raise exception 'invalid_drink'; end if;
    -- Serialize simultaneous first additions, including aliases.
    perform pg_advisory_xact_lock(hashtextextended(cat||':'||key_name,57));
    snapshot:=public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
    if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then raise exception 'invalid_catalogue'; end if;
    select coalesce(jsonb_agg(r),'[]') into same_drink
      from jsonb_array_elements(snapshot->'entries20') r
      where r->>'cat'=cat and udtl_xp.drink_id(cat,r->>'name')=key_name;
    is_new:=not exists(select from jsonb_array_elements(same_drink) r where r->>'author'='self');
    own:=catalog_photo is false and coalesce(args->>'image','') like '/9j/%';
    -- Copies created by the old API have different image IDs but the same JPEG.
    if own and exists (
      select from jsonb_array_elements(same_drink) r
      where r->>'author'<>'self' and length(r->>'image')=36 and
       regexp_replace(public.udtl_tiers21(op=>'photo',args=>jsonb_build_object('id',r->>'image'))::jsonb #>> '{}','[[:space:]]','','g')
          =regexp_replace(args->>'image','[[:space:]]','','g')
    ) then own:=false; end if;
    together:=is_new and exists(
      select from udtl_social.connections c
      join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
      join jsonb_array_elements(same_drink) r on r->>'image'=any(m.photos)
      where c.accepted and actor in (c.sender,c.recipient) and r->>'author'<>'self'
    );
  end if;
  -- The only write to the catalogue. Both saves commit or roll back together.
  snapshot:=public.udtl_tiers21(op=>op,args=>args)::jsonb;
  if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then raise exception 'invalid_catalogue'; end if;
  if op='save' then
    select r->>'image' into saved from jsonb_array_elements(snapshot->'entries20') r
      where r->>'author'='self' and r->>'cat'=cat and r->>'name'=args->>'name'
        and r->>'grade'=args->>'grade' and coalesce(r->>'body','')=coalesce(args->>'body','')
      limit 1;
    if saved is null then raise exception 'unconfirmed'; end if;
    insert into udtl_xp.ratings as x(account,category,drink,photo_id,first_ms,own_photo,added,shared)
      values(actor,cat,key_name,saved,case when is_new then floor(extract(epoch from clock_timestamp())*1000)::bigint end,
        own,jsonb_array_length(same_drink)=0,together)
      on conflict(account,category,drink) do update set
        photo_id=excluded.photo_id,
        own_photo=case when args->>'image' is null then x.own_photo else excluded.own_photo end;
  end if;
  -- Only visible rows, no identities. Reveal activity flags to self and
  -- confirmed friends, never to strangers or pending requests.
  with visible as (
    select actor as id union all
    select case when sender=actor then recipient else sender end from udtl_social.connections
    where accepted and actor in (sender,recipient)
  )
  select coalesce(jsonb_agg(
    (r-'xpMeta') || case when x.account is null then '{}'::jsonb else
      jsonb_build_object('xpMeta',jsonb_build_object('first',x.first_ms,'own',x.own_photo,
        'added',x.added,'shared',x.shared)) end order by n),'[]')
    into enriched
    from jsonb_array_elements(snapshot->'entries20') with ordinality as e(r,n)
    left join udtl_xp.ratings x on x.photo_id=r->>'image' and x.category=r->>'cat'
      and x.drink=udtl_xp.drink_id(r->>'cat',r->>'name') and x.account in (select id from visible)
      and (x.account=actor)=(r->>'author'='self');
  return snapshot||jsonb_build_object('entries20',enriched,'xpNow',floor(extract(epoch from clock_timestamp())*1000)::bigint);
end $$;
revoke all on function public.udtl_xp57(text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.udtl_xp57(text,jsonb,boolean) to authenticated;

-- 20261215010000_udtl_xp_origin
-- Only for records already in the catalogue before their first XP-aware save.
-- Keep it separate from first_ms to avoid retroactive daily and streak bonuses.
alter table udtl_xp.ratings add column if not exists original_at text;

create or replace function public.udtl_xp57(op text, args jsonb default '{}', catalog_photo boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  cat text:=args->>'cat';
  key_name text:=udtl_xp.drink_id(cat,args->>'name');
  snapshot jsonb;
  same_drink jsonb;
  saved text;
  is_new boolean;
  original_at text;
  own boolean;
  together boolean;
  enriched jsonb;
begin
  if actor is null or not exists(select from public.telegram_accounts where user_id=actor) then
    raise exception 'login_required';
  end if;
  if op is null or op not in ('get','save','hide','profile') then raise exception 'invalid_operation'; end if;
  if op='save' then
    if coalesce(key_name,'')='' or coalesce(cat,'')='' then raise exception 'invalid_drink'; end if;
    -- Serialize simultaneous first additions, including aliases.
    perform pg_advisory_xact_lock(hashtextextended(cat||':'||key_name,57));
    snapshot:=public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
    if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then raise exception 'invalid_catalogue'; end if;
    select coalesce(jsonb_agg(r),'[]') into same_drink
      from jsonb_array_elements(snapshot->'entries20') r
      where r->>'cat'=cat and udtl_xp.drink_id(cat,r->>'name')=key_name;
    -- Preserve the last known catalogue date BEFORE the first tracked edit.
    -- A pre-existing rating is never a new calendar event. If several aliases
    -- are present there is no unambiguous original date, so don't invent one.
    select count(*)=0, case when count(*)=1 then min(r->>'at') end
      into is_new, original_at from jsonb_array_elements(same_drink) r where r->>'author'='self';
    own:=catalog_photo is false and coalesce(args->>'image','') like '/9j/%';
    -- Copies created by the old API have different image IDs but the same JPEG.
    if own and exists (
      select from jsonb_array_elements(same_drink) r
      where r->>'author'<>'self' and length(r->>'image')=36 and
       regexp_replace(public.udtl_tiers21(op=>'photo',args=>jsonb_build_object('id',r->>'image'))::jsonb #>> '{}','[[:space:]]','','g')
          =regexp_replace(args->>'image','[[:space:]]','','g')
    ) then own:=false; end if;
    together:=is_new and exists(
      select from udtl_social.connections c
      join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
      join jsonb_array_elements(same_drink) r on r->>'image'=any(m.photos)
      where c.accepted and actor in (c.sender,c.recipient) and r->>'author'<>'self'
    );
  end if;
  -- The only write to the catalogue. Both saves commit or roll back together.
  snapshot:=public.udtl_tiers21(op=>op,args=>args)::jsonb;
  if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then raise exception 'invalid_catalogue'; end if;
  if op='save' then
    select r->>'image' into saved from jsonb_array_elements(snapshot->'entries20') r
      where r->>'author'='self' and r->>'cat'=cat and r->>'name'=args->>'name'
        and r->>'grade'=args->>'grade' and coalesce(r->>'body','')=coalesce(args->>'body','')
      limit 1;
    if saved is null then raise exception 'unconfirmed'; end if;
    insert into udtl_xp.ratings as x(account,category,drink,photo_id,first_ms,original_at,own_photo,added,shared)
      values(actor,cat,key_name,saved,case when is_new then floor(extract(epoch from clock_timestamp())*1000)::bigint end,
        original_at,own,jsonb_array_length(same_drink)=0,together)
      on conflict(account,category,drink) do update set
        photo_id=excluded.photo_id,
        own_photo=case when args->>'image' is null then x.own_photo else excluded.own_photo end;
  end if;
  -- Only visible rows, no identities. Reveal activity flags to self and
  -- confirmed friends, never to strangers or pending requests.
  with visible as (
    select actor as id union all
    select case when sender=actor then recipient else sender end from udtl_social.connections
    where accepted and actor in (sender,recipient)
  )
  select coalesce(jsonb_agg(
    (r-'xpMeta') || case when x.account is null then '{}'::jsonb else
      jsonb_build_object('xpMeta',jsonb_build_object('first',x.first_ms,'own',x.own_photo,
        'added',x.added,'shared',x.shared) ||
        case when x.original_at is null then '{}'::jsonb else jsonb_build_object('originalAt',x.original_at) end)
      end order by n),'[]')
    into enriched
    from jsonb_array_elements(snapshot->'entries20') with ordinality as e(r,n)
    left join udtl_xp.ratings x on x.photo_id=r->>'image' and x.category=r->>'cat'
      and x.drink=udtl_xp.drink_id(r->>'cat',r->>'name') and x.account in (select id from visible)
      and (x.account=actor)=(r->>'author'='self');
  return snapshot||jsonb_build_object('entries20',enriched,'xpNow',floor(extract(epoch from clock_timestamp())*1000)::bigint);
end $$;
revoke all on function public.udtl_xp57(text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.udtl_xp57(text,jsonb,boolean) to authenticated;

-- 20261215180000_udtl_delete_review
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

-- 20261215190000_udtl_taste
alter table udtl_xp.ratings add column if not exists taste jsonb;

create or replace function public.udtl_xp57(op text, args jsonb default '{}', catalog_photo boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  cat text:=args->>'cat';
  key_name text:=udtl_xp.drink_id(cat,args->>'name');
  snapshot jsonb;
  same_drink jsonb;
  saved text;
  is_new boolean;
  original_at text;
  own boolean;
  together boolean;
  enriched jsonb;
  scores jsonb:=args->'taste';
  barcode text:=args->>'code';
begin
  if actor is null or not exists(select from public.telegram_accounts where user_id=actor) then
    raise exception 'login_required';
  end if;
  if op is null or op not in ('get','save','hide','profile') then raise exception 'invalid_operation'; end if;
  if op='save' then
    if coalesce(key_name,'')='' or coalesce(cat,'')='' then raise exception 'invalid_drink'; end if;
    if jsonb_typeof(scores) is distinct from 'object' then raise exception 'invalid_taste'; end if;
    if not (scores ?& array['sweetness','acidity','intensity','finish'])
       or (scores - array['sweetness','acidity','intensity','finish']) <> '{}'::jsonb
       or exists(select from jsonb_each(scores) t where t.value not in
         ('1'::jsonb,'2'::jsonb,'3'::jsonb,'4'::jsonb,'5'::jsonb)) then
      raise exception 'invalid_taste';
    end if;
    -- Serialize simultaneous first additions, including aliases.
    perform pg_advisory_xact_lock(hashtextextended(cat||':'||key_name,57));
    snapshot:=public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
    if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then raise exception 'invalid_catalogue'; end if;
    select coalesce(jsonb_agg(r),'[]') into same_drink
      from jsonb_array_elements(snapshot->'entries20') r
      where r->>'cat'=cat and udtl_xp.drink_id(cat,r->>'name')=key_name;
    -- Preserve the last known catalogue date BEFORE the first tracked edit.
    -- A pre-existing rating is never a new calendar event. If several aliases
    -- are present there is no unambiguous original date, so don't invent one.
    select count(*)=0, case when count(*)=1 then min(r->>'at') end
      into is_new, original_at from jsonb_array_elements(same_drink) r where r->>'author'='self';
    -- The scanner resolves the product against the registry before submission.
    -- Require a valid GTIN on first save, even for an existing shared card.
    if is_new then
      if jsonb_typeof(args->'code') is distinct from 'string' or
        barcode !~ '^([0-9]{8}|[0-9]{12,14})$' or barcode ~ '^0+$' then
        raise exception 'scan_required';
      end if;
      if (select sum(substr(reverse(barcode),i,1)::int * case when i%2=0 then 3 else 1 end)
          from generate_series(1,length(barcode)) i)%10<>0 then raise exception 'scan_required'; end if;
    end if;
    own:=catalog_photo is false and coalesce(args->>'image','') like '/9j/%';
    -- Copies created by the old API have different image IDs but the same JPEG.
    if own and exists (
      select from jsonb_array_elements(same_drink) r
      where r->>'author'<>'self' and length(r->>'image')=36 and
       regexp_replace(public.udtl_tiers21(op=>'photo',args=>jsonb_build_object('id',r->>'image'))::jsonb #>> '{}','[[:space:]]','','g')
          =regexp_replace(args->>'image','[[:space:]]','','g')
    ) then own:=false; end if;
    together:=is_new and exists(
      select from udtl_social.connections c
      join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
      join jsonb_array_elements(same_drink) r on r->>'image'=any(m.photos)
      where c.accepted and actor in (c.sender,c.recipient) and r->>'author'<>'self'
    );
  end if;
  -- Keep taste and the scanned code out of the legacy RPC. Never publish a
  -- code in entries20 or embed scores in the user's free text.
  if op='save' then args:=args-'taste'-'code'; end if;
  -- The only write to the catalogue. Both saves commit or roll back together.
  snapshot:=public.udtl_tiers21(op=>op,args=>args)::jsonb;
  if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then raise exception 'invalid_catalogue'; end if;
  if op='save' then
    select r->>'image' into saved from jsonb_array_elements(snapshot->'entries20') r
      where r->>'author'='self' and r->>'cat'=cat and r->>'name'=args->>'name'
        and r->>'grade'=args->>'grade' and coalesce(r->>'body','')=coalesce(args->>'body','')
      limit 1;
    if saved is null then raise exception 'unconfirmed'; end if;
    insert into udtl_xp.ratings as x(account,category,drink,photo_id,first_ms,original_at,own_photo,added,shared,taste)
      values(actor,cat,key_name,saved,case when is_new then floor(extract(epoch from clock_timestamp())*1000)::bigint end,
        original_at,own,jsonb_array_length(same_drink)=0,together,scores)
      on conflict(account,category,drink) do update set
        photo_id=excluded.photo_id,taste=excluded.taste,
        own_photo=case when args->>'image' is null then x.own_photo else excluded.own_photo end;
  end if;
  -- Only visible rows, no identities. Reveal activity flags to self and
  -- confirmed friends, never to strangers or pending requests.
  with visible as (
    select actor as id union all
    select case when sender=actor then recipient else sender end from udtl_social.connections
    where accepted and actor in (sender,recipient)
  )
  select coalesce(jsonb_agg(
    (r-'xpMeta'-'taste') ||
      case when x.taste is null then '{}'::jsonb else jsonb_build_object('taste',x.taste) end ||
      case when x.account is null or x.account not in (select id from visible) then '{}'::jsonb else
      jsonb_build_object('xpMeta',jsonb_build_object('first',x.first_ms,'own',x.own_photo,
        'added',x.added,'shared',x.shared) ||
        case when x.original_at is null then '{}'::jsonb else jsonb_build_object('originalAt',x.original_at) end)
      end order by n),'[]')
    into enriched
    from jsonb_array_elements(snapshot->'entries20') with ordinality as e(r,n)
    left join udtl_xp.ratings x on x.photo_id=r->>'image' and x.category=r->>'cat'
      and x.drink=udtl_xp.drink_id(r->>'cat',r->>'name')
      and (x.account=actor)=(r->>'author'='self');
  return snapshot||jsonb_build_object('entries20',enriched,'tasteVersion',1,
    'canDeleteReview',to_regprocedure('public.udtl_delete_review(jsonb)') is not null
      and to_regclass('udtl_removal.ratings') is not null
      and to_regclass('udtl_removal.comments') is not null
      and to_regclass('udtl_removal.reactions') is not null,
    'xpNow',floor(extract(epoch from clock_timestamp())*1000)::bigint);
end $$;
revoke all on function public.udtl_xp57(text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.udtl_xp57(text,jsonb,boolean) to authenticated;

-- 20261216000000_udtl_reward_history
create table if not exists udtl_xp.receipts(
  account uuid not null references auth.users(id) on delete cascade,
  category text not null,
  drink text not null,
  gtin text check(gtin ~ '^[0-9]{14}$'),
  -- NULL while active, {} for an alias already rewarded under another key.
  credit jsonb,
  primary key(account,category,drink),
  unique(account,gtin)
);
alter table udtl_xp.receipts enable row level security;
revoke all on udtl_xp.receipts from public,anon,authenticated;

do $$
begin
  if to_regprocedure('udtl_xp.udtl_xp57(text,jsonb,boolean)') is null then
    alter function public.udtl_xp57(text,jsonb,boolean) set schema udtl_xp;
  end if;
  if to_regprocedure('udtl_xp.udtl_delete_review(jsonb)') is null then
    alter function public.udtl_delete_review(jsonb) set schema udtl_xp;
  end if;
end $$;
revoke all on function udtl_xp.udtl_xp57(text,jsonb,boolean),udtl_xp.udtl_delete_review(jsonb)
  from public,anon,authenticated;

-- Persist only inputs to the XP calculation. No review text, votes,
-- discussion, photo, grade or taste data are copied into the receipt.
create or replace function udtl_xp.retain(actor uuid, r jsonb)
returns void language plpgsql set search_path='' as $$
declare
  body text:=trim(coalesce(r->>'body',''));
  target text;
  fact jsonb;
begin
  if r->>'author' is distinct from 'self' then raise exception 'changed_review'; end if;
  if body ~ '^По сравнению с «[^»]{1,100}»[[:space:]]+' and
     length(regexp_replace(regexp_replace(body,'^По сравнению с «[^»]{1,100}»[[:space:]]+',''),
       '[^[:alpha:]]','','g'))>=20 then
    target:=udtl_xp.drink_id(r->>'cat',substring(body from '^По сравнению с «([^»]{1,100})»'));
  end if;
  fact:=jsonb_strip_nulls(jsonb_build_object('cat',r->>'cat','name',r->>'name',
    'at',r->'at','reviewed',body<>'','comparisonId',target));
  -- Preserve an explicit null first time for pre-existing reviews.
  if r ? 'xpMeta' then fact:=fact||jsonb_build_object('xpMeta',r->'xpMeta'); end if;
  insert into udtl_xp.receipts as x(account,category,drink,credit)
    values(actor,r->>'cat',udtl_xp.drink_id(r->>'cat',r->>'name'),fact)
    on conflict(account,category,drink) do update set credit=excluded.credit where x.credit is null;
end $$;

create or replace function udtl_xp.with_history(actor uuid, snapshot jsonb)
returns jsonb language sql stable set search_path='' as $$
  select snapshot||jsonb_build_object(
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
revoke all on function udtl_xp.retain(uuid,jsonb),udtl_xp.with_history(uuid,jsonb)
  from public,anon,authenticated;

create or replace function public.udtl_xp57(op text, args jsonb default '{}', catalog_photo boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  cat text:=args->>'cat';
  key_name text:=udtl_xp.drink_id(cat,args->>'name');
  previous jsonb;
  snapshot jsonb;
  code text;
begin
  if op='save' then
    -- Serialize different spellings and simultaneous codes for one account.
    perform pg_advisory_xact_lock(hashtextextended(actor::text,74));
    select r into previous from jsonb_array_elements(
      udtl_xp.udtl_xp57('get')->'entries20') r
      where r->>'author'='self' and r->>'cat'=cat and udtl_xp.drink_id(cat,r->>'name')=key_name
      order by (r->>'name'=args->>'name') desc limit 1;
  end if;
  -- The original function enforces authentication, taste, mandatory GTIN and
  -- checksum. Never issue a receipt before a validated, confirmed save.
  snapshot:=udtl_xp.udtl_xp57(op,args,catalog_photo);
  if op='save' and previous is null then
    code:=lpad(args->>'code',14,'0');
    insert into udtl_xp.receipts(account,category,drink,gtin)
      values(actor,cat,key_name,code) on conflict do nothing;
    if not found then
      -- A renamed or moved card may resolve to another key for the same GTIN.
      -- A pre-migration deletion has only its original key until the next scan.
      if exists(select from udtl_xp.receipts where account=actor and gtin=code) then
        insert into udtl_xp.receipts(account,category,drink,credit)
          values(actor,cat,key_name,'{}') on conflict do nothing;
      else
        update udtl_xp.receipts set gtin=code where account=actor
          and category=cat and drink=key_name and gtin is null;
      end if;
    end if;
  elsif op='save' and trim(coalesce(previous->>'body',''))<>'' and trim(coalesce(args->>'body',''))='' then
    perform udtl_xp.retain(actor,previous);
  end if;
  return udtl_xp.with_history(actor,snapshot);
end $$;

create or replace function public.udtl_delete_review(args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  previous jsonb;
  snapshot jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(actor::text,74));
  select r into previous from jsonb_array_elements(udtl_xp.udtl_xp57('get')->'entries20') r
    where r->>'author'='self' and r->>'image'=args->>'image';
  -- The existing RPC locks and verifies the row and removes its discussion.
  -- If any step fails the entire transaction rolls back, including the credit.
  snapshot:=udtl_xp.udtl_delete_review(args);
  perform udtl_xp.retain(actor,previous);
  return udtl_xp.with_history(actor,snapshot);
end $$;
revoke all on function public.udtl_xp57(text,jsonb,boolean),public.udtl_delete_review(jsonb) from public,anon,authenticated;
grant execute on function public.udtl_xp57(text,jsonb,boolean),public.udtl_delete_review(jsonb) to authenticated;

-- 20261216093500_udtl_review_timestamp
set local search_path=pg_catalog;

-- The original public implementation was moved into udtl_xp by reward_history.
-- Compare JSONB values directly. An epoch in ms may round-trip through JS as
-- 123.456 instead of 123.456000. Keep every significant decimal and exact ISO text.
do $patch$
declare
  target regprocedure := 'udtl_xp.udtl_delete_review(jsonb)'::regprocedure;
  old_test constant text := $old$previous->>'at' is distinct from args->>'at'$old$;
  new_test constant text := $new$coalesce(previous->'at','null'::jsonb) is distinct from args->'at'$new$;
  original constant text := 'f580e74188153ff4f9fdbd7b7ce1311d';
  patched constant text := '0f1418800e468d837920768e57b9238c';
  fingerprint text;
  statement text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  if to_regprocedure('public.udtl_delete_review(jsonb)') is null
     or to_regclass('udtl_xp.receipts') is null then
    raise exception 'review_history_required';
  end if;
  -- Only rewrite the shipped body. Keep its ownership, grants and security settings.
  select md5(replace(p.prosrc,chr(13),'')),pg_get_functiondef(p.oid)
    into strict fingerprint,statement
    from pg_proc p where p.oid=target and p.prosecdef and p.proowner=current_user::regrole;
  if fingerprint=patched then return; end if;
  if fingerprint<>original or strpos(statement,old_test)=0 then
    raise exception 'unexpected_review_implementation';
  end if;
  execute replace(statement,old_test,new_test);
  if (select md5(replace(p.prosrc,chr(13),'')) from pg_proc p where p.oid=target)
     is distinct from patched then
    raise exception 'review_timestamp_update_failed';
  end if;
end $patch$;

-- 20261217020000_udtl_optional_taste
set local search_path=pg_catalog;
do $patch$
declare
  target regprocedure := 'udtl_xp.udtl_xp57(text,jsonb,boolean)'::regprocedure;
  original constant text := '708371bf64bbf2f9a96d4c3e07cea822';
  patched constant text := '01db15cfd50f63611b067c8974797a00';
  fingerprint text;
  statement text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  if to_regprocedure('public.udtl_xp57(text,jsonb,boolean)') is null
     or to_regclass('udtl_xp.receipts') is null then
    raise exception 'review_history_required';
  end if;
  -- Keep the private function's owner, security settings and grants. Refuse
  -- custom versions instead of overwriting unrelated changes to XP or scans.
  select md5(replace(p.prosrc,chr(13),'')),pg_get_functiondef(p.oid)
    into strict fingerprint,statement
    from pg_proc p where p.oid=target and p.prosecdef and p.proowner=current_user::regrole;
  if fingerprint=patched then return; end if;
  if fingerprint<>original then raise exception 'unexpected_rating_implementation'; end if;

  -- Missing key means no questionnaire. Explicit JSON null, incomplete
  -- objects and invalid values still fail the original validation.
  statement:=replace(statement,'if jsonb_typeof(scores) is distinct',
    'if scores is not null then
    if jsonb_typeof(scores) is distinct');
  statement:=replace(statement,'    -- Serialize simultaneous first additions',
    '    end if;
    -- Serialize simultaneous first additions');
  -- An edit preserves previous answers. A new review after deletion must
  -- never inherit answers from the removed review.
  statement:=replace(statement,'taste=excluded.taste,',
    'taste=case when is_new then excluded.taste else coalesce(excluded.taste,x.taste) end,');
  statement:=replace(statement,'''tasteVersion'',1,','''tasteVersion'',1,''tasteOptional'',true,');
  execute statement;
  if (select md5(replace(p.prosrc,chr(13),'')) from pg_proc p where p.oid=target)
     is distinct from patched then
    raise exception 'optional_taste_update_failed';
  end if;
end $patch$;

-- entries20.image and the discussion key both refer to entries21.id.
select udtl_removal.bind_storage(
  'udtl_private.entries21','uid','id','id',
  'udtl_private.comments26','entry_id','udtl_private.reactions25','entry_id'
);

do $verify$
declare
  deletion regprocedure := 'public.udtl_delete_review(jsonb)'::regprocedure;
  ratings regprocedure := 'public.udtl_xp57(text,jsonb,boolean)'::regprocedure;
begin
  if to_regclass('udtl_xp.receipts') is null
     or not has_function_privilege('authenticated',deletion,'execute')
     or not has_function_privilege('authenticated',ratings,'execute')
     or has_function_privilege('anon',deletion,'execute')
     or has_function_privilege('anon',ratings,'execute')
     or has_schema_privilege('authenticated','udtl_removal','usage')
     or has_schema_privilege('authenticated','udtl_xp','usage')
     or has_schema_privilege('anon','udtl_removal','usage')
     or has_schema_privilege('anon','udtl_xp','usage') then
    raise exception 'check_review_privileges';
  end if;
  perform account,photo,id from udtl_removal.ratings limit 0;
  perform rating from udtl_removal.comments limit 0;
  perform rating from udtl_removal.reactions limit 0;
end $verify$;
notify pgrst,'reload schema';

-- Проверка без сохранения изменений. После проверки резервной копии и
-- результата CHECK_OK для установки замените только следующую строку на COMMIT;
ROLLBACK;

select case when to_regprocedure('public.udtl_delete_review(jsonb)') is not null
  and to_regprocedure('public.udtl_xp57(text,jsonb,boolean)') is not null
  and to_regclass('udtl_xp.receipts') is not null
  then 'INSTALLED' else 'CHECK_OK' end as udtl_review_update;
