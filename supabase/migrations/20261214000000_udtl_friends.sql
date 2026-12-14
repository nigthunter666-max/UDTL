-- UDTL 0.35. Apply as the database owner. All identity and rating data comes
-- from the authenticated account and the existing, server-side catalogue.
begin;
set local lock_timeout = '4s';
create schema if not exists udtl_social;
revoke all on schema udtl_social from public, anon, authenticated;

create table if not exists udtl_social.members (
  account uuid primary key references auth.users(id) on delete cascade,
  code text unique not null check (code ~ '^[1-9][0-9]{8}$'),
  nickname text,
  avatar text,
  photos text[] not null default '{}',
  quota_date date not null default current_date,
  lookups int not null default 0,
  sent int not null default 0
);
create table if not exists udtl_social.connections (
  sender uuid not null references udtl_social.members(account) on delete cascade,
  recipient uuid not null references udtl_social.members(account) on delete cascade,
  ticket uuid primary key default gen_random_uuid(),
  accepted boolean not null default false,
  changed timestamptz not null default now(),
  check (sender <> recipient)
);
-- One edge in either direction, including concurrent and crossed requests.
create unique index if not exists udtl_one_pair on udtl_social.connections
  (least(sender,recipient), greatest(sender,recipient));
create index if not exists udtl_sent on udtl_social.connections(sender);
create index if not exists udtl_received on udtl_social.connections(recipient);
alter table udtl_social.members enable row level security;
alter table udtl_social.connections enable row level security;
revoke all on udtl_social.members, udtl_social.connections from public, anon, authenticated;

create or replace function udtl_social.ensure_id(who uuid) returns text
language plpgsql set search_path = '' as $$
declare tag text;
begin
  loop
    select m.code into tag from udtl_social.members m where m.account=who;
    if found then return tag; end if;
    tag := (100000000 + (('x'||left(gen_random_uuid()::text,8))::bit(32)::bigint % 900000000))::text;
    insert into udtl_social.members(account,code) values(who,tag) on conflict do nothing;
    if found then return tag; end if;
  end loop;
end $$;
revoke all on function udtl_social.ensure_id(uuid) from public, anon, authenticated;

-- Reserve permanent IDs also for existing members without ratings. Until
-- their first sync there is no public profile or searchable Telegram data.
do $$ begin
  perform udtl_social.ensure_id(t.user_id) from public.telegram_accounts t
    join auth.users u on u.id=t.user_id;
end $$;

create or replace function public.udtl_social35(op text, target text default null, token uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  peer uuid;
  mine text;
  snapshot jsonb;
  items jsonb;
  photo_ids text[];
  card jsonb;
  edge udtl_social.connections%rowtype;
  relation text;
  stamp date := current_date;
begin
  if actor is null or not exists(select from public.telegram_accounts where user_id=actor) then
    raise exception 'login_required';
  end if;
  if op is null or op not in ('sync','list','view','request','accept','decline','cancel','remove') then
    raise exception 'invalid_operation';
  end if;
  if op='sync' then
    mine := udtl_social.ensure_id(actor);
    -- Serialize concurrent logins and saves for the same account. Do not
    -- accept a client-supplied name, avatar, author handle or list of votes.
    perform 1 from udtl_social.members where account=actor for update;
    snapshot := public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
    if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then
      raise exception 'invalid_catalogue';
    end if;
    select coalesce(array_agg(distinct r->>'image'),'{}'::text[]) into photo_ids
      from jsonb_array_elements(snapshot->'entries20') r
      where r->>'author'='self' and length(r->>'image')=36;
    -- The avatar may be a photo reference or the saved JPEG itself.
    update udtl_social.members set
      nickname=coalesce(nullif(left(trim(snapshot#>>'{identity,nick}'),36),''),'Участник'),
      avatar=case when length(snapshot->>'avatar')=36 or
        (snapshot->>'avatar' like '/9j/%' and length(snapshot->>'avatar')<=690000)
        then snapshot->>'avatar' end,
      photos=photo_ids
      where account=actor;
  else
    select m.code into mine from udtl_social.members m where m.account=actor and m.nickname is not null;
    if mine is null then return jsonb_build_object('error','sync_required'); end if;
  end if;
  if op in ('sync','list') then
    select coalesce(jsonb_agg(jsonb_build_object('id',p.code,'name',p.nickname,'ticket',c.ticket,
        'status',case when c.accepted then 'friend' when c.sender=actor then 'outgoing' else 'incoming' end)
        order by c.changed desc,c.ticket),'[]'::jsonb) into items
      from udtl_social.connections c
      join udtl_social.members p on p.account=case when c.sender=actor then c.recipient else c.sender end
      where (actor=c.sender or actor=c.recipient)
        and exists(select from public.telegram_accounts t where t.user_id=p.account);
    return jsonb_build_object('id',mine,'items',items);
  end if;

  if target is null or target !~ '^[1-9][0-9]{8}$' then return jsonb_build_object('error','bad_id'); end if;
  if target=mine then return jsonb_build_object('error','self'); end if;
  -- Charge even misses. No prefix, username or global directory queries.
  if op in ('view','request') then
    update udtl_social.members set quota_date=stamp,
      lookups=case when quota_date=stamp then lookups+1 else 1 end,
      sent=case when quota_date=stamp then sent else 0 end
      where account=actor and (quota_date<>stamp or lookups<200);
    if not found then return jsonb_build_object('error','limit'); end if;
  end if;
  select m.account into peer from udtl_social.members m
    where m.code=target and m.nickname is not null
      and exists(select from public.telegram_accounts t where t.user_id=m.account);
  if not found then return jsonb_build_object('error','unknown'); end if;
  if op='request' then
    if (select m.sent from udtl_social.members m where m.account=actor)>=25 then
      return jsonb_build_object('error','limit');
    end if;
    insert into udtl_social.connections(sender,recipient) values(actor,peer) on conflict do nothing;
    if found then update udtl_social.members set sent=sent+1 where account=actor; end if;
  elsif op='accept' then
    update udtl_social.connections set accepted=true,changed=now()
      where ticket=token and sender=peer and recipient=actor and not accepted;
    if not found then return jsonb_build_object('error','changed'); end if;
  elsif op in ('cancel','decline','remove') then
    delete from udtl_social.connections where ticket=token and (
      (op='decline' and not accepted and sender=peer and recipient=actor) or
      (op='cancel' and not accepted and sender=actor and recipient=peer) or
      (op='remove' and accepted and ((sender=peer and recipient=actor) or (sender=actor and recipient=peer))));
    if not found then return jsonb_build_object('error','changed'); end if;
    return jsonb_build_object('status','none','id',target);
  end if;
  select * into edge from udtl_social.connections
    where (sender=peer and recipient=actor) or (sender=actor and recipient=peer);
  relation:=case when edge.accepted then 'friend' when edge.sender=actor then 'outgoing'
                 when edge.recipient=actor then 'incoming' else 'none' end;
  select jsonb_build_object('id',m.code,'name',m.nickname,'status',relation,'ticket',edge.ticket)
    || case when relation='friend' then jsonb_build_object('avatar',m.avatar,'photos',m.photos)
            else '{}'::jsonb end into card from udtl_social.members m where m.account=peer;
  return coalesce(card,jsonb_build_object('error','unknown'));
end $$;
revoke all on function public.udtl_social35(text,text,uuid) from public, anon, authenticated;
grant execute on function public.udtl_social35(text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
