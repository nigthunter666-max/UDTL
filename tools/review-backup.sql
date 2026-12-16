-- UDTL 0.75.1. Отдельный запрос ДО включения удаления.
-- Сохраняет одну закрытую копию в том же проекте и проверяет восстановление.
-- Не запускайте вместе с установкой. Снимок содержит личные данные и фото.
-- Для отдельной копии на устройстве см. RELEASE.md. Не передавайте архив в чат.
begin isolation level repeatable read;
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='4s';
set local statement_timeout='45s';
-- Отказ вместо молчаливого пропуска строк при фильтрации RLS.
set local row_security=off;
set local timezone='UTC';

do $preflight$
begin
  if not pg_try_advisory_xact_lock(hashtextextended('udtl-review-install',75)) then
    raise exception 'concurrent_install';
  end if;
  if to_regnamespace('udtl_review_backup_0751') is not null then
    raise exception 'backup_already_exists';
  end if;
  if to_regnamespace('udtl_xp') is not null or to_regnamespace('udtl_removal') is not null
     or to_regprocedure('public.udtl_delete_review(jsonb)') is not null then
    raise exception 'expected_pre_installation_database';
  end if;
end $preflight$;

-- Явный список полей. Из профилей нужны только ссылки на снимки.
create temporary view udtl_snapshot_rows as
  select 'entry' as kind, to_jsonb(e) as doc from (
    select id,uid,cat,title,norm,body,grade,jpeg,hidden,stamp from udtl_private.entries21
  ) e
  union all select 'comment',to_jsonb(c) from (
    select id,entry_id,author,body,hidden,created from udtl_private.comments26
  ) c
  union all select 'reaction',to_jsonb(r) from (
    select entry_id,actor,kind from udtl_private.reactions25
  ) r
  union all select 'photos',to_jsonb(m) from (
    select account,photos from udtl_social.members where cardinality(photos)>0
  ) m;

-- Консервативная оценка для Free. Учитываем копию, временные таблицы и запас.
do $space$
declare
  bytes bigint;
begin
  select coalesce(sum(octet_length(doc::text)+512),0) into bytes from pg_temp.udtl_snapshot_rows;
  if pg_database_size(current_database())+4*bytes>450000000 then
    raise exception 'backup_space_check_required';
  end if;
  if not exists(select from udtl_private.entries21) then
    raise exception 'check_empty_review_table';
  end if;
end $space$;

create schema udtl_review_backup_0751;
revoke all on schema udtl_review_backup_0751 from public,anon,authenticated;
create table udtl_review_backup_0751.archive(
  part bigint primary key,
  kind text not null,
  sha text not null,
  payload text not null,
  saved_at timestamptz not null default transaction_timestamp()
);
alter table udtl_review_backup_0751.archive enable row level security;
revoke all on table udtl_review_backup_0751.archive from public,anon,authenticated;
do $permissions$
begin
  if to_regrole('service_role') is not null then
    revoke all on schema udtl_review_backup_0751 from service_role;
    revoke all on table udtl_review_backup_0751.archive from service_role;
  end if;
  if exists(select from pg_roles where rolname in ('anon','authenticated','service_role')
    and (has_schema_privilege(oid,'udtl_review_backup_0751','usage')
      or has_table_privilege(oid,'udtl_review_backup_0751.archive','select'))) then
    raise exception 'check_backup_access';
  end if;
end $permissions$;

-- Одна строка на объект. Base64 нужен для переноса в CSV, это не шифрование.
insert into udtl_review_backup_0751.archive(part,kind,sha,payload)
select n,kind,encode(sha256(convert_to(n::text||':'||kind||':'||payload,'UTF8')),'hex'),payload
from (
  select row_number() over () as n,kind,
    replace(encode(convert_to(doc::text,'UTF8'),'base64'),E'\n','') as payload
  from pg_temp.udtl_snapshot_rows
) parts;

-- Восстановление только в отдельные временные таблицы, без рабочих триггеров.
create temporary table restored_entries(like udtl_private.entries21 including constraints including indexes) on commit drop;
create temporary table restored_comments(like udtl_private.comments26 including constraints including indexes) on commit drop;
create temporary table restored_reactions(like udtl_private.reactions25 including constraints including indexes) on commit drop;
create temporary table restored_photos(account uuid primary key,photos text[]) on commit drop;
-- Начало проверки архива
do $restore$
declare
  item record;
  doc jsonb;
  pos bigint := 0;
begin
  for item in select * from udtl_review_backup_0751.archive order by part loop
    pos:=pos+1;
    if item.part<>pos or item.sha<>encode(sha256(convert_to(
      item.part::text||':'||item.kind||':'||item.payload,'UTF8')),'hex') then
      raise exception 'backup_checksum_mismatch';
    end if;
    doc:=convert_from(decode(item.payload,'base64'),'UTF8')::jsonb;
    case item.kind
      when 'entry' then
        insert into pg_temp.restored_entries select * from jsonb_populate_record(null::pg_temp.restored_entries,doc);
      when 'comment' then
        insert into pg_temp.restored_comments select * from jsonb_populate_record(null::pg_temp.restored_comments,doc);
      when 'reaction' then
        insert into pg_temp.restored_reactions select * from jsonb_populate_record(null::pg_temp.restored_reactions,doc);
      when 'photos' then
        insert into pg_temp.restored_photos select * from jsonb_populate_record(null::pg_temp.restored_photos,doc);
      else raise exception 'unknown_backup_record';
    end case;
  end loop;
end $restore$;

alter table pg_temp.restored_comments add foreign key(entry_id) references pg_temp.restored_entries(id);
alter table pg_temp.restored_reactions add foreign key(entry_id) references pg_temp.restored_entries(id);

-- Сверка в обе стороны в том же снимке базы, включая JPEG и содержимое отзывов.
do $compare$
begin
  if exists(
    (select * from udtl_private.entries21 except all select * from pg_temp.restored_entries)
    union all
    (select * from pg_temp.restored_entries except all select * from udtl_private.entries21)
  ) or exists(
    (select * from udtl_private.comments26 except all select * from pg_temp.restored_comments)
    union all
    (select * from pg_temp.restored_comments except all select * from udtl_private.comments26)
  ) or exists(
    (select * from udtl_private.reactions25 except all select * from pg_temp.restored_reactions)
    union all
    (select * from pg_temp.restored_reactions except all select * from udtl_private.reactions25)
  ) or exists(
    (select account,photos from udtl_social.members where cardinality(photos)>0 except all select * from pg_temp.restored_photos)
    union all
    (select * from pg_temp.restored_photos except all select account,photos from udtl_social.members where cardinality(photos)>0)
  ) then raise exception 'backup_restore_mismatch'; end if;
end $compare$;
drop view pg_temp.udtl_snapshot_rows;
commit;

-- В результате только статус и счётчики. Содержимое архива не выводится.
select 'BACKUP_OK' as udtl_review_backup, count(*) as total_rows,
  count(*) filter(where kind='entry') as reviews,
  count(*) filter(where kind='comment') as comments,
  count(*) filter(where kind='reaction') as reactions,
  count(*) filter(where kind='photos') as photo_lists,
  round(sum(octet_length(payload))/1048576.0,2) as payload_mib,
  min(saved_at) as saved_at
from udtl_review_backup_0751.archive;
