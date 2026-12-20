-- Only the authenticated community worker can consume this private snapshot.
-- One statement reads the rating, first-save flags, deletion receipts and
-- bonuses. A public profile must never receive the raw payload.
begin;
set local lock_timeout='4s';
create or replace function public.udtl_level_inputs186(actor uuid, targets text[])
returns jsonb language sql stable security definer set search_path='' as $$
 with allowed as (
  select 'self' as id,actor as account where 'self'=any(targets)
  union all
  select m.code,m.account from udtl_social.connections c
  join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
  where c.accepted and actor in (c.sender,c.recipient) and m.code=any(targets) and m.nickname is not null
 ), peers as (
  select * from allowed where cardinality(targets) between 1 and 64
   and exists(select from public.telegram_accounts where user_id=actor)
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'snapshot',
  udtl_xp.with_history(p.account,jsonb_build_object(
   'xpNow',floor(extract(epoch from statement_timestamp())*1000)::bigint,
   'entries20',coalesce((
    select jsonb_agg(jsonb_build_object('cat',e.cat,'name',e.title,'author','self','image',e.id,
      'at',e.stamp,'grade',e.grade,'body',e.body) ||
      case when x.account is null then '{}'::jsonb else jsonb_build_object('xpMeta',jsonb_build_object(
       'first',x.first_ms,'originalAt',x.original_at,'own',x.own_photo,'added',x.added,'shared',x.shared)) end
      order by e.stamp desc,e.id)
    from udtl_private.entries21 e left join udtl_xp.ratings x on x.account=e.uid and x.photo_id=e.id::text
      and x.category=e.cat and x.drink=udtl_xp.drink_id(e.cat,e.title)
    where e.uid=p.account and e.hidden is not true),'[]'::jsonb),
   'photoGrants',coalesce((
    select jsonb_agg(jsonb_build_object('at',floor(extract(epoch from t.created_at)*1000)::bigint,
      'points',t.points+case t.n when 1 then 25 when 5 then 50 when 10 then 100 when 25 then 250 when 50 then 500 else 0 end))
    from (select f.created_at,b.points,row_number() over(order by f.created_at,f.code) n
     from udtl_xp.catalogue_photos f join udtl_xp.bonuses b using(account,award_id)
     where f.account=p.account) t),'[]'::jsonb)
  )))), '[]'::jsonb) from peers p
$$;
revoke all on function public.udtl_level_inputs186(uuid,text[]) from public,anon,authenticated;
grant execute on function public.udtl_level_inputs186(uuid,text[]) to service_role;
notify pgrst,'reload schema';
commit;
