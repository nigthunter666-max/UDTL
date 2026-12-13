-- UDTL 0.5.0. Requires the catalog schema and unique (user_id, drink_id).
begin;
-- Keep raw voter IDs private. Only the server functions write votes.
revoke all on public.user_drink_ratings from public, anon, authenticated;
create index if not exists udtl_ratings_by_drink on public.user_drink_ratings(drink_id);
create function public.udtl_scores() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'votes',s.votes,'points',s.points,'mine',s.mine)),'[]'::jsonb)
 from (select r.drink_id id, count(*) votes,
 sum(case r.tier when 'S' then 6 when 'A' then 5 when 'B' then 4 when 'C' then 3 when 'D' then 2 when 'F' then 1 end) points,
 max(r.tier::text) filter(where r.user_id=(select auth.uid())) mine
 from public.user_drink_ratings r join public.drinks d on d.id=r.drink_id
 where d.status='published' and (select auth.uid()) is not null group by r.drink_id) s;
$$;
create function public.udtl_rate(item uuid, grade text) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select from public.telegram_accounts where user_id=uid) then raise exception 'login_required'; end if;
 if grade is not null and grade not in ('S','A','B','C','D','F') then raise exception 'invalid_grade'; end if;
 if not exists(select from public.drinks where id=item and status='published' for share) then raise exception 'unknown_drink'; end if;
 if grade is null then
  delete from public.user_drink_ratings where user_id=uid and drink_id=item;
 else
  insert into public.user_drink_ratings(user_id,drink_id,tier) values(uid,item,grade::public.tier_grade)
  on conflict(user_id,drink_id) do update set tier=excluded.tier;
 end if;
 return public.udtl_scores();
end $$;
revoke all on function public.udtl_scores(),public.udtl_rate(uuid,text) from public,anon,authenticated;
grant execute on function public.udtl_scores(),public.udtl_rate(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
