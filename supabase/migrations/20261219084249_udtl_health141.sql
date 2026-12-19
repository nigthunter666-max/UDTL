-- Coarse client signals only. No account IDs, error text, GTINs or arbitrary labels.
-- Limit storage to 5 areas x 4 reasons. Repeated reports share a 5-minute window.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.faults141(
 area text not null check(area in ('start','save','sync','catalogue','photos')),
 reason text not null check(reason in ('server','timeout','rejected','incomplete')),
 reported timestamptz not null,
 primary key(area,reason)
);
alter table udtl_xp.faults141 enable row level security;
revoke all on udtl_xp.faults141 from public,anon,authenticated;

create or replace function public.udtl_health141(op text,section text default null,kind text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 stamp timestamptz:=date_trunc('minute',now());
begin
 if actor is null or not exists(select from public.telegram_accounts where user_id=actor) then
  raise exception 'login_required';
 end if;
 if op='report' then
  if (section in ('start','save','sync','catalogue','photos')
   and kind in ('server','timeout','rejected','incomplete')) is not true then
   raise exception 'invalid_signal';
  end if;
  insert into udtl_xp.faults141 as f(area,reason,reported) values(section,kind,stamp)
   on conflict(area,reason) do update set reported=excluded.reported
   where f.reported<=stamp-interval '5 minutes';
  return '{}'::jsonb;
 end if;
 if op<>'read' or op is null or udtl_xp.is_cover_owner(actor) is not true then
  raise exception 'forbidden';
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('area',area,'reason',reason,'at',reported)
    order by reported desc,area,reason)
   from udtl_xp.faults141 where reported>stamp-interval '24 hours'),'[]'::jsonb);
end $$;
revoke all on function public.udtl_health141(text,text,text) from public,anon,authenticated;
grant execute on function public.udtl_health141(text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
