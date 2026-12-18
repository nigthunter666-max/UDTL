begin;
set local lock_timeout='4s';
-- Freeze the cohort exactly once during the 1.0 cutover. Reapplying this
-- migration never admits later registrations or reassigns deleted numbers.
create table if not exists udtl_xp.launch100(
 edition int primary key check(edition=1), released timestamptz not null
);
create table if not exists udtl_xp.founder100(
 account uuid primary key references auth.users on delete cascade, serial bigint not null unique
);
create table if not exists udtl_xp.pair100(
 id uuid primary key default gen_random_uuid(), pair uuid not null references udtl_social.connections(ticket) on delete cascade,
 author uuid not null references auth.users on delete cascade, kind text not null check(kind in ('send','want')),
 cat text not null, title text not null, norm text not null, made timestamptz not null default now()
);
create unique index if not exists wish100 on udtl_xp.pair100(pair,cat,norm) where kind='want';
create unique index if not exists send100 on udtl_xp.pair100(pair,author,cat,norm) where kind='send';
create index if not exists pair_by_author100 on udtl_xp.pair100(author,made);
alter table udtl_xp.launch100 enable row level security;
alter table udtl_xp.founder100 enable row level security;
alter table udtl_xp.pair100 enable row level security;
revoke all on udtl_xp.launch100,udtl_xp.founder100,udtl_xp.pair100 from public,anon,authenticated;
with first_release as (
 insert into udtl_xp.launch100 values (1,statement_timestamp()) on conflict do nothing returning released
)
insert into udtl_xp.founder100(account,serial)
select u.id,row_number() over (order by u.created_at,u.id) from auth.users u cross join first_release f
where u.created_at<f.released and exists(select from public.telegram_accounts a where a.user_id=u.id and a.telegram_user_id is not null);

create or replace function udtl_xp.compass100(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); ticket_id uuid; drink record; result jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if op in ('send','want','remove') then
  ticket_id:=(payload->>'pair')::uuid;
  perform 1 from udtl_social.connections where ticket=ticket_id and accepted and actor in(sender,recipient) for update;
  if not found then return '{"error":"friend"}'; end if;
  if op='remove' then
   delete from udtl_xp.pair100 where pair=ticket_id and id=(payload->>'id')::uuid;
  else
   select e.cat,e.title,e.norm into drink from udtl_private.entries21 e
     where e.id=(payload->>'photo')::uuid and e.hidden is not true;
   if not found then return '{"error":"drink"}'; end if;
   if (select count(*) from udtl_xp.pair100 where pair=ticket_id and kind=op)>=100 then return '{"error":"limit"}'; end if;
   insert into udtl_xp.pair100(pair,author,kind,cat,title,norm)
    values(ticket_id,actor,op,drink.cat,drink.title,drink.norm) on conflict do nothing;
  end if;
 elsif op is null or op not in ('brief','list') then return '{"error":"invalid"}';
 end if;
 select jsonb_build_object('serial',(select serial from udtl_xp.founder100 where account=actor),
  'duels',(select count(*) from udtl_xp.duels97 d join udtl_social.connections c on c.ticket=d.pair
    where c.accepted and actor in(d.host,d.guest) and d.phase in ('pending','active') and d.ends>now()),
  'tasting',(select count(*) from udtl_xp.taste99 t join udtl_social.connections c on c.ticket=t.pair
    where c.accepted and actor in(t.host,t.guest) and not t.closed and t.done is null and t.opened>now()-interval '48 hours'),
  'received',(select count(*) from udtl_xp.pair100 w join udtl_social.connections c on c.ticket=w.pair
    where c.accepted and actor in(c.sender,c.recipient) and w.kind='send' and w.author<>actor)) into result;
 if op='brief' then return result; end if;
 -- Use only confirmed friends and their already visible catalogue photo keys.
 with peers as (
  select c.ticket,m.account,coalesce(nullif(trim(m.nickname),''),'Друг') as nickname
  from udtl_social.connections c join udtl_social.members m on
   m.account=case when c.sender=actor then c.recipient else c.sender end
  where c.accepted and actor in(c.sender,c.recipient)
 )
 select result||jsonb_build_object('people',coalesce((
  select jsonb_agg(jsonb_build_object('pair',p.ticket,'name',p.nickname,'images',coalesce((
   select jsonb_agg(e.id) from udtl_private.entries21 e where e.uid=p.account and e.hidden is not true),'[]'))
   order by p.nickname,p.ticket) from peers p),'[]'),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'pair',w.pair,'cat',w.cat,'name',w.title,
    'kind',w.kind,'mine',w.author=actor) order by w.made desc,w.id)
    from udtl_xp.pair100 w join peers p on p.ticket=w.pair),'[]')) into result;
 return result;
exception when invalid_text_representation then return '{"error":"invalid"}';
end $$;
revoke all on function udtl_xp.compass100(text,jsonb) from public,anon,authenticated;
grant execute on function udtl_xp.compass100(text,jsonb) to authenticated;
create or replace function public.udtl_compass100(op text default 'list',payload jsonb default '{}')
returns jsonb language sql security invoker set search_path=''
return udtl_xp.compass100(op,payload);
revoke all on function public.udtl_compass100(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_compass100(text,jsonb) to authenticated;
commit;
