-- UDTL. Выполните на копии структуры базы в Supabase SQL Editor.
-- Только метаданные. Запрос не вызывает функции приложения, не читает
-- строки из таблиц, не выводит исходный код функций и ничего не меняет.
with api as (
  select p.proname, p.prosrc
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('udtl_tiers21','udtl_discuss26')
), storage as (
  -- A mention is a hint for manual inspection, never a storage binding.
  select t.oid, n.nspname, t.relname,
         array_agg(distinct a.proname order by a.proname) as mentioned_by
  from pg_catalog.pg_class t
  join pg_catalog.pg_namespace n on n.oid=t.relnamespace
  join api a on strpos(lower(a.prosrc), lower(t.relname))>0
  where t.relkind in ('r','p','v') and n.nspname not like 'pg\_%'
    and n.nspname not in ('information_schema','auth','storage','vault','extensions')
  group by t.oid,n.nspname,t.relname
), readiness as (
  select to_regprocedure('public.udtl_delete_review(jsonb)') as removal,
         to_regprocedure('public.udtl_xp57(text,jsonb,boolean)') as xp
)
select jsonb_build_object(
  'catalogue', exists(select from api where proname='udtl_tiers21'),
  'discussion', exists(select from api where proname='udtl_discuss26'),
  'xp', xp is not null,
  'reports_capability', exists(
    select from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('public','udtl_xp') and p.proname='udtl_xp57' and strpos(p.prosrc,'canDeleteReview')>0
  ),
  'history', to_regclass('udtl_xp.receipts') is not null,
  'delete_rpc', removal is not null,
  'authenticated_execute', coalesce(has_function_privilege(to_regrole('authenticated'),removal,'EXECUTE'),false),
  'bindings', jsonb_build_object(
    'ratings', to_regclass('udtl_removal.ratings') is not null,
    'comments', to_regclass('udtl_removal.comments') is not null,
    'reactions', to_regclass('udtl_removal.reactions') is not null
  ),
  'candidates', coalesce((select jsonb_object_agg(format('%I.%I',s.nspname,s.relname),
    jsonb_build_object(
      'mentioned_by',s.mentioned_by,
      'columns',(select jsonb_object_agg(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod))
        from pg_catalog.pg_attribute a where a.attrelid=s.oid and a.attnum>0 and not a.attisdropped),
      'keys',(select jsonb_agg(jsonb_build_object('key',pg_catalog.pg_get_constraintdef(c.oid),
         'validated',c.convalidated) order by c.conname)
        from pg_catalog.pg_constraint c where c.conrelid=s.oid and c.contype in ('f','p','u')),
      'triggers',(select jsonb_agg(t.tgname order by t.tgname) from pg_catalog.pg_trigger t
        where t.tgrelid=s.oid and not t.tgisinternal)
    )) from storage s),'{}'::jsonb)
) as udtl_review_status from readiness;
