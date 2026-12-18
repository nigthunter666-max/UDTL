begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.flags99(
 account uuid references auth.users on delete cascade, kind text check(kind in('tasting','finish')),
 enabled boolean not null, since timestamptz not null default now(),primary key(account,kind)
);
create table if not exists udtl_xp.sent99(
 account uuid references auth.users on delete cascade,kind text,event uuid,
 pair uuid not null references udtl_social.connections(ticket) on delete cascade,
 reserved timestamptz not null default now(),primary key(account,kind,event)
);
alter table udtl_xp.flags99 enable row level security;
alter table udtl_xp.sent99 enable row level security;
revoke all on udtl_xp.flags99,udtl_xp.sent99 from public,anon,authenticated;
create or replace function udtl_xp.alerts99(topic text,onoff boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'authentication required'; end if;
 if not exists(select from public.telegram_accounts where user_id=actor and telegram_user_id is not null)
 then return '{"error":"unlinked"}'; end if;
 if topic is not null then
  if topic not in ('finish','tasting') or onoff is null then return '{"error":"invalid"}'; end if;
  insert into udtl_xp.flags99 as f(account,kind,enabled) values(actor,topic,onoff)
   on conflict(account,kind) do update set enabled=excluded.enabled,since=now() where f.enabled<>excluded.enabled;
 end if;
 return jsonb_build_object('flags',coalesce((select jsonb_object_agg(kind,enabled) from udtl_xp.flags99 where account=actor),'{}'));
end $$;
revoke all on function udtl_xp.alerts99(text,boolean) from public,anon,authenticated;
grant execute on function udtl_xp.alerts99(text,boolean) to authenticated;
create or replace function public.udtl_alerts99(topic text default null,onoff boolean default null)
returns jsonb language sql security invoker set search_path=''
return udtl_xp.alerts99(topic,onoff);
revoke all on function public.udtl_alerts99(text,boolean) from public,anon,authenticated;
grant execute on function public.udtl_alerts99(text,boolean) to authenticated;

-- Opt-in is checked again when the worker claims the batch. No votes, names or chat IDs in the outbox.
create or replace function udtl_xp.pending99()
returns table(recipient_id uuid,topic text,event_id uuid,link uuid) language sql stable security invoker set search_path='' as $$
 with events as (
  select f.account,f.kind,t.id,t.pair,t.opened stamp from udtl_xp.flags99 f join udtl_xp.taste99 t on t.guest=f.account
   where f.kind='tasting' and f.enabled and t.opened>=f.since and t.opened>now()-interval '24 hours'
     and t.b is null and t.done is null and not t.closed
  union all
  select f.account,f.kind,d.id,d.pair,d.ends from udtl_xp.flags99 f join udtl_xp.duels97 d on f.account in(d.host,d.guest)
   where f.kind='finish' and f.enabled and d.phase='done' and d.ends>=f.since and d.ends<=now() and d.ends>now()-interval '24 hours'
 )
 select e.account,e.kind,e.id,e.pair from events e join udtl_social.connections c on c.ticket=e.pair and c.accepted
 join public.telegram_accounts t on t.user_id=e.account and t.telegram_user_id is not null
 where not exists(select from udtl_xp.sent99 s where s.account=e.account and s.kind=e.kind and s.event=e.id)
 order by e.stamp,e.id limit 10
$$;
revoke all on function udtl_xp.pending99() from public,anon,authenticated;
create or replace function udtl_xp.claim99()
returns jsonb language sql volatile security invoker set search_path='' as $$
 with reservations as (
  insert into udtl_xp.sent99(account,kind,event,pair) select * from udtl_xp.pending99()
   on conflict do nothing returning account,kind,event
 )
 select coalesce(jsonb_agg(jsonb_build_object('chat',t.telegram_user_id::text,'kind',r.kind,'event',r.event)),'[]')
 from reservations r join public.telegram_accounts t on t.user_id=r.account
$$;
revoke all on function udtl_xp.claim99() from public,anon,authenticated;
commit;
