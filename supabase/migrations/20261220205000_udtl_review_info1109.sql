-- New read-only RPC for the review list. Do not expose identities, XP flags,
-- the private photo payload, precise historical timestamps or deleted rows.
begin;
set local lock_timeout='4s';
create function public.udtl_review_info1109(ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select from public.telegram_accounts a where a.user_id=actor)
 then raise exception 'telegram_required'; end if;
 if cardinality(ids) is null or cardinality(ids)>100 then raise exception 'invalid_batch'; end if;
 return (
   with visible as (
    select e.id,e.stamp,x.own_photo,
      coalesce(x.first_ms,udtl_xp.origin1105(x.original_at)) first_ms
    from udtl_private.entries21 e
    left join udtl_xp.ratings x on x.account=e.uid and x.photo_id=e.id::text
      and x.category=e.cat and x.drink=udtl_xp.drink_id(e.cat,e.title)
    where e.id=any(ids) and not e.hidden and btrim(coalesce(e.body,''))<>''
   )
   select coalesce(jsonb_object_agg(id,jsonb_build_object(
     'photo',own_photo is true,
     'day',((case when changed then to_timestamp(first_ms/1000.0) else stamp end)
       at time zone 'Europe/Moscow')::date,
     'edited',changed
   )),'{}'::jsonb)
   from (select *,coalesce(first_ms>0 and first_ms<floor(extract(epoch from stamp)*1000),false) changed
    from visible) dated
 );
end $$;
revoke all on function public.udtl_review_info1109(uuid[]) from public,anon,authenticated;
grant execute on function public.udtl_review_info1109(uuid[]) to authenticated;
notify pgrst,'reload schema';
commit;
