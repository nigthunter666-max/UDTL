-- Disposable replica only. Existing test decisions are independently attested below.
begin;
create role lab_curator nologin;
create role lab_resolver nologin;
create table lab.evidence(
 pack text not null, rev int not null, source text not null check(source in ('reviewed_seed','verified_retail','moderated')),
 ref text unique not null, name text collate "C" not null, cat text collate "C" not null,
 flavour text not null, approved boolean not null, photo text not null check(photo ~ '^[0-9a-f]{64}$'),
 primary key(pack,rev));
-- Only fixed lab evidence. Never infer trust from existing pins or a downloaded JPEG.
insert into lab.evidence
 select p,r,src,'fixture/'||p||'/'||r,n,'Энергетики',f,ok,
 encode(sha256(decode(udtl_gate74.jpeg(),'base64')),'hex')
 from (values
 ('04600494223013','Adrenaline Rush Оригинальный.','classic','reviewed_seed',1,true),
 ('04600494223013','Adrenaline Rush Оригинальный.','classic','moderated',2,true),
 ('04600494694202','Adrenaline Rush','classic','verified_retail',1,true),
 ('04600494694202','Adrenaline Rush','classic','moderated',2,true),
 ('04600494694202','Adrenaline Rush','classic','moderated',3,false),
 ('04600494699481','Adrenaline Rush Zero Sugar','zero','reviewed_seed',1,true),
 ('04600494699481','Adrenaline Rush Zero Sugar','zero','moderated',2,true),
 ('04600494699481','Adrenaline Rush Zero Sugar','zero','moderated',3,false),
 ('04600494699481','Adrenaline Rush Zero Sugar','zero','moderated',5,false),
 ('04600494699481','Adrenaline Rush Zero Sugar','zero','moderated',4,true)
 ) v(p,n,f,src,r,ok);
create table lab.history(pack text, rev int, recorded timestamptz not null default clock_timestamp(),
 primary key(pack,rev),foreign key(pack,rev) references lab.evidence);
insert into lab.history(pack,rev)
 select p.pack,p.rev from lab.pins p join lab.evidence e using(pack,rev)
 where p.title=e.name and p.category=e.cat and p.flavour=e.flavour and p.approved=e.approved;
do $$begin perform lab.check_ok((select count(*)=3 from lab.history),'initial fixture');end$$;
create function lab.seal() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and tg_table_name='pins' then
  if new.pack=old.pack and new.rev=old.rev+1 and new.ticket is null and old.ticket is null
    and new.proof is null and old.proof is null and new.flavour=old.flavour
    and exists(select from lab.history where pack=old.pack and rev=old.rev)
    and exists(select from lab.evidence e where e.pack=new.pack and e.rev=new.rev and
      e.name=new.title and e.cat=new.category and e.flavour=new.flavour and e.approved=new.approved)
  then insert into lab.history(pack,rev) values(new.pack,new.rev);return new;end if;
 end if;
 raise exception 'sealed';
end$$;
create trigger sealed before insert or update or delete on lab.pins for each row execute function lab.seal();
create trigger sealed before insert or update or delete on lab.evidence for each row execute function lab.seal();
create trigger sealed before update or delete on lab.history for each row execute function lab.seal();
create function lab.advance(p text,expected int) returns int language plpgsql security definer set search_path='' as $$
begin
 update lab.pins b set rev=e.rev,approved=e.approved from lab.evidence e
 where b.pack=p and b.rev=expected and e.pack=p and e.rev=expected+1;
 if not found then raise exception 'decision_changed';end if;
 return expected+1;
end$$;
create function lab.resolve(p text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('code',e.pack,'name',e.name,'cat',e.cat,'source',e.source,
   'approved',true,'photoSha',e.photo,'revision',e.rev)
 from lab.pins b join lab.history h using(pack,rev) join lab.evidence e using(pack,rev)
 where b.pack=p and b.approved and e.approved and b.category=e.cat and b.title=e.name and b.flavour=e.flavour
$$;
alter table lab.history enable row level security;
alter table lab.evidence enable row level security;
revoke all on all tables in schema lab from public,authenticated,anon,service_role,lab_curator,lab_resolver;
revoke all on all functions in schema lab from public,authenticated,anon,service_role,lab_curator,lab_resolver;
grant usage on schema lab to lab_curator,lab_resolver;
grant execute on function lab.advance(text,int) to lab_curator;
grant execute on function lab.resolve(text) to lab_resolver;
commit;
