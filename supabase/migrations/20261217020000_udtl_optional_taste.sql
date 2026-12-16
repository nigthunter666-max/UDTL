-- Upgrade the private rating implementation installed by reward_history.
-- Old clients may still send complete answers. No existing row is rewritten.
begin;
set local lock_timeout='4s';
set local search_path=pg_catalog;
do $patch$
declare
  target regprocedure := 'udtl_xp.udtl_xp57(text,jsonb,boolean)'::regprocedure;
  original constant text := '708371bf64bbf2f9a96d4c3e07cea822';
  patched constant text := '01db15cfd50f63611b067c8974797a00';
  fingerprint text;
  statement text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  if to_regprocedure('public.udtl_xp57(text,jsonb,boolean)') is null
     or to_regclass('udtl_xp.receipts') is null then
    raise exception 'review_history_required';
  end if;
  -- Keep the private function's owner, security settings and grants. Refuse
  -- custom versions instead of overwriting unrelated changes to XP or scans.
  select md5(replace(p.prosrc,chr(13),'')),pg_get_functiondef(p.oid)
    into strict fingerprint,statement
    from pg_proc p where p.oid=target and p.prosecdef and p.proowner=current_user::regrole;
  if fingerprint=patched then return; end if;
  if fingerprint<>original then raise exception 'unexpected_rating_implementation'; end if;

  -- Missing key means no questionnaire. Explicit JSON null, incomplete
  -- objects and invalid values still fail the original validation.
  statement:=replace(statement,'if jsonb_typeof(scores) is distinct',
    'if scores is not null then
    if jsonb_typeof(scores) is distinct');
  statement:=replace(statement,'    -- Serialize simultaneous first additions',
    '    end if;
    -- Serialize simultaneous first additions');
  -- An edit preserves previous answers. A new review after deletion must
  -- never inherit answers from the removed review.
  statement:=replace(statement,'taste=excluded.taste,',
    'taste=case when is_new then excluded.taste else coalesce(excluded.taste,x.taste) end,');
  statement:=replace(statement,'''tasteVersion'',1,','''tasteVersion'',1,''tasteOptional'',true,');
  execute statement;
  if (select md5(replace(p.prosrc,chr(13),'')) from pg_proc p where p.oid=target)
     is distinct from patched then
    raise exception 'optional_taste_update_failed';
  end if;
end $patch$;
notify pgrst,'reload schema';
commit;
