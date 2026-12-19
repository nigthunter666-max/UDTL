-- A grade is required. The client sends an explicit empty string for no review.
-- Update just the legacy save guard delegated to by udtl_xp57. No row rewrites.
begin;
set local lock_timeout='4s';
set local search_path=pg_catalog;
do $patch$
declare
  target regprocedure := 'public.udtl_tiers21(text,jsonb)'::regprocedure;
  required constant text := $old$length(t)<=100 and length(b) between 1 and 1200 and b ~ '[^[:space:]]' and g in ('F','D','C','B','A','S')$old$;
  optional constant text := $new$length(t)<=100 and jsonb_typeof(args->'body')='string' and (args->>'body'='' or (length(b) between 1 and 1200 and b ~ '[^[:space:]]')) and g in ('F','D','C','B','A','S')$new$;
  original text;
  statement text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  select p.prosrc, pg_get_functiondef(p.oid) into strict original,statement
   from pg_proc p where p.oid=target and p.proowner=current_user::regrole
     and p.prosecdef and p.proargnames[1:2]=array['op','args']
     and p.prorettype='jsonb'::regtype and p.prolang=(select oid from pg_language where lanname='plpgsql')
     and p.proconfig @> array['search_path=""'];
  if strpos(original,$body$b text:=trim(args->>'body');$body$)=0
     or strpos(original,$save$if op='save' then$save$)=0
     or strpos(original,'udtl_private.entries21')=0
     or to_regprocedure('public.udtl_xp57(text,jsonb,boolean)') is null
     or to_regclass('udtl_xp.receipts') is null then
    raise exception 'unexpected_catalogue_implementation';
  end if;
  if strpos(original,optional)>0 and strpos(original,required)=0 then return; end if;
  if strpos(original,optional)>0 or array_length(string_to_array(original,required),1) is distinct from 2 then
    raise exception 'unexpected_review_validation';
  end if;
  execute replace(statement,required,optional);
  if (select prosrc from pg_proc where oid=target) is distinct from replace(original,required,optional) then
    raise exception 'optional_review_update_failed';
  end if;
end $patch$;
notify pgrst,'reload schema';
commit;
