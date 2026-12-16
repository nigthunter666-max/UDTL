'use strict';
// Standalone first installation for SQL Editor. Never include a later migration
// by glob and never expose the intermediate RPCs between transactions.
const fs=require('node:fs'),path=require('node:path');
const sources=[
 '20261215000000_udtl_experience',
 '20261215010000_udtl_xp_origin',
 '20261215180000_udtl_delete_review',
 '20261215190000_udtl_taste',
 '20261216000000_udtl_reward_history',
 '20261216093500_udtl_review_timestamp',
 '20261217020000_udtl_optional_taste'
];
function body(name){
 const sql=fs.readFileSync(path.join(__dirname,'../supabase/migrations',name+'.sql'),'utf8')
  .replace(/\nselect 'REVIEW_TIME_OK' as udtl_review_update;\s*$/, '\n');
 const match=sql.match(/^begin;\nset local lock_timeout='4s';\n([\s\S]+)\nnotify pgrst,'reload schema';\ncommit;\s*$/m);
 if(!match||!sql.endsWith(match[0])||!/^(?:--[^\n]*\n)*$/.test(sql.slice(0,match.index))||
    /^\s*(begin|commit|rollback|end transaction|start transaction)\s*;/im.test(match[1]))
  throw Error('Review transaction boundaries in '+name);
 return '-- '+name+'\n'+match[1].trim()
}
const preflight=`-- UDTL. Первая установка. Сформировано командой node tools/review-install.cjs
-- Запускайте файл целиком. По умолчанию изменения будут отменены в конце проверки.
-- До включения убедитесь, что резервная копия базы восстанавливается.
-- Не запускайте поверх ранее установленных функций опыта или удаления.
begin;
set local lock_timeout='4s';
set local statement_timeout='30s';
set local search_path=pg_catalog;

do $check$
declare
  entries regclass := 'udtl_private.entries21'::regclass;
  replies regclass := 'udtl_private.comments26'::regclass;
  reactions regclass := 'udtl_private.reactions25'::regclass;
  source text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  if to_regnamespace('udtl_xp') is not null or to_regnamespace('udtl_removal') is not null
     or exists(select from pg_proc where pronamespace='public'::regnamespace
               and proname in ('udtl_delete_review','udtl_xp57')) then
    raise exception 'existing_installation_requires_review';
  end if;
  -- Resolve the signatures and dependencies without calling a production RPC.
  select lower(replace(prosrc,'"','')) into source from pg_proc
    where oid=to_regprocedure('public.udtl_tiers21(text,jsonb)')
    and proargnames[1]='op' and proargnames[2]='args'
    and prorettype in ('json'::regtype,'jsonb'::regtype);
  if source is null or strpos(source,'entries21')=0 or strpos(source,'entries20')=0
     or not exists(select from pg_proc where pronamespace='public'::regnamespace
       and proname='udtl_discuss26' and lower(prosrc) like '%entries21%'
       and lower(prosrc) like '%comments26%' and lower(prosrc) like '%reactions25%') then
    raise exception 'check_catalogue_and_discussion_contract';
  end if;
  -- The photo handle must be the entry UUID, never its JPEG. Accept a
  -- JSON object member or a SELECT alias. Unfamiliar expressions need review.
  if source !~ $rx$'image'[[:space:]]*,[[:space:]]*[(]*([a-z0-9_]+[.])?id([[:space:]]|[,):])$rx$
     and source !~ $rx$([.[:space:],])id(::text)?[[:space:]]+(as[[:space:]]+)?image([[:space:]]|[,)]|$)$rx$ then
    raise exception 'check_entries20_image_mapping';
  end if;
  if to_regprocedure('auth.uid()') is null
     or to_regclass('udtl_social.connections') is null or to_regclass('udtl_social.members') is null
     or to_regclass('public.telegram_accounts') is null then
    raise exception 'missing_auth_or_social_tables';
  end if;
  if exists(select from (values
      ('public.telegram_accounts'::regclass,'user_id','uuid'::regtype),
      ('udtl_social.connections','sender','uuid'),('udtl_social.connections','recipient','uuid'),
      ('udtl_social.connections','accepted','boolean'),('udtl_social.members','account','uuid'),
      ('udtl_social.members','photos','text[]')
    ) v(tbl,col,typ) where not exists(select from pg_attribute where attrelid=v.tbl
       and attname=v.col and atttypid=v.typ and not attisdropped)) then
    raise exception 'check_account_and_social_columns';
  end if;
  perform uid,id,title,cat,grade,body,stamp,jpeg from udtl_private.entries21 limit 0;
  if exists(select from (values (entries,'uid'),(entries,'id'),(replies,'entry_id'),(reactions,'entry_id')) v(tbl,col)
      where not exists(select from pg_attribute where attrelid=v.tbl and attname=v.col
                       and atttypid='uuid'::regtype and not attisdropped))
     or not exists(select from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid
       where c.conrelid=entries and c.contype='p' and a.attname='id' and c.conkey=array[a.attnum]) then
    raise exception 'unexpected_entry_key';
  end if;
  if exists(select from pg_trigger where tgrelid in (entries,replies,reactions) and not tgisinternal)
     or exists(select from pg_class where oid in (entries,replies,reactions)
               and (relkind<>'r' or relhassubclass or relhasrules)) then
    raise exception 'check_review_triggers_and_rules';
  end if;
  -- Require exactly the two validated incoming cascades from the supplied schema.
  -- bind_storage also checks the column pairs against the parent primary key.
  if (select count(*) from pg_constraint where contype='f'
      and confrelid in (entries,replies,reactions))<>2
     or exists(select from pg_constraint where contype='f' and confrelid=entries
              and (confdeltype<>'c' or not convalidated)) then
    raise exception 'check_incoming_review_references';
  end if;
end $check$;`;
const finish=`-- entries20.image and the discussion key both refer to entries21.id.
select udtl_removal.bind_storage(
  'udtl_private.entries21','uid','id','id',
  'udtl_private.comments26','entry_id','udtl_private.reactions25','entry_id'
);

do $verify$
declare
  deletion regprocedure := 'public.udtl_delete_review(jsonb)'::regprocedure;
  ratings regprocedure := 'public.udtl_xp57(text,jsonb,boolean)'::regprocedure;
begin
  if to_regclass('udtl_xp.receipts') is null
     or not has_function_privilege('authenticated',deletion,'execute')
     or not has_function_privilege('authenticated',ratings,'execute')
     or has_function_privilege('anon',deletion,'execute')
     or has_function_privilege('anon',ratings,'execute')
     or has_schema_privilege('authenticated','udtl_removal','usage')
     or has_schema_privilege('authenticated','udtl_xp','usage')
     or has_schema_privilege('anon','udtl_removal','usage')
     or has_schema_privilege('anon','udtl_xp','usage') then
    raise exception 'check_review_privileges';
  end if;
  perform account,photo,id from udtl_removal.ratings limit 0;
  perform rating from udtl_removal.comments limit 0;
  perform rating from udtl_removal.reactions limit 0;
end $verify$;
notify pgrst,'reload schema';

-- Проверка без сохранения изменений. После проверки резервной копии и
-- результата CHECK_OK для установки замените только следующую строку на COMMIT;
ROLLBACK;

select case when to_regprocedure('public.udtl_delete_review(jsonb)') is not null
  and to_regprocedure('public.udtl_xp57(text,jsonb,boolean)') is not null
  and to_regclass('udtl_xp.receipts') is not null
  then 'INSTALLED' else 'CHECK_OK' end as udtl_review_update;
`;
function compile(){return [preflight,...sources.map(body),finish].join('\n\n')}
module.exports={compile};
if(require.main===module)fs.writeFileSync(path.join(__dirname,'review-install.sql'),compile());
