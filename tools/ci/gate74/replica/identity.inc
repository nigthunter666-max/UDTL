insert into public.profiles select id from auth.users;
insert into public.telegram_accounts select id from auth.users;
alter table udtl_private.entries21 enable row level security;
create table udtl_private.comments26(entry_id uuid references udtl_private.entries21(id) on delete cascade);
create table udtl_private.reactions25(entry_id uuid references udtl_private.entries21(id) on delete cascade);
grant execute on function public.udtl_tiers21(text,jsonb) to authenticated;
commit;
