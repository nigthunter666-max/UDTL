-- Requires the existing UDTL profiles and telegram_accounts tables.
begin;
create table if not exists public.telegram_login_attempts (
  signature text primary key,
  expires_at timestamptz not null
);
alter table public.telegram_login_attempts enable row level security;
revoke all on public.telegram_login_attempts from public, anon, authenticated;
grant select, insert, delete on public.telegram_login_attempts to service_role;
create index if not exists telegram_login_attempts_expires_idx
  on public.telegram_login_attempts (expires_at);

-- Find only UDTL-managed Auth identities and provision both application rows atomically.
-- Callable only by the server, after verification of the signed Telegram payload.
create or replace function public.udtl_link_telegram_v2(
  p_telegram_id bigint, p_display_name text, p_telegram_username text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_managed boolean;
  v_linked_user uuid;
  v_email text := 'telegram-' || p_telegram_id::text || '@udtl.invalid';
begin
  if p_telegram_id is null or p_telegram_id <= 0 then
    raise exception 'Invalid Telegram identity';
  end if;
  select id, (raw_app_meta_data ->> 'telegram_id' = p_telegram_id::text)
    into v_user_id, v_managed
    from auth.users where email = v_email;
  if not found then return null; end if;
  if v_managed is distinct from true then raise exception 'Identity mismatch'; end if;

  insert into public.profiles(id, display_name)
    values (v_user_id, p_display_name) on conflict (id) do nothing;
  insert into public.telegram_accounts(user_id, telegram_user_id, telegram_username)
    values (v_user_id, p_telegram_id, p_telegram_username) on conflict do nothing;
  select user_id into v_linked_user from public.telegram_accounts
    where telegram_user_id = p_telegram_id;
  if v_linked_user is distinct from v_user_id then raise exception 'Telegram account mismatch'; end if;
  return v_user_id;
end;
$$;
revoke all on function public.udtl_link_telegram_v2(bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.udtl_link_telegram_v2(bigint, text, text) to service_role;
commit;
