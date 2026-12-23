-- Only after local74 smoke, in its disposable CLI instance.
begin;
do $$begin
 if current_database()<>'postgres' or to_regclass('local74.receipts') is null or
    to_regclass('udtl_private.entries21') is not null or (select count(*) from local74.receipts)<>1
 then raise exception 'wrong fixture'; end if;
end$$;
create schema authority74;
revoke all on schema authority74 from public,anon,authenticated,service_role;
create table authority74.links(actor uuid primary key references auth.users(id), telegram bigint unique not null,
 epoch bigint not null default 1, kind text not null check(kind in ('writer','blocked')));
create table authority74.access(sid uuid primary key, actor uuid not null, epoch bigint not null,
 cap text not null default encode(sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')),'hex'));
create function authority74.bump() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='DELETE' then raise exception 'retain link';end if;
 if old.actor<>new.actor then raise exception 'immutable actor';end if;
 new.epoch:=old.epoch+1;return new;
end$$;
create trigger epoch before update or delete on authority74.links for each row execute function authority74.bump();
create table authority74.pin(code text primary key, revision int not null, approved boolean not null);
insert into authority74.pin values('04600494223013',1,true);
create table authority74.leases(actor uuid,req text,fp text not null,photo text not null,primary key(actor,req));
create table authority74.results(actor uuid,req text,fp text not null,proof jsonb not null,
 object_id uuid unique, primary key(actor,req));
create table authority74.reviews(actor uuid,code text,entry uuid not null unique,photo uuid not null unique,primary key(actor,code));
revoke all on all tables in schema authority74 from public,anon,authenticated,service_role;
create function authority74.allowed(path text,action text,object_uuid uuid) returns boolean language sql security definer stable set search_path='' as $$
 select local74.active() and exists(
  select from authority74.links l join authority74.access a using(actor,epoch)
   join authority74.leases p using(actor) left join authority74.results r using(actor,req)
  where l.actor=auth.uid() and a.sid=(auth.jwt()->>'session_id')::uuid and l.kind='writer'
   and path=l.actor::text||'/'||p.req||'/'||p.fp||'.jpg'
   and case action when 'upload' then r.req is null when 'read' then true
     when 'remove' then r.fp=p.fp and r.proof->>'terminal'='stale_map' and r.object_id=object_uuid else false end)
$$;
revoke all on all functions in schema authority74 from public,anon,authenticated,service_role;
grant usage on schema authority74 to authenticated;
grant execute on function authority74.allowed(text,text,uuid) to authenticated;
create policy seal_insert on storage.objects for insert to authenticated with check
 (bucket_id='seal74' and authority74.allowed(name,'upload',id));
create policy seal_read on storage.objects for select to authenticated using
 (bucket_id='seal74' and owner_id=auth.uid()::text and authority74.allowed(name,'read',id));
create policy seal_delete on storage.objects for delete to authenticated using
 (bucket_id='seal74' and owner_id=auth.uid()::text and authority74.allowed(name,'remove',id));

-- No application role can supply the verified subject. Edge uses a local-only server client.
create function public.fixture_gate74(u uuid,s uuid,expiry bigint,action text,capability text,
 x jsonb,fp text,photo text,obj uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a authority74.access; r authority74.results; l authority74.leases; p authority74.pin;
 q text:=x->>'request'; b text:=x->>'body'; g text:=x->>'pack'; ident jsonb; proof jsonb;
 id uuid; expected_hash text; ch text;
begin
 if (auth.role()='service_role' and expiry>extract(epoch from clock_timestamp())) is not true then raise insufficient_privilege;end if;
 perform 1 from auth.sessions where id=s and user_id=u and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then raise insufficient_privilege; end if;
 select t.* into strict a from authority74.access t join authority74.links m using(actor,epoch)
 where t.sid=s and t.actor=u and m.kind='writer' for share of t,m;
 if expiry<=extract(epoch from clock_timestamp()) then raise insufficient_privilege;end if;
 if action='auth' then return jsonb_build_object('actor',u,'epoch',a.epoch,'capability',a.cap);end if;
 if (capability=a.cap and action in ('receipt','reserve','finish','seal','cancel') and
    q~'^[a-f0-9]{32}$' and fp~'^[a-f0-9]{64}$' and g='04600494223013' and
    x=jsonb_build_object('request',q,'pack',g,'grade',x->>'grade','body',b,'bodyVersion',0,'expected',null,'version',1,'revision',1)
    and x->>'grade'~'^[SABCDF]$' and (photo is null or photo~'^[a-f0-9]{64}$')
    and length(b) between 1 and 1200) is not true then raise exception 'invalid';end if;
 select string_agg(chr(i),'') into ch from unnest(array[9,10,11,12,13,32,160,5760,8192,8193,8194,8195,
 8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279]) i;
 if btrim(b,ch)='' or (action<>'receipt' and (action='seal')<>(btrim(b,ch)<>b)) or
    (select sum(case when ascii(substr(b,i,1))>65535 then 2 else 1 end) from generate_series(1,length(b)) i)>1200
 then raise exception 'raw mismatch';end if;
 select encode(sha256(convert_to('['||string_agg(z::text,',' order by i)||']','UTF8')),'hex') into expected_hash
 from jsonb_array_elements(jsonb_build_array(1,u,q,g,1,1,null,0,x->>'grade',b,photo)) with ordinality t(z,i);
 if fp<>expected_hash then raise exception 'fingerprint';end if;
 if action<>'receipt' then
   perform pg_advisory_xact_lock(hashtextextended(u::text,74));
   select * into strict p from authority74.pin where code=g for share;
   perform pg_advisory_xact_lock(hashtextextended(u::text||':'||q,7401));
 end if;
 if expiry<=extract(epoch from clock_timestamp()) then raise insufficient_privilege;end if;
 select * into r from authority74.results where actor=u and req=q;
 if found then
   if r.fp<>fp then return '{"conflict":true}';end if;
   return r.proof;
 end if;
 select * into l from authority74.leases where actor=u and req=q;
 if found and l.fp<>fp then return '{"conflict":true}'; end if;
 if action='receipt' then return null;end if;
 ident:=jsonb_build_object('actor',u,'request',q,'fingerprint',fp);
 if action in ('cancel','seal') and photo is null and l.req is null then
    proof:=ident||jsonb_build_object('terminal','cancelled');
 elsif action='reserve' and photo is not null then
    if not p.approved or p.revision<>1 then raise exception 'revoked'; end if;
    if l.req is null then insert into authority74.leases values(u,q,fp,photo);end if;
    return jsonb_build_object('reserved',true);
 elsif action='finish' and l.fp=fp and l.photo=photo then
    select o.id into strict id from storage.objects o where o.id=obj and o.bucket_id='seal74'
      and o.owner_id=u::text and o.name=u::text||'/'||q||'/'||fp||'.jpg' for share;
    if not p.approved or p.revision<>1 then
      proof:=ident||jsonb_build_object('terminal','stale_map');
    else
      insert into authority74.reviews values(u,g,gen_random_uuid(),id) returning
       ident||jsonb_build_object('entry',entry,'first',floor(extract(epoch from clock_timestamp())*1000)::bigint,
                                   'code',g,'revision',1,'scanRevision',1) into proof;
    end if;
 else raise exception 'unsupported';end if;
 if expiry<=extract(epoch from clock_timestamp()) then raise insufficient_privilege;end if;
 insert into authority74.results values(u,q,fp,proof,id);
 return proof;
end$$;
revoke all on function public.fixture_gate74(uuid,uuid,bigint,text,text,jsonb,text,text,uuid) from public,anon,authenticated;
grant execute on function public.fixture_gate74(uuid,uuid,bigint,text,text,jsonb,text,text,uuid) to service_role;
notify pgrst,'reload schema';
commit;
