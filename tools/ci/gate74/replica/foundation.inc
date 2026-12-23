begin;
do $$
begin
 if current_setting('listen_addresses')<>'' or inet_server_addr() is not null or inet_client_addr() is not null
    or current_setting('data_directory') !~ '^/tmp/gtin74[.][a-zA-Z0-9]{8}/db$'
    or current_setting('server_version_num')<>'170012' or current_user<>'postgres'
    or to_regnamespace('udtl_gate74') is null or to_regnamespace('auth') is not null
    or exists(select from pg_proc where pronamespace='public'::regnamespace)
 then raise exception 'not disposable'; end if;
end $$;
alter default privileges revoke execute on functions from public;
create schema auth;
create schema udtl_private;
create schema udtl_social;
create schema lab;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable set search_path='' as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function lab.actor(i int) returns uuid language sql immutable set search_path='' as $$
 select ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid where i between 1 and 32
$$;
insert into auth.users select lab.actor(i) from generate_series(1,32)i;
create table udtl_social.members(account uuid primary key,photos text[]);
create table udtl_social.connections(sender uuid,recipient uuid,accepted boolean);
create table udtl_private.moderators(id uuid primary key);
insert into udtl_private.moderators values(lab.actor(32));
