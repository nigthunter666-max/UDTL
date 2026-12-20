-- Only the service can resolve an account or a private Telegram chat.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.product_revisions(
 ticket text primary key references udtl_xp.tickets94(ticket) on delete cascade,
 reason text, draft jsonb, label jsonb, revision integer not null default 0
);
create table if not exists udtl_xp.off_covers(
 code text primary key check(code ~ '^[0-9]{14}$'), jpeg text, digest text not null,
 decided_at timestamptz not null default now()
);
alter table udtl_xp.product_revisions enable row level security;
alter table udtl_xp.off_covers enable row level security;
revoke all on udtl_xp.product_revisions,udtl_xp.off_covers from public,anon,authenticated;

-- Participant photos always win over an external fallback. No photo XP for OFF.
create or replace function public.udtl_read_cover(gtin text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('image',coalesce(p.jpeg,f.jpeg),'pending',exists(select from udtl_xp.cover_requests
     where code=gtin and account=auth.uid())) ||
    case when p.digest is not null and udtl_xp.is_cover_owner(auth.uid())
     then jsonb_build_object('revision',encode(p.digest,'hex'))
     when p.jpeg is null and f.jpeg is not null then jsonb_build_object('source','off')
     else '{}'::jsonb end
 from (select auth.uid() as actor) u left join udtl_xp.catalogue_photos p on p.code=gtin and u.actor is not null
 left join udtl_xp.off_covers f on f.code=gtin and u.actor is not null
$$;
revoke all on function public.udtl_read_cover(text) from public,anon;
grant execute on function public.udtl_read_cover(text) to authenticated;

create or replace function public.udtl_proposal_inbox(actor uuid,action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 t udtl_xp.tickets94%rowtype;
 r udtl_xp.product_revisions%rowtype;
 owner_id uuid;
 decision jsonb;
 barcode text:=args->>'code';
 identifier text:=args->>'ticket';
 why text:=args->>'reason';
begin
 if action in ('bot','rename') then
  select o.account into owner_id from udtl_xp.cover_owner o
    join public.telegram_accounts a on a.user_id=o.account
    where a.telegram_user_id::text=args->>'chat' and udtl_xp.is_cover_owner(o.account);
  if owner_id is null then return jsonb_build_object('error','forbidden'); end if;
  select * into t from udtl_xp.tickets94 where ticket=identifier and kind='product' for update;
  if not found or t.account is null then return jsonb_build_object('error','changed'); end if;
  if action='rename' then
   if args?'revision' and (args->>'revision')::int<>coalesce(
     (select revision from udtl_xp.product_revisions where ticket=identifier),0) then
    return jsonb_build_object('error','stale');
   end if;
   if t.resolved or (length(args->>'name') between 2 and 90 and length(args->>'cat') between 1 and 100) is not true then
    return jsonb_build_object('error','changed');
   end if;
   insert into udtl_xp.product_revisions(ticket,label,revision)
    values(identifier,jsonb_build_object('name',args->>'name','cat',args->>'cat'),1)
    on conflict(ticket) do update set label=excluded.label,revision=udtl_xp.product_revisions.revision+1;
  end if;
  select * into r from udtl_xp.product_revisions where ticket=identifier;
  return jsonb_build_object('owner',owner_id,'code',t.data->>'code','closed',t.resolved,'label',r.label,'revision',coalesce(r.revision,0));
 end if;
 if actor is null then return jsonb_build_object('error','forbidden'); end if;
 if action='mine' then
  return jsonb_build_object('items',coalesce((select jsonb_agg(row_to_json(q) order by q.created desc) from (
   select a.ticket,a.data->>'code' code,a.created,a.resolved,a.data->>'name' as name,b.reason,
    b.draft is not null as editable,a.data->>'clientId' as "clientId"
   from udtl_xp.tickets94 a left join udtl_xp.product_revisions b using(ticket)
   where a.account=actor and a.kind='product' order by a.created desc limit 40
  ) q),'[]'));
 elsif action='edit' then
  return coalesce((select b.draft from udtl_xp.tickets94 a join udtl_xp.product_revisions b using(ticket)
    where a.account=actor and a.kind='product' and a.ticket=identifier and a.resolved),
    jsonb_build_object('error','changed'));
 elsif action='receipt' then
  return jsonb_build_object('done',exists(select from udtl_xp.tickets94 a where a.kind='product' and a.account=actor
    and a.data->>'code'=barcode and a.data->>'clientId'=args->>'clientId' and a.resolved));
 elsif action='available' then
  return jsonb_build_object('codes',coalesce((select jsonb_agg(k) from jsonb_array_elements_text(args->'codes') k
    where not exists(select from udtl_xp.off_covers f where f.code=k and f.jpeg is not null)),'[]'));
 end if;
 if udtl_xp.is_cover_owner(actor) is not true then return jsonb_build_object('error','forbidden'); end if;
 if action='labels' then
  return jsonb_build_object('items',coalesce((select jsonb_object_agg(b.ticket,b.label||jsonb_build_object('revision',b.revision))
    from udtl_xp.product_revisions b join udtl_xp.tickets94 a using(ticket)
    where not a.resolved and b.label is not null and b.ticket in(select jsonb_array_elements_text(args->'tickets'))),'{}'));
 end if;
 if action='off' then
  if (barcode ~ '^[0-9]{14}$' and args->>'digest' ~ '^[a-f0-9]{64}$') is not true then
   return jsonb_build_object('error','invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(barcode,853));
  if exists(select from udtl_xp.catalogue_photos p where p.code=barcode)
   or exists(select from udtl_xp.cover_requests p where p.code=barcode)
   or exists(select from udtl_xp.off_covers f where f.code=barcode and f.jpeg is not null) then
    return jsonb_build_object('error','filled');
  end if;
  if args?'image' and (length(args->>'image')<=153336 and args->>'image' like '/9j/%'
    and encode(sha256(decode(args->>'image','base64')),'hex')=args->>'digest') is not true then
   return jsonb_build_object('error','photo');
  end if;
  insert into udtl_xp.off_covers(code,jpeg,digest) values(barcode,args->>'image',args->>'digest')
   on conflict(code) do update set jpeg=excluded.jpeg,digest=excluded.digest,decided_at=now();
  return jsonb_build_object('status',case when args?'image' then 'published' else 'hidden' end);
 elsif action='skipped' then
  return jsonb_build_object('items',coalesce((select jsonb_object_agg(f.code,f.digest) from udtl_xp.off_covers f
    where f.code in (select jsonb_array_elements_text(args->'codes'))),'{}'));
 elsif action='decide' then
  select * into t from udtl_xp.tickets94 where ticket=identifier and kind='product' and data->>'code'=barcode for update;
  if not found then return jsonb_build_object('error','changed'); end if;
  if args?'revision' and not t.resolved and (args->>'revision')::int<>coalesce(
   (select revision from udtl_xp.product_revisions where ticket=identifier),0) then
    return jsonb_build_object('error','stale');
  end if;
  if args->>'decision'='reject' and (why is null or why not in ('blur','wrong','duplicate','text','privacy','other')) then
    return jsonb_build_object('error','reason');
  end if;
  decision:=public.udtl_product_review(actor,args->>'decision',args);
  if t.resolved or decision?'error' then return decision; end if;
  if decision->>'status'='rejected' then
   insert into udtl_xp.product_revisions(ticket,reason,draft) values(identifier,why,
      case when why='privacy' then (args->'draft')-'image' else args->'draft' end)
    on conflict(ticket) do update set reason=excluded.reason,draft=excluded.draft,label=null;
   update udtl_xp.activity set data=data||jsonb_build_object('reason',why)
    where account=t.account and kind='product' and data->>'ticket'=identifier;
  end if;
  -- Keep at most the latest correctable version per account and package.
  update udtl_xp.product_revisions b set draft=null from udtl_xp.tickets94 a
   where a.ticket=b.ticket and a.ticket<>identifier and a.account=t.account
    and a.kind='product' and a.data->>'code'=barcode and b.draft is not null;
  return decision;
 end if;
 return jsonb_build_object('error','invalid');
end $$;
revoke all on function public.udtl_proposal_inbox(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_proposal_inbox(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
