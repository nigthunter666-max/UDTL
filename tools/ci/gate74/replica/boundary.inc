-- Applied only after unchanged RPC races 11-16. Never a deployment migration.
begin;
create table lab.results(account uuid, request text, fingerprint bytea not null, result jsonb not null,
 primary key(account,request));
alter table lab.results enable row level security;
revoke all on lab.results from public,anon,authenticated,service_role,lab_curator,lab_resolver;
create trigger sealed before update or delete on lab.results for each row execute function lab.seal();
-- Match exact bytes. Accept plain approved JPEG or its deterministic, verified Edge envelope.
create function lab.photo(j text,u uuid,q text,p text,expected text) returns boolean language plpgsql set search_path='' as $$
declare b bytea:=decode(j,'base64'); tag bytea; prefix bytea; suffix text;
begin
 if encode(sha256(b),'hex')=expected then return true;end if;
 foreach suffix in array array[':UDTL:'||p,':OFF:'||ltrim(p,'0')] loop
  tag:=convert_to('UDTL59:'||encode(sha256(convert_to(u::text||':'||q,'UTF8')),'hex')||suffix,'UTF8');
  prefix:=decode('ffd8fffe','hex')||int2send((length(tag)+2)::smallint)||tag;
  if substring(b from 1 for length(prefix))=prefix and
    encode(sha256(decode('ffd8','hex')||substring(b from length(prefix)+1)),'hex')=expected
  then return true;end if;
 end loop;
 return false;
end$$;
-- Direct legacy cannot replace a JPEG outside the same reviewed path.
do $$
declare def text:=pg_get_functiondef('lab.guard_write(jsonb,boolean)'::regprocedure);
 anchor text:='if code is null then';
begin
 if array_length(string_to_array(def,anchor),1)<>2 then raise exception 'edit anchor';end if;
 execute replace(def,anchor,anchor||' if a->>''image'' is not null then raise exception ''separate_photo'';end if;');
end$$;
alter function public.udtl_xp57(text,jsonb,boolean) set schema lab;
revoke all on function lab.udtl_xp57(text,jsonb,boolean) from public,anon,authenticated,service_role;
create function public.udtl_xp57(op text,args jsonb default '{}',catalog_photo boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); q text:=args->>'request'; p text:=args->>'code';
 f bytea; prior lab.results%rowtype; d jsonb; s jsonb; proof jsonb; a jsonb; id0 uuid;
begin
 if op='receipt' then args:=args||'{"probe":true}'::jsonb;op:='save';
 elsif op='edit_existing' then args:=args||'{"editOnly":true}'::jsonb;op:='save';end if;
 if op is distinct from 'save' then return lab.udtl_xp57(op,args,catalog_photo);end if;
 if u is null or not exists(select from public.telegram_accounts where user_id=u) then raise exception 'login_required';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,74));
 if jsonb_typeof(args) is distinct from 'object' then raise exception 'binding_required';end if;
 if p is null and not(args ?| array['request','probe','editOnly','revision']) then
   return lab.udtl_xp57(op,args,catalog_photo);
 end if;
 if jsonb_typeof(args->'request') is distinct from 'string' or q !~ '^[0-9a-f]{32}$'
   or jsonb_typeof(args->'code') is distinct from 'string' or p !~ '^[0-9]{14}$'
   or catalog_photo is not true then raise exception 'binding_required';end if;
 f:=sha256(convert_to((args-'probe')::text,'UTF8'));
 select * into prior from lab.results where account=u and request=q;
 if found then
  if prior.fingerprint<>f then raise exception 'request_conflict';end if;
  return lab.udtl_xp57('get','{}',false)||jsonb_build_object('committed',prior.result,'replay',true);
 end if;
 if args?'probe' then raise exception 'unconfirmed';end if;
 a:=args-'request'-'editOnly';
 if args->'editOnly'='true'::jsonb then
  -- Older Edge client: preserve the exact row, original JPEG, category and first credit.
  select e.id into id0 from udtl_private.entries21 e join udtl_xp.receipts r
   on r.account=e.uid and r.category=e.cat and r.drink=udtl_xp.drink_id(e.cat,e.title)
   where e.uid=u and not e.hidden and e.title collate "C"=args->>'name' and e.cat collate "C"=args->>'cat'
    and r.gtin=p and (e.jpeg=args->>'image' or exists(
       select from lab.results prev where prev.account=u and prev.result->>'entry'=e.id::text
       and prev.result->>'code'=p and prev.result->>'revision' is not null
       and lab.photo(e.jpeg,u,prev.request,p,encode(sha256(decode(args->>'image','base64')),'hex'))))
    for update of e;
  if not found then raise exception 'exact_edit_required';end if;
  a:=a-'image'-'code'-'revision';
 else
  perform 1 from lab.pins where pack=p for share;
  d:=lab.resolve(p);
  if d is null or d->>'name' is distinct from args->>'name' or d->>'cat' is distinct from args->>'cat'
   then raise exception 'binding_required';end if;
  if d->'revision' is distinct from args->'revision' then raise exception 'revision_required';end if;
  if lab.photo(args->>'image',u,q,p,d->>'photoSha') is not true then raise exception 'separate_photo';end if;
 end if;
 s:=lab.udtl_xp57('save',a,true);
 select e.id into strict id0 from udtl_private.entries21 e where e.uid=u and not e.hidden
   and e.title collate "C"=a->>'name' and e.cat collate "C"=a->>'cat';
 proof:=jsonb_build_object('request',q,'entry',id0,'code',p,'revision',a->'revision');
 insert into lab.results values(u,q,f,proof);
 return s||jsonb_build_object('committed',proof);
end$$;
revoke all on function public.udtl_xp57(text,jsonb,boolean) from public,anon,service_role;
grant execute on function public.udtl_xp57(text,jsonb,boolean) to authenticated;
commit;
