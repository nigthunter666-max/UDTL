-- Additive rollout. Leave the existing catalogue API, grants and data intact.
begin;
set local lock_timeout='4s';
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
notify pgrst,'reload schema';
commit;
