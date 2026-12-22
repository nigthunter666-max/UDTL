-- PREVIEW SQL ONLY. Not an automatic migration. Generate via Supabase CLI and review before any apply.
begin;
create schema udtl_ops authorization postgres;
revoke all on schema udtl_ops from public, anon, authenticated, service_role;
create table udtl_ops.owner_reports (
 id uuid primary key default gen_random_uuid(), event_key text unique not null check(length(event_key) between 1 and 150),
 owner_account uuid, token_sha bytea check(token_sha is null or octet_length(token_sha)=32),
 file_sha text not null check(file_sha ~ '^[0-9a-f]{64}$'), size_bytes integer not null check(size_bytes between 0 and 10485760),
 mime text not null, caption text not null check(length(caption)<=850),
 state text not null default 'pending' check(state in ('pending','sending','sent','rejected','uncertain','revoked','expired')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '5 min',
 updated_at timestamptz not null default now(), message_id bigint,
 check((mime='video/mp4' and size_bytes>0) or (mime='application/octet-stream' and size_bytes=0)),
 check((state='pending' and token_sha is not null and owner_account is not null and length(caption)>0) or (state<>'pending' and token_sha is null))
);
create index owner_reports_state_expiry on udtl_ops.owner_reports(state,expires_at);
revoke all on all tables in schema udtl_ops from public, anon, authenticated, service_role;
alter table udtl_ops.owner_reports enable row level security;
create function udtl_ops.cleanup_reports() returns void language sql security invoker set search_path='' as $$
 update udtl_ops.owner_reports set state='expired',token_sha=null,caption='',owner_account=null,updated_at=now() where state='pending' and expires_at<=now();
 update udtl_ops.owner_reports set state='uncertain',token_sha=null,caption='',owner_account=null,updated_at=now() where state='sending' and updated_at<now()-interval '10 min';
$$;
create function udtl_ops.issue_report(p_event text,p_hash text,p_size integer,p_mime text,p_caption text)
 returns table(job_id uuid, capability text) language plpgsql security invoker set search_path='' as $$
declare owners uuid[]; chats text[]; tok text; rid uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(1275804214,20261222);
 perform udtl_ops.cleanup_reports();
 if exists(select 1 from udtl_ops.owner_reports where event_key=p_event) then raise exception 'event already registered; inspect receipt before retry'; end if;
 if (select count(*) from udtl_ops.owner_reports where created_at>now()-interval '10 minutes')>=5 or (select count(*) from udtl_ops.owner_reports where state='pending')>=2 then raise exception 'report rate limit'; end if;
 select array_agg(o.account),array_agg(t.telegram_user_id::text) into owners,chats from udtl_xp.cover_owner o left join public.telegram_accounts t on o.account=t.user_id where udtl_xp.is_cover_owner(o.account);
 if coalesce(cardinality(owners),0)<>1 or chats[1] is null or chats[1]!~'^[1-9][0-9]{0,15}$' then raise exception 'owner unavailable'; end if;
 tok:=encode(extensions.gen_random_bytes(32),'hex');
 insert into udtl_ops.owner_reports(event_key,owner_account,token_sha,file_sha,size_bytes,mime,caption)
 values(p_event,owners[1],extensions.digest(convert_to(tok,'UTF8'),'sha256'),p_hash,p_size,p_mime,p_caption) returning id into rid;
 return query select rid,tok; -- Return once to trusted operator; never print/store in notes or chat.
end $$;
revoke all on all functions in schema udtl_ops from public,anon,authenticated,service_role;
alter default privileges for role postgres in schema udtl_ops revoke execute on functions from public;
commit;
