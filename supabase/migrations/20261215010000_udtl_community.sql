-- Additive. Existing ratings, friendships, XP and authentication are untouched.
begin;
set local lock_timeout='4s';
create table if not exists udtl_social.saved_items(
 account uuid not null references auth.users(id) on delete cascade,
 list_name text not null check(list_name in ('favorites','wishlist')),
 item text not null check(length(item) between 3 and 220),
 saved boolean not null,
 revision bigint generated always as identity,
 primary key(account,list_name,item)
);
create table if not exists udtl_social.cup_views(
 account uuid not null references auth.users(id) on delete cascade,
 lvl smallint not null check(lvl between 1 and 10),
 stage smallint not null check(stage between 1 and 3),
 primary key(account,lvl)
);
create table if not exists udtl_social.category_requests(
 id uuid primary key default gen_random_uuid(),
 proposer uuid references auth.users(id) on delete set null,
 name text not null check(length(name) between 2 and 32),
 normalized text not null,
 section smallint not null check(section between 0 and 5),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created timestamptz not null default now(),
 reviewed timestamptz
);
create unique index if not exists category_open on udtl_social.category_requests(normalized) where status<>'rejected';
create index if not exists category_by_account on udtl_social.category_requests(proposer,created);
create index if not exists udtl_member_photos on udtl_social.members using gin(photos);
alter table udtl_social.saved_items enable row level security;
alter table udtl_social.cup_views enable row level security;
alter table udtl_social.category_requests enable row level security;
revoke all on udtl_social.saved_items,udtl_social.cup_views,udtl_social.category_requests from public,anon,authenticated;

create or replace function public.udtl_community58(op text,args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 catalog jsonb;
 custom jsonb;
 answer jsonb;
 entry jsonb;
 photo text;
 contact text;
 title text;
 slug text;
 group_id int;
 builtins constant text[]:=array['вода','лимонады','газированныенапитки','соки','энергетики','квас','морсы','компоты','спортивныенапитки','чай','кофе','какао','цикорий','молоко','кисломолочныенапитки','растительныенапитки','смузи','молочныекоктейли','безалкогольныекоктейли','алкогольныекоктейли','пиво','безалкогольноепиво','вино','игристоевино','сидр','вермут','медовуха','саке','виски','водка','соджу','ром','джин','текила','коньяк','бренди','ликеры','настойки','газировка','soju'];
begin
 if actor is null or not exists(select from public.telegram_accounts where user_id=actor) then
  raise exception 'login_required';
 end if;
 if jsonb_typeof(args) is distinct from 'object' or octet_length(args::text)>180000 then
  raise exception 'invalid_input';
 end if;
 if op='author' then
  photo:=args->>'photo';
  if length(photo) is distinct from 36 then return '{"error":"unknown"}'; end if;
  -- Resolve only photos actually visible to this caller. Reject shared or stale links.
  update udtl_social.members set quota_date=current_date,
   lookups=case when quota_date=current_date then lookups+1 else 1 end,
   sent=case when quota_date=current_date then sent else 0 end
   where account=actor and (quota_date<>current_date or lookups<200);
  if not found then return '{"error":"limit"}'; end if;
  catalog:=public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
  if not exists(select from jsonb_array_elements(catalog->'entries20') r
      where r->>'image'=photo having count(distinct r->>'author')=1
      and bool_and(coalesce(r->>'author','self')<>'self')) then return '{"error":"unknown"}'; end if;
  select min(m.code) into contact from udtl_social.members m
   where m.photos @> array[photo] and m.nickname is not null and
     exists(select from public.telegram_accounts t where t.user_id=m.account)
   having count(*)=1 and bool_and(m.account<>actor);
  if contact is null then return '{"error":"unknown"}'; end if;
  return public.udtl_social35('view',contact);
 elsif op='feed' then
  -- Same permission as a friend profile. No avatars, pending requests or private lists.
  select coalesce(jsonb_agg(jsonb_build_object('id',m.code,'name',m.nickname,'photos',m.photos)),'[]')
   into answer from udtl_social.connections c
    join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
    join public.telegram_accounts t on t.user_id=m.account
   where c.accepted and actor in (c.sender,c.recipient);
  return jsonb_build_object('friends',answer);
 end if;

 if op in ('queue','approve','reject') then
  catalog:=public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
  if catalog->'mod' is distinct from 'true'::jsonb then return '{"error":"forbidden"}'; end if;
  if op<>'queue' then
   update udtl_social.category_requests set status=case when op='approve' then 'approved' else 'rejected' end,
    reviewed=now() where id=(args->>'id')::uuid and status='pending';
   if not found then return '{"error":"changed"}'; end if;
  end if;
 elsif op='suggest' then
  title:=trim(regexp_replace(args->>'name',' +',' ','g'));
  slug:=regexp_replace(replace(lower(title),'ё','е'),'[^а-яa-z0-9]','','g');
  group_id:=(args->>'section')::int;
  if title is null or length(title)>32 or title !~ '^[а-яА-ЯёЁa-zA-Z0-9][а-яА-ЯёЁa-zA-Z0-9 -]*[а-яА-ЯёЁa-zA-Z0-9]$'
     or length(slug)<2 or group_id is null or group_id not between 0 and 5 then return '{"error":"invalid"}'; end if;
  if slug=any(builtins) then return '{"error":"duplicate"}'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,580));
  if (select count(*) from udtl_social.category_requests where proposer=actor and created>now()-interval '24 hours')>=5 then
   return '{"error":"limit"}';
  end if;
  insert into udtl_social.category_requests(proposer,name,normalized,section)
    values(actor,title,slug,group_id) on conflict do nothing;
  if not found then return '{"error":"duplicate"}'; end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('name',name,'section',section) order by name),'[]')
  into custom from udtl_social.category_requests where status='approved';
 if op='categories' then return jsonb_build_object('categories',custom); end if;
 if op in ('queue','approve','reject','suggest','mine') then
  select coalesce(jsonb_agg(to_jsonb(s) order by s.created desc),'[]') into answer from
   (select id,name,section,status,created from udtl_social.category_requests
    where case when op in ('queue','approve','reject') then status='pending' else proposer=actor end
    order by created desc limit 100) s;
  return jsonb_build_object('categories',custom,'requests',answer);
 end if;
 if op is distinct from 'sync' then raise exception 'invalid_operation'; end if;
 -- Never replay a local outbox under a newly signed-in account.
 if args->>'account' is distinct from actor::text then raise exception 'wrong_account'; end if;
 if jsonb_array_length(args->'changes')>200 or jsonb_array_length(args->'views')>10 then raise exception 'invalid_input'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,581));
 for entry in select value from jsonb_array_elements(args->'changes') loop
  if position(':' in entry->>'id')<2 or jsonb_typeof(entry->'saved') is distinct from 'boolean' then
   raise exception 'invalid_item';
  end if;
  -- Revision zero is a one-time import. A deletion stays in the account so that
  -- importing an older device cannot resurrect it. Replaying a write is harmless.
  insert into udtl_social.saved_items as s(account,list_name,item,saved)
   values(actor,entry->>'list',entry->>'id',(entry->>'saved')::boolean)
   on conflict(account,list_name,item) do update set saved=excluded.saved,revision=default
    where s.revision=(entry->>'rev')::bigint and s.saved<>excluded.saved;
 end loop;
 for entry in select value from jsonb_array_elements(args->'views') loop
  insert into udtl_social.cup_views as v(account,lvl,stage)
   values(actor,(entry->>'level')::smallint,(entry->>'stage')::smallint)
   on conflict(account,lvl) do update set stage=excluded.stage where v.stage<excluded.stage;
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('list',list_name,'id',item,'saved',saved,'rev',revision)
      order by revision desc),'[]') into answer from udtl_social.saved_items where account=actor;
 return jsonb_build_object('categories',custom,'items',answer,'views',
   coalesce((select jsonb_object_agg(lvl,stage) from udtl_social.cup_views where account=actor),'{}'::jsonb));
end $$;
revoke all on function public.udtl_community58(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_community58(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
