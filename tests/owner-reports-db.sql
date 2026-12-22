\set ON_ERROR_STOP on
-- Run ONLY against a newly created disposable DB on local CI runner.
select current_database()='udtl_owner_reports_test' and current_user='postgres' as fixture_db \gset
\if :fixture_db
\else
  \echo 'REFUSING non-fixture database'
  \quit 2
\endif
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema extensions;
create extension pgcrypto with schema extensions;
create schema udtl_xp;
revoke all on schema udtl_xp from public,anon,authenticated,service_role;
create table public.telegram_accounts(user_id uuid primary key,telegram_user_id bigint not null);
create table udtl_xp.cover_owner(account uuid primary key, enabled boolean not null default true);
revoke all on public.telegram_accounts,udtl_xp.cover_owner from public,anon,authenticated,service_role;
alter table public.telegram_accounts enable row level security;
alter table udtl_xp.cover_owner enable row level security;
create function udtl_xp.is_cover_owner(a uuid) returns boolean language sql stable set search_path='' as $$select exists(select from udtl_xp.cover_owner where account=a and enabled)$$;
revoke all on function udtl_xp.is_cover_owner(uuid) from public,anon,authenticated,service_role;
insert into public.telegram_accounts values ('10000000-0000-4000-8000-000000000001',111111111),('10000000-0000-4000-8000-000000000002',222222222);
insert into udtl_xp.cover_owner(account) values ('10000000-0000-4000-8000-000000000001');
\ir ../tools/owner-reports/owner-reports.sql
-- Synthetic factor only, never production.
insert into udtl_ops.report_edge_config(singleton,edge_sha) values(true,extensions.digest(convert_to(repeat('e',64),'UTF8'),'sha256'));
set plpgsql.check_asserts=on;
do $$begin
 assert not has_table_privilege('anon','udtl_ops.owner_reports','SELECT');
 assert not has_table_privilege('anon','udtl_ops.report_edge_config','SELECT');
 assert not has_function_privilege('anon','udtl_ops.edge_allowed(text)','EXECUTE');
 assert not has_table_privilege('anon','udtl_ops.owner_reports','INSERT');
 assert not has_table_privilege('anon','udtl_ops.owner_reports','UPDATE');
 assert not has_function_privilege('anon','udtl_ops.issue_report(text,text,integer,text,text)','EXECUTE');
 assert not has_function_privilege('anon','udtl_ops.cleanup_reports()','EXECUTE');
 assert not has_function_privilege('anon','udtl_ops.cap_equal(text,bytea)','EXECUTE');
 assert has_function_privilege('anon','public.udtl_report_lookup(uuid,text,text)','EXECUTE');
 assert has_function_privilege('anon','public.udtl_report_claim(uuid,text,text,integer,text,text)','EXECUTE');
 assert has_function_privilege('anon','public.udtl_report_finish(uuid,text,text,text,text)','EXECUTE');
 assert not has_function_privilege('authenticated','public.udtl_report_lookup(uuid,text,text)','EXECUTE');
 assert not has_function_privilege('service_role','public.udtl_report_claim(uuid,text,text,integer,text,text)','EXECUTE');
 assert not (select prosecdef from pg_proc where oid='public.udtl_report_lookup(uuid,text,text)'::regprocedure);
 assert (select prosecdef from pg_proc where oid='udtl_ops.lookup_report(uuid,text,text)'::regprocedure);
end$$;
set role anon;
do $$begin
 begin perform 1 from udtl_ops.report_edge_config; raise exception 'anon config leaked'; exception when insufficient_privilege then null; end;
 begin perform 1 from udtl_ops.owner_reports; raise exception 'anon read unexpectedly allowed'; exception when insufficient_privilege then null; end;
 begin perform udtl_ops.cleanup_reports(); raise exception 'anon cleanup unexpectedly allowed'; exception when insufficient_privilege then null; end;
 begin perform udtl_ops.issue_report('blocked',repeat('0',64),0,'application/octet-stream','blocked'); raise exception 'anon issue unexpectedly allowed'; exception when insufficient_privilege then null; end;
end$$;
reset role;
select * from udtl_ops.issue_report('fixture-text',encode(extensions.digest(''::bytea,'sha256'),'hex'),0,'application/octet-stream','initial caption') \gset t_
select encode(token_sha,'hex') as digest from udtl_ops.owner_reports where id=:'t_job_id'::uuid \gset t_
select encode(edge_sha,'hex') as digest from udtl_ops.report_edge_config where singleton \gset edge_
set role anon;
select public.udtl_report_lookup(:'t_job_id'::uuid,:'t_capability',repeat('0',64)) is null and public.udtl_report_lookup(:'t_job_id'::uuid,:'t_capability',:'edge_digest') is null and public.udtl_report_claim(:'t_job_id'::uuid,:'t_capability','e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',0,'application/octet-stream',repeat('0',64)) is null as edge_denied \gset
\if :edge_denied
\else
 \quit 2
\endif
select public.udtl_report_lookup(:'t_job_id'::uuid,repeat('0',64),repeat('e',64)) is null
 and public.udtl_report_lookup(:'t_job_id'::uuid,:'t_digest',repeat('e',64)) is null
 and public.udtl_report_lookup('30000000-0000-4000-8000-000000000001',:'t_capability',repeat('e',64)) is null as denied \gset
\if :denied
\else
 \quit 2
\endif
select public.udtl_report_lookup(:'t_job_id'::uuid,:'t_capability',repeat('e',64))=jsonb_build_object('sha','e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855','size',0,'mime','application/octet-stream') as metadata_only \gset
\if :metadata_only
\else
 \quit 2
\endif
reset role;
-- Simulate operator edits after lookup: claim must return authoritative current row.
update udtl_ops.owner_reports set caption='updated at claim' where id=:'t_job_id'::uuid;
set role anon;
select public.udtl_report_claim(:'t_job_id'::uuid,:'t_capability',repeat('0',64),0,'application/octet-stream',repeat('e',64)) is null
 and public.udtl_report_claim(:'t_job_id'::uuid,:'t_capability','e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',1,'video/mp4',repeat('e',64)) is null as bad_claim \gset
\if :bad_claim
\else
 \quit 2
\endif
select public.udtl_report_claim(:'t_job_id'::uuid,:'t_capability','e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',0,'application/octet-stream',repeat('e',64)) as claim \gset t_
select (:'t_claim'::jsonb->>'caption')='updated at claim' and (:'t_claim'::jsonb->>'chat')='111111111' and length(:'t_claim'::jsonb->>'receipt')=64 as claim_ok \gset
\if :claim_ok
\else
 \quit 2
\endif
select public.udtl_report_lookup(:'t_job_id'::uuid,:'t_capability',repeat('e',64)) is null and public.udtl_report_claim(:'t_job_id'::uuid,:'t_capability','e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',0,'application/octet-stream',repeat('e',64)) is null as replay_denied \gset
\if :replay_denied
\else
 \quit 2
\endif
select not public.udtl_report_finish(:'t_job_id'::uuid,:'t_claim'::jsonb->>'receipt','sent','17',repeat('0',64)) and not public.udtl_report_finish(:'t_job_id'::uuid,repeat('0',64),'sent','17',repeat('e',64))
 and not public.udtl_report_finish('30000000-0000-4000-8000-000000000001',:'t_claim'::jsonb->>'receipt','sent','17',repeat('e',64))
 and not public.udtl_report_finish(:'t_job_id'::uuid,:'t_claim'::jsonb->>'receipt','sent',null,repeat('e',64))
 and not public.udtl_report_finish(:'t_job_id'::uuid,:'t_claim'::jsonb->>'receipt','pending',null,repeat('e',64)) as bad_finish \gset
\if :bad_finish
\else
 \quit 2
\endif
select public.udtl_report_finish(:'t_job_id'::uuid,:'t_claim'::jsonb->>'receipt','sent','17',repeat('e',64)) as finished \gset
\if :finished
\else
 \quit 2
\endif
select not public.udtl_report_finish(:'t_job_id'::uuid,:'t_claim'::jsonb->>'receipt','sent','17',repeat('e',64)) as finish_replay \gset
\if :finish_replay
\else
 \quit 2
\endif
reset role;
select state='sent' and message_id=17 and caption='' and token_sha is null and receipt_sha is null and owner_account is null and owner_chat_sha is null as terminal_clean from udtl_ops.owner_reports where id=:'t_job_id'::uuid \gset
\if :terminal_clean
\else
 \quit 2
\endif
-- MP4 metadata only; bytes are verified by the Edge core synthetic test.
select * from udtl_ops.issue_report('fixture-video',repeat('a',64),20,'video/mp4','mp4 fixture') \gset v_
-- Exact owner UUID and chat snapshot are bound to issue time.
update udtl_xp.cover_owner set enabled=false;
insert into udtl_xp.cover_owner(account) values ('10000000-0000-4000-8000-000000000002');
set role anon;
select public.udtl_report_claim(:'v_job_id'::uuid,:'v_capability',repeat('a',64),20,'video/mp4',repeat('e',64)) is null as owner_swap_denied \gset
\if :owner_swap_denied
\else
 \quit 2
\endif
reset role;
update udtl_xp.cover_owner set enabled=true;
set role anon;
select public.udtl_report_claim(:'v_job_id'::uuid,:'v_capability',repeat('a',64),20,'video/mp4',repeat('e',64)) is null as multi_owner_denied \gset
\if :multi_owner_denied
\else
 \quit 2
\endif
reset role;
delete from udtl_xp.cover_owner where account='10000000-0000-4000-8000-000000000002';
update public.telegram_accounts set telegram_user_id=333333333 where user_id='10000000-0000-4000-8000-000000000001';
set role anon;
select public.udtl_report_claim(:'v_job_id'::uuid,:'v_capability',repeat('a',64),20,'video/mp4',repeat('e',64)) is null as chat_swap_denied \gset
\if :chat_swap_denied
\else
 \quit 2
\endif
reset role;
update public.telegram_accounts set telegram_user_id=111111111 where user_id='10000000-0000-4000-8000-000000000001';
set role anon;
select public.udtl_report_claim(:'v_job_id'::uuid,:'v_capability',repeat('a',64),20,'video/mp4',repeat('e',64)) as claim \gset v_
select public.udtl_report_finish(:'v_job_id'::uuid,:'v_claim'::jsonb->>'receipt','uncertain',null,repeat('e',64)) as video_finish \gset
\if :video_finish
\else
 \quit 2
\endif
reset role;
select * from udtl_ops.issue_report('fixture-expiry',repeat('b',64),20,'video/mp4','expired fixture') \gset e_
update udtl_ops.owner_reports set expires_at=now()-interval '1 second' where id=:'e_job_id'::uuid;
set role anon;
select public.udtl_report_lookup(:'e_job_id'::uuid,:'e_capability',repeat('e',64)) is null and public.udtl_report_claim(:'e_job_id'::uuid,:'e_capability',repeat('b',64),20,'video/mp4',repeat('e',64)) is null as expiry_denied \gset
\if :expiry_denied
\else
 \quit 2
\endif
reset role;
select udtl_ops.cleanup_reports();
select state='expired' and token_sha is null and caption='' and owner_chat_sha is null as expired_clean from udtl_ops.owner_reports where id=:'e_job_id'::uuid \gset
\if :expired_clean
\else
 \quit 2
\endif
\echo 'PASS synthetic SQL grants, raw hash rejection, CAP replay, caption race, owner swap/multiple/chat change, receipt replay, text/video metadata and expiry cleanup'
