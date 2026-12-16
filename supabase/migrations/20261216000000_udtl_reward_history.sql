-- After delete_review and taste. Keep validated catalogue writes and the
-- existing removal transaction private behind their original public RPCs.
begin;
set local lock_timeout='4s';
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
notify pgrst,'reload schema';
commit;
