-- Installed by docker exec in the disposable container only.
begin;
do $$begin
 if current_database()<>'postgres' or current_setting('server_version_num')::int/10000<>17
   or exists(select from auth.users) or exists(select from storage.buckets)
   or to_regclass('udtl_private.entries21') is not null
 then raise exception 'fresh local database required';end if;
end$$;
create schema local74;
revoke all on schema local74 from public,anon,authenticated,service_role;
create table local74.receipts(
 actor uuid not null, request text not null, object_id uuid not null,
 accepted timestamptz not null default clock_timestamp(), primary key(actor,request)
);
alter table local74.receipts enable row level security;
revoke all on local74.receipts from public,anon,authenticated,service_role;
create function local74.active() returns boolean stable language sql security definer set search_path='' as $$
 select exists(select from auth.sessions where user_id=auth.uid()
  and id=(auth.jwt()->>'session_id')::uuid and (not_after is null or not_after>now()))
 and (auth.jwt()->>'exp')::bigint>extract(epoch from now())
$$;
revoke all on function local74.active() from public,anon,service_role;
grant usage on schema local74 to authenticated;
grant execute on function local74.active() to authenticated;
create policy local74_insert on storage.objects for insert to authenticated with check
 (bucket_id='private74' and name ~ ('^'||auth.uid()::text||'/[0-9a-f]{32}$') and local74.active());
create policy local74_read on storage.objects for select to authenticated using
 (bucket_id='private74' and owner_id=auth.uid()::text and local74.active());
create policy local74_delete on storage.objects for delete to authenticated using
 (bucket_id='private74' and owner_id=auth.uid()::text and local74.active());
create function public.local74_record(req text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r local74.receipts; obj uuid;
begin
 if (local74.active() and req ~ '^[0-9a-f]{32}$') is not true then raise insufficient_privilege; end if;
 perform 1 from auth.sessions where user_id=u and id=(auth.jwt()->>'session_id')::uuid for share;
 if not found then raise insufficient_privilege; end if;
 select * into r from local74.receipts where actor=u and request=req;
 if found then return to_jsonb(r); end if;
 select id into strict obj from storage.objects where bucket_id='private74'
  and owner_id=u::text and name=u::text||'/'||req;
 insert into local74.receipts(actor,request,object_id) values(u,req,obj) on conflict do nothing;
 select * into strict r from local74.receipts where actor=u and request=req;
 return to_jsonb(r);
end$$;
revoke all on function public.local74_record(text) from public,anon,service_role;
grant execute on function public.local74_record(text) to authenticated;
notify pgrst,'reload schema';
commit;
