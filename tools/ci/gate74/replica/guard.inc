-- Review-only, one fresh disposable cluster. No live registry or historical rewrite.
begin;
create table lab.pins(
 pack text primary key check(pack ~ '^[0-9]{14}$'), rev integer not null check(rev>0),
 title text collate "C" not null, category text collate "C" not null, flavour text collate "C" not null,
 approved boolean not null, ticket text unique, proof text);
-- Synthetic decisions. A and B share one slot even with different raw keys.
insert into lab.pins values
 ('04600494223013',1,'Adrenaline Rush Оригинальный.','Энергетики','classic',true,null,null),
 ('04600494694202',1,'Adrenaline Rush','Энергетики','classic',true,null,null),
 ('04600494699481',1,'Adrenaline Rush Zero Sugar','Энергетики','zero',true,null,null),
 ('04006381333931',1,'Тест','Вода','unknown',false,null,null),
 ('04690363226269',1,'Проба','Вода','trial',true,'lab-review',repeat('1',64));
create table lab.delegation(xid xid8 primary key, account uuid not null, payload jsonb not null);
revoke all on schema lab from public,anon,authenticated,service_role;
revoke all on all tables in schema lab from public,anon,authenticated,service_role;
alter table lab.delegation enable row level security;
alter table lab.pins enable row level security;

create function lab.guard_write(a jsonb, legacy boolean) returns void language plpgsql set search_path='' as $$
declare
 u uuid:=auth.uid(); title0 text:=a->>'name'; cat0 text:=a->>'cat'; code text:=a->>'code';
 d lab.pins%rowtype; k text:=udtl_xp.drink_id(cat0,title0); keys text[];
begin
 if u is null or not exists(select from public.telegram_accounts where user_id=u)
 then raise exception 'login_required';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,74));
 if legacy then
  delete from lab.delegation where xid=pg_current_xact_id() and account=u and payload=a;
  if found then return;end if;
 end if;
 -- No-code edits require an exact visible owner row, even if its receipt is incomplete.
 if code is null then
  perform 1 from udtl_private.entries21 e where e.uid=u and not e.hidden
   and e.cat collate "C"=cat0 and e.title collate "C"=title0 and e.title=btrim(e.title) for update;
  if found then return;end if;
 end if;
 if legacy then raise exception 'exact_edit_required';end if;
 if jsonb_typeof(a->'code') is distinct from 'string' or code !~ '^([0-9]{8}|[0-9]{12,14})$'
 then raise exception 'binding_required';end if;
 select * into d from lab.pins where pack=lpad(code,14,'0') for share;
 if not found or not d.approved or d.title is distinct from title0 or d.category is distinct from cat0
 then raise exception 'binding_required';end if;
 if d.ticket is null then
  if a->'revision' is distinct from to_jsonb(d.rev) then raise exception 'revision_required';end if;
 else
  -- A staged approval must match an independent, exact fixture decision and its submitter.
  if not exists(select from udtl_xp.catalogue_additions c join udtl_xp.tickets94 t on t.ticket=c.ticket
    where c.code=d.pack and c.ticket=d.ticket and c.sha=d.proof and c.name=d.title and c.cat=d.category
      and t.account=u and not t.resolved and t.kind='product' and t.data->'revision'=to_jsonb(d.rev)
      and t.data->>'sha'=d.proof and t.data->>'code'=d.pack)
  then raise exception 'revision_required';end if;
 end if;
 keys:=case when d.flavour='classic' then array['adrenalinerush','adrenalinerushоригинальный','adrenalinerushoriginal']
       else array[k] end;
 -- Match the caller only. Preserve ambiguous history, never infer a new key.
 if exists(select from udtl_private.entries21 e where e.uid=u and e.cat=cat0 and udtl_xp.drink_id(e.cat,e.title)=any(keys))
 or exists(select from udtl_xp.ratings r where r.account=u and r.category=cat0 and r.drink=any(keys))
 or exists(select from udtl_xp.receipts r where r.account=u and
    ((r.category=cat0 and r.drink=any(keys)) or r.gtin in (select p.pack from lab.pins p where p.flavour=d.flavour))
    and (r.category<>cat0 or r.drink<>k or r.gtin is null or r.credit is null or r.credit='{}'::jsonb
         or r.credit->>'name' is distinct from title0 or r.credit->>'cat' is distinct from cat0
         or not exists(select from lab.pins p where p.pack=r.gtin and p.approved and p.flavour=d.flavour)))
 then raise exception 'identity_hold';end if;
 -- The shipped inner function strips exactly these two keys before invoking tiers21.
 insert into lab.delegation values(pg_current_xact_id(),u,a-'taste'-'code');
end $$;
revoke all on function lab.guard_write(jsonb,boolean) from public,anon,authenticated,service_role;

-- Guard only two fingerprinted calls. The inner implementation stays byte-identical.
do $$
declare r record; def text;
begin
 for r in select * from (values
 ('public.udtl_tiers21(text,jsonb)', 'if op=''save'' then', ' perform lab.guard_write(args,true);'),
 ('public.udtl_xp57(text,jsonb,boolean)', 'perform pg_advisory_xact_lock(hashtextextended(actor::text,74));', ' perform lab.guard_write(args,false);')
 ) t(sig,anchor,extra) loop
  def:=pg_get_functiondef(r.sig::regprocedure);
  if array_length(string_to_array(def,r.anchor),1)<>2 then raise exception 'anchor mismatch';end if;
  execute replace(def,r.anchor,r.anchor||r.extra);
 end loop;
end$$;
commit;
