-- Only aggregate product demand. No account, location, media, token or request body.
begin;
create schema if not exists udtl_catalogue;
revoke all on schema udtl_catalogue from public, anon, authenticated;
create table if not exists udtl_catalogue.misses (
  code text primary key check (code ~ '^[0-9]{14}$' and code <> '00000000000000'),
  reason text not null check (reason in ('not_found','category','incomplete','no_photo')),
  hits bigint not null default 1,
  last_hit timestamptz not null default date_trunc('minute',now()),
  checked text not null check (checked ~ '^[0-9a-f]{64}$')
);
alter table udtl_catalogue.misses enable row level security;
revoke all on udtl_catalogue.misses from public, anon, authenticated;
create index if not exists misses_demand on udtl_catalogue.misses(hits desc,last_hit desc,code);
create index if not exists misses_checked on udtl_catalogue.misses(checked,code);

-- The authenticated edge handler constructs the payload. Clients cannot
-- set counts, mark a code resolved, supply a revision or read the queue.
create or replace function public.udtl_barcode_misses(op text, args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  revision text := args->>'revision';
  result jsonb;
  page_size constant int := 20;
begin
  if op = 'report' then
    insert into udtl_catalogue.misses as m(code,reason,checked)
    values (args->>'code',args->>'reason',revision)
    on conflict(code) do update set
      hits=m.hits+1, last_hit=excluded.last_hit, reason=excluded.reason, checked=excluded.checked
    where m.last_hit < excluded.last_hit;
  elsif op = 'resolved' then
    delete from udtl_catalogue.misses where code=args->>'code';
  elsif op = 'next' then
    select jsonb_agg(code order by code) into result from (
      select code from udtl_catalogue.misses where checked<>revision order by code limit 32
    ) candidates;
    return coalesce(result,'[]'::jsonb);
  elsif op = 'finish' then
    -- A failed batch has no effect. Repeating a completed batch is safe.
    delete from udtl_catalogue.misses
      where code in (select jsonb_array_elements_text(args->'found'));
    update udtl_catalogue.misses set checked=revision
      where checked<>revision and code in (select jsonb_array_elements_text(args->'absent'));
  elsif op = 'list' then
    select jsonb_agg(to_jsonb(m)-'last_hit' order by hits desc,last_hit desc,code) into result from (
      select code,hits,reason,last_hit,(last_hit at time zone 'UTC')::date as day
      from udtl_catalogue.misses
      order by hits desc,last_hit desc,code
      limit page_size+1 offset greatest(0,(args->>'page')::int)*page_size
    ) m;
    return coalesce(result,'[]'::jsonb);
  else
    raise exception 'invalid operation';
  end if;
  return '{}'::jsonb;
end $$;
revoke all on function public.udtl_barcode_misses(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_barcode_misses(text,jsonb) to service_role;
commit;
