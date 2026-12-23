create table udtl_gate74.marker (one boolean primary key check(one), project text not null, nonce uuid not null);
insert into udtl_gate74.marker values(true,'@REF@','@RUN@');
create table udtl_gate74.ratings(
 account uuid not null references udtl_gate74.profiles(id) on delete cascade,
 category text not null,drink text not null,photo_id text not null,first_ms bigint,
 own_photo boolean not null,added boolean not null,shared boolean not null, primary key(account,category,drink));
create index udtl_xp_photo on udtl_gate74.ratings(photo_id);
create table udtl_gate74.receipts(
 account uuid not null references udtl_gate74.profiles(id) on delete cascade,
 category text not null,drink text not null,gtin text check(gtin ~ '^[0-9]{14}$'),credit jsonb,
 primary key(account,category,drink),unique(account,gtin));
-- Trace has no uniqueness constraint: duplicates must be caught by assertions, not hidden by logging.
create table udtl_gate74.trace(s int, side text, backend int, entered timestamptz, acquired timestamptz, finished timestamptz, outcome text, pack text);
create table udtl_gate74.events(account uuid, pack text, points int, first_ms bigint);
create function udtl_gate74.uid(s int) returns uuid language sql immutable set search_path='' as $$
 select ('00000000-0000-4000-8000-'||lpad(s::text,12,'0'))::uuid where s between 1 and 4$$;
insert into udtl_gate74.profiles select udtl_gate74.uid(i) from generate_series(1,4)i;
insert into udtl_gate74.telegram_accounts select id from udtl_gate74.profiles;
create function udtl_gate74.check_run(ref text, token uuid) returns boolean language plpgsql stable set search_path='' as $$
begin
 if ref is distinct from '@REF@' or token is distinct from '@RUN@'::uuid
 or inet_client_addr() is not null or inet_server_addr() is not null
 or current_setting('listen_addresses')<>'' or current_setting('data_directory')<>'@DATA@'
 or current_user<>'postgres' or current_database()<>'postgres' or current_setting('transaction_isolation')<>'read committed'
 or current_setting('server_version_num')::int/10000<>17
 or not exists(select from pg_database where datname=current_database() and datcollate='en_US.UTF-8' and datctype='en_US.UTF-8')
 or to_regnamespace('udtl_removal') is not null
 or exists(select from pg_proc where pronamespace='public'::regnamespace and proname in ('udtl_xp57','udtl_tiers21'))
 or not exists(select from udtl_gate74.marker where project=ref and nonce=token)
 or to_regnamespace('udtl_xp') is not null or to_regnamespace('udtl_private') is not null
 or to_regprocedure('public.udtl_tiers21(text,jsonb)') is not null
 then raise exception 'wrong_target_or_isolation';end if;
 return true;
end$$;
-- Fixed actors and curated synthetic decisions only. No user parameters, no live binding source.
create function udtl_gate74.vote(s int,pack text,title text) returns text language plpgsql set search_path='' as $$
declare a uuid:=udtl_gate74.uid(s); cat0 constant text:='Энергетики';
 stamp bigint:=1700000000000+s; x uuid; raw_key text;
begin
 if a is null or pack is null or pack not in ('04600494223013','04600494694202') or title is null
 or title collate "C" not in ('Adrenaline Rush','Adrenaline Rush Оригинальный.') then return 'hold';end if;
 perform pg_advisory_xact_lock(hashtextextended(a::text,74));
 perform set_config('udtl_gate74.actor',a::text,true);
 if exists(select from udtl_gate74.receipts where account=a and
   (gtin in ('04600494223013','04600494694202') or (category=cat0 and drink in ('adrenalinerush','adrenalinerushоригинальный','adrenalinerushoriginal'))))
   or exists(select from udtl_gate74.entries21 where uid=a and cat=cat0 and norm in ('adrenalinerush','adrenalinerushоригинальный','adrenalinerushoriginal'))
 then return 'duplicate';end if;
 perform udtl_gate74.legacy('save',jsonb_build_object('cat',cat0,'name',title,'grade','A','body','','image',udtl_gate74.jpeg()));
 select id,norm into strict x,raw_key from udtl_gate74.entries21 where uid=a and cat=cat0 and not hidden;
 insert into udtl_gate74.ratings values(a,cat0,raw_key,x::text,stamp,false,false,false);
 insert into udtl_gate74.receipts values(a,cat0,raw_key,pack,null);
 insert into udtl_gate74.events values(a,pack,40,stamp);
 return 'created';
end$$;
-- Exactly one product per artificial account. The fixed event is a canary, not XP computation.
create function udtl_gate74.run(ref text,token uuid,s int,who text) returns jsonb
language plpgsql set search_path='' set lock_timeout='10s' as $$
declare a uuid:=udtl_gate74.uid(s); k bigint; t timestamptz:=clock_timestamp(); got timestamptz;
 pack text; title text; status text; pid int:=pg_backend_pid(); first_pack boolean;
begin
 perform udtl_gate74.check_run(ref,token);
 if a is null or who is null or who not in ('A','B','R') then raise exception 'bad_call';end if;
 k:=hashtextextended(a::text,74);
 first_pack:=(s<=2)=(who='A' or (who='R' and s in (2,4)));
 pack:=case when first_pack then '04600494223013' else '04600494694202' end;
 title:=case when first_pack then 'Adrenaline Rush Оригинальный.' else 'Adrenaline Rush' end;
 perform set_config('application_name','gate74-'||s||who,true);
 perform pg_advisory_xact_lock(k);
 got:=clock_timestamp();
 if exists(select from udtl_gate74.trace t0 where t0.s=run.s and t0.side=who) or
    (who='R' and not exists(select from udtl_gate74.trace t0 where t0.s=run.s and t0.side='B'))
 then raise exception 'invalid_order_or_replay';end if;
 status:=udtl_gate74.vote(s,pack,title);
 if status<>(case when who='A' or (who='B' and s in (2,4)) then 'created' else 'duplicate' end)
 then raise exception 'unexpected_outcome %',status;end if;
 if who='A' then
  perform pg_sleep(6);
  if s in (2,4) then
   raise exception 'intentional_full_rollback case=% pid=% actor_key=% entered=% at=%',s,pid,k,t,clock_timestamp();
  end if;
 end if;
 insert into udtl_gate74.trace values(s,who,pid,t,got,clock_timestamp(),status,pack);
 return jsonb_build_object('case',s,'side',who,'pid',pid,'actor_key',k::text,'entered',t,'acquired',got,'status',status,'pack',pack);
end$$;
-- The only callable routine for authenticated is a fixed constant probe, no actor, token or table access.
create function udtl_gate74.probe() returns boolean language sql security definer set search_path='' as $$select current_user='postgres' and current_setting('search_path') in ('','""')$$;
do $rls$
declare r record;
begin
 for r in select relname from pg_class where relnamespace='udtl_gate74'::regnamespace and relkind='r' loop
  execute format('alter table udtl_gate74.%I enable row level security',r.relname);
 end loop;
end$rls$;
revoke all on all tables in schema udtl_gate74 from public,anon,authenticated,service_role,authenticator;
revoke all on all functions in schema udtl_gate74 from public,anon,authenticated,service_role,authenticator;
grant usage on schema udtl_gate74 to authenticated;
grant execute on function udtl_gate74.probe() to authenticated;
