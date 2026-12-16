-- UDTL. Для уже установленной истории XP. Выполните целиком в новом запросе.
-- Исправляет только сравнение времени. Не вызывает удаление и не меняет отзывы.
begin;
set local lock_timeout='4s';
set local search_path=pg_catalog;

-- The original public implementation was moved into udtl_xp by reward_history.
-- Compare JSONB values directly. An epoch in ms may round-trip through JS as
-- 123.456 instead of 123.456000. Keep every significant decimal and exact ISO text.
do $patch$
declare
  target regprocedure := 'udtl_xp.udtl_delete_review(jsonb)'::regprocedure;
  old_test constant text := $old$previous->>'at' is distinct from args->>'at'$old$;
  new_test constant text := $new$coalesce(previous->'at','null'::jsonb) is distinct from args->'at'$new$;
  original constant text := 'f580e74188153ff4f9fdbd7b7ce1311d';
  patched constant text := '0f1418800e468d837920768e57b9238c';
  fingerprint text;
  statement text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  if to_regprocedure('public.udtl_delete_review(jsonb)') is null
     or to_regclass('udtl_xp.receipts') is null then
    raise exception 'review_history_required';
  end if;
  -- Only rewrite the shipped body. Keep its ownership, grants and security settings.
  select md5(replace(p.prosrc,chr(13),'')),pg_get_functiondef(p.oid)
    into strict fingerprint,statement
    from pg_proc p where p.oid=target and p.prosecdef and p.proowner=current_user::regrole;
  if fingerprint=patched then return; end if;
  if fingerprint<>original or strpos(statement,old_test)=0 then
    raise exception 'unexpected_review_implementation';
  end if;
  execute replace(statement,old_test,new_test);
  if (select md5(replace(p.prosrc,chr(13),'')) from pg_proc p where p.oid=target)
     is distinct from patched then
    raise exception 'review_timestamp_update_failed';
  end if;
end $patch$;
notify pgrst,'reload schema';
commit;
select 'REVIEW_TIME_OK' as udtl_review_update;
