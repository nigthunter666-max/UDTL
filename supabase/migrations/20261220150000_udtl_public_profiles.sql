-- Only the community worker can resolve a published rating or calculate
-- a member's public level. The private snapshot never leaves the worker.
begin;
set local lock_timeout='4s';
create or replace function public.udtl_profile_author1103(actor uuid, photo uuid, reply bigint default null)
returns text language sql stable security definer set search_path='' as $$
 select m.code from udtl_private.entries21 e
 left join udtl_private.comments26 c on c.entry_id=e.id and c.id=reply and c.hidden is not true
 join udtl_social.members m on m.account=case when reply is null then e.uid else c.author end
 where e.id=photo and e.hidden is not true and m.account<>actor and m.nickname is not null
   and (reply is null or nullif(trim(e.body),'') is not null)
   and exists(select from public.telegram_accounts where user_id=actor)
   and exists(select from public.telegram_accounts where user_id=m.account)
$$;

create or replace function public.udtl_profile_inputs1103(actor uuid, target text)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',m.code,'avatar',m.avatar,
   'snapshot',public.udtl_level_inputs186(m.account,array['self']) #> '{0,snapshot}')
 from udtl_social.members m
 where m.code=target and m.account<>actor and m.nickname is not null
   and exists(select from public.telegram_accounts where user_id=actor)
   and exists(select from public.telegram_accounts where user_id=m.account)
$$;
revoke all on function public.udtl_profile_author1103(uuid,uuid,bigint),public.udtl_profile_inputs1103(uuid,text) from public,anon,authenticated;
grant execute on function public.udtl_profile_author1103(uuid,uuid,bigint),public.udtl_profile_inputs1103(uuid,text) to service_role;
notify pgrst,'reload schema';
commit;
