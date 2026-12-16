-- After udtl_xp_bonuses. Original reviews, codes, and their signed images stay intact.
begin;
set local lock_timeout='4s';
create table udtl_xp.catalogue_photos(
 code text primary key check(code ~ '^[0-9]{14}$'),
 jpeg text not null check(length(jpeg) between 128 and 145000 and left(jpeg,4)='/9j/'),
 digest bytea generated always as (sha256(decode(jpeg,'base64'))) stored unique,
 account uuid not null references auth.users(id) on delete cascade,
 award_id uuid not null default gen_random_uuid(),
 created_at timestamptz not null default now(),
 foreign key(account,award_id) references udtl_xp.bonuses(account,award_id) deferrable initially deferred
);
create index catalogue_photos_actor on udtl_xp.catalogue_photos(account,created_at);
alter table udtl_xp.catalogue_photos enable row level security;
revoke all on udtl_xp.catalogue_photos from public,anon,authenticated;

-- The Edge function authenticates the uploader, checks the seeded illustration
-- and decodes and re-encodes the JPEG. No client can call this writer directly.
create function public.udtl_accept_cover(actor uuid, gtin text, photo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare award uuid; winner text;
begin
 if not exists(select from public.telegram_accounts where user_id=actor) then raise exception 'account'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,852));
 insert into udtl_xp.catalogue_photos(account,code,jpeg) values(actor,gtin,photo)
 on conflict do nothing returning award_id into award;
 if award is null then
   select jpeg into winner from udtl_xp.catalogue_photos where code=gtin;
   if winner is null then return jsonb_build_object('error','duplicate'); end if;
 else
   insert into udtl_xp.bonuses(account,award_id,points) values(actor,award,50);
   winner:=photo;
 end if;
 return jsonb_build_object('image',winner,'points',case when award is null then 0 else 50 end,
   'xpBonus',(select sum(points) from udtl_xp.bonuses where account=actor),
   'photoCount',(select count(*) from udtl_xp.catalogue_photos where account=actor));
end $$;
revoke all on function public.udtl_accept_cover(uuid,text,text) from public,anon,authenticated;
grant execute on function public.udtl_accept_cover(uuid,text,text) to service_role;

create function public.udtl_read_cover(gtin text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('image',(select jpeg from udtl_xp.catalogue_photos where code=gtin and auth.uid() is not null))
$$;
revoke all on function public.udtl_read_cover(text) from public,anon;
grant execute on function public.udtl_read_cover(text) to authenticated;
create or replace function udtl_xp.with_history(actor uuid, snapshot jsonb)
returns jsonb language sql stable set search_path='' as $$
  select snapshot||jsonb_build_object(
   'xpBonus',coalesce((select sum(points) from udtl_xp.bonuses where account=actor),0),
   'photoCount',(select count(*) from udtl_xp.catalogue_photos where account=actor),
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
notify pgrst,'reload schema';
commit;
