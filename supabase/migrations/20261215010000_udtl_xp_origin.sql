-- Apply after 20261215000000_udtl_experience.sql. No historical writes.
begin;
set local lock_timeout='4s';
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
notify pgrst,'reload schema';
commit;
