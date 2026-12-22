-- PREVIEW SQL ONLY. Not an automatic migration. Generate via Supabase CLI and review before any apply.
begin;
create schema udtl_ops authorization postgres;
revoke all on schema udtl_ops from public, anon, authenticated, service_role;
create table udtl_ops.owner_reports (
 id uuid primary key default gen_random_uuid(), event_key text unique not null check(length(event_key) between 1 and 150),
 owner_account uuid, owner_chat_sha bytea check(owner_chat_sha is null or octet_length(owner_chat_sha)=32),
 token_sha bytea check(token_sha is null or octet_length(token_sha)=32), receipt_sha bytea check(receipt_sha is null or octet_length(receipt_sha)=32),
 file_sha text not null check(file_sha ~ '^[0-9a-f]{64}$'), size_bytes integer not null check(size_bytes between 0 and 10485760),
 mime text not null, caption text not null check(length(caption)<=850),
 state text not null default 'pending' check(state in ('pending','sending','sent','rejected','uncertain','revoked','expired')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '5 min',
 updated_at timestamptz not null default now(), message_id bigint,
 check((mime='video/mp4' and size_bytes>0) or (mime='application/octet-stream' and size_bytes=0)),
 check((state='pending' and token_sha is not null and receipt_sha is null and owner_account is not null and owner_chat_sha is not null and length(caption)>0) or (state='sending' and token_sha is null and receipt_sha is not null) or (state not in ('pending','sending') and token_sha is null and receipt_sha is null))
);
create index owner_reports_state_expiry on udtl_ops.owner_reports(state,expires_at);
revoke all on all tables in schema udtl_ops from public, anon, authenticated, service_role;
alter table udtl_ops.owner_reports enable row level security;
create function udtl_ops.cleanup_reports() returns void language sql security invoker set search_path='' as $$
 update udtl_ops.owner_reports set state='expired',token_sha=null,receipt_sha=null,caption='',owner_account=null,owner_chat_sha=null,updated_at=now() where state='pending' and expires_at<=now();
 update udtl_ops.owner_reports set state='uncertain',token_sha=null,receipt_sha=null,caption='',owner_account=null,owner_chat_sha=null,updated_at=now() where state='sending' and updated_at<now()-interval '10 min';
$$;
create function udtl_ops.issue_report(p_event text,p_hash text,p_size integer,p_mime text,p_caption text)
 returns table(job_id uuid, capability text) language plpgsql security invoker set search_path='' as $$
declare owners uuid[]; chats text[]; tok text; rid uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(1275804214,20261222);
 perform udtl_ops.cleanup_reports();
 if not exists(select from udtl_ops.report_edge_config where singleton) then raise exception 'report channel disabled'; end if;
 if exists(select 1 from udtl_ops.owner_reports where event_key=p_event) then raise exception 'event already registered; inspect receipt before retry'; end if;
 if (select count(*) from udtl_ops.owner_reports where created_at>now()-interval '10 minutes')>=5 or (select count(*) from udtl_ops.owner_reports where state='pending')>=2 then raise exception 'report rate limit'; end if;
 select array_agg(o.account),array_agg(t.telegram_user_id::text) into owners,chats from udtl_xp.cover_owner o left join public.telegram_accounts t on o.account=t.user_id where udtl_xp.is_cover_owner(o.account);
 if coalesce(cardinality(owners),0)<>1 or chats[1] is null or chats[1]!~'^[1-9][0-9]{0,15}$' then raise exception 'owner unavailable'; end if;
 tok:=encode(extensions.gen_random_bytes(32),'hex');
 insert into udtl_ops.owner_reports(event_key,owner_account,owner_chat_sha,token_sha,file_sha,size_bytes,mime,caption)
 values(p_event,owners[1],extensions.digest(convert_to(chats[1],'UTF8'),'sha256'),extensions.digest(convert_to(tok,'UTF8'),'sha256'),p_hash,p_size,p_mime,p_caption) returning id into rid;
 return query select rid,tok; -- Return once to trusted operator; never print/store in notes or chat.
end $$;
-- Edge-only factor stores only its digest. Empty config = disabled, fail closed.
create table udtl_ops.report_edge_config(singleton boolean primary key check(singleton),edge_sha bytea not null check(octet_length(edge_sha)=32));
revoke all on udtl_ops.report_edge_config from public,anon,authenticated,service_role;
alter table udtl_ops.report_edge_config enable row level security;
-- SECURITY DEFINER helpers require capability possession and trusted Edge proof before disclosing anything.
create function udtl_ops.cap_equal(p_raw text,p_stored bytea) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare computed bytea; diff integer:=0; i integer;
begin
 if p_raw is null or length(p_raw)<>64 or p_raw!~'^[0-9a-f]{64}$' or p_stored is null or octet_length(p_stored)<>32 then return false; end if;
 computed:=extensions.digest(convert_to(p_raw,'UTF8'),'sha256');
 for i in 0..31 loop diff:=diff | (get_byte(computed,i) # get_byte(p_stored,i)); end loop;
 return diff=0;
end $$;
create function udtl_ops.edge_allowed(p_edge text) returns boolean language sql stable security invoker set search_path='' as $$select coalesce((select udtl_ops.cap_equal(p_edge,c.edge_sha) from udtl_ops.report_edge_config c where c.singleton),false)$$;
create function udtl_ops.lookup_report(p_id uuid,p_cap text,p_edge text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('sha',r.file_sha,'size',r.size_bytes,'mime',r.mime)
 from udtl_ops.owner_reports r where r.id=p_id and r.state='pending' and r.expires_at>now() and udtl_ops.edge_allowed(p_edge) and udtl_ops.cap_equal(p_cap,r.token_sha)
$$;
create function udtl_ops.claim_report(p_id uuid,p_cap text,p_hash text,p_size integer,p_mime text,p_edge text)
 returns jsonb language plpgsql security definer set search_path='' set lock_timeout='1s' as $$
declare receipt text; chosen_chat text; chosen_caption text;
begin
 if not udtl_ops.edge_allowed(p_edge) then return null; end if;
 if p_cap is null or length(p_cap)<>64 or p_cap!~'^[0-9a-f]{64}$' or p_hash is null or p_hash!~'^[0-9a-f]{64}$' or p_size is null or p_size not between 0 and 10485760 or p_mime is null or p_mime not in ('video/mp4','application/octet-stream') then return null; end if;
 receipt:=encode(extensions.gen_random_bytes(32),'hex');
 with actual as (select o.account,t.telegram_user_id::text as chat from udtl_xp.cover_owner o left join public.telegram_accounts t on o.account=t.user_id where udtl_xp.is_cover_owner(o.account))
 update udtl_ops.owner_reports r set state='sending',token_sha=null,receipt_sha=extensions.digest(convert_to(receipt,'UTF8'),'sha256'),updated_at=now()
 from actual a where r.id=p_id and r.state='pending' and r.expires_at>now() and udtl_ops.cap_equal(p_cap,r.token_sha)
 and r.file_sha=p_hash and r.size_bytes=p_size and r.mime=p_mime and (select count(*) from actual)=1 and a.account=r.owner_account
 and a.chat~'^[1-9][0-9]{0,15}$' and r.owner_chat_sha=extensions.digest(convert_to(a.chat,'UTF8'),'sha256')
 returning a.chat,r.caption into chosen_chat,chosen_caption;
 if not found then return null; end if;
 return jsonb_build_object('chat',chosen_chat,'caption',chosen_caption,'receipt',receipt);
end $$;
create function udtl_ops.finish_report(p_id uuid,p_receipt text,p_state text,p_message text,p_edge text)
 returns boolean language plpgsql security definer set search_path='' set lock_timeout='1s' as $$
declare affected integer;
begin
 if not udtl_ops.edge_allowed(p_edge) then return false; end if;
 if p_state is null or p_state not in ('sent','rejected','uncertain') or
 (p_state='sent' and (p_message is null or p_message!~'^[1-9][0-9]{0,15}$')) or
 (p_state<>'sent' and p_message is not null) then return false; end if;
 update udtl_ops.owner_reports r set state=p_state,message_id=p_message::bigint,caption='',owner_account=null,owner_chat_sha=null,token_sha=null,receipt_sha=null,updated_at=now()
 where r.id=p_id and r.state='sending' and r.updated_at>now()-interval '10 min' and udtl_ops.cap_equal(p_receipt,r.receipt_sha);
 get diagnostics affected=row_count; return affected=1;
end $$;
-- These public wrappers contain no elevated SQL. Only the private helpers above are definer-owned.
create function public.udtl_report_lookup(p_id uuid,p_cap text,p_edge text) returns jsonb language sql security invoker set search_path='' as $$select udtl_ops.lookup_report(p_id,p_cap,p_edge)$$;
create function public.udtl_report_claim(p_id uuid,p_cap text,p_hash text,p_size integer,p_mime text,p_edge text) returns jsonb language sql security invoker set search_path='' as $$select udtl_ops.claim_report(p_id,p_cap,p_hash,p_size,p_mime,p_edge)$$;
create function public.udtl_report_finish(p_id uuid,p_receipt text,p_state text,p_message text,p_edge text) returns boolean language sql security invoker set search_path='' as $$select udtl_ops.finish_report(p_id,p_receipt,p_state,p_message,p_edge)$$;
revoke all on all functions in schema udtl_ops from public,anon,authenticated,service_role;
revoke all on function public.udtl_report_lookup(uuid,text,text), public.udtl_report_claim(uuid,text,text,integer,text,text), public.udtl_report_finish(uuid,text,text,text,text) from public,anon,authenticated,service_role;
grant usage on schema udtl_ops to anon; -- required by invoker wrappers; not exposed via PostgREST.
grant execute on function udtl_ops.lookup_report(uuid,text,text),udtl_ops.claim_report(uuid,text,text,integer,text,text),udtl_ops.finish_report(uuid,text,text,text,text) to anon;
grant execute on function public.udtl_report_lookup(uuid,text,text),public.udtl_report_claim(uuid,text,text,integer,text,text),public.udtl_report_finish(uuid,text,text,text,text) to anon;
alter default privileges for role postgres in schema udtl_ops revoke execute on functions from public;
commit;
