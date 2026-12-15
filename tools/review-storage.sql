-- Metadata only. Inspect the isolated test schema without selecting user rows.
-- Include columns without foreign keys so the owner and photo fields are visible.
select n.nspname as schema_name, t.relname as table_name, a.attname as column_name,
       pg_catalog.format_type(a.atttypid,a.atttypmod) as data_type,
       pg_catalog.pg_get_constraintdef(c.oid) as foreign_key, c.convalidated as validated
from pg_catalog.pg_class t
join pg_catalog.pg_namespace n on n.oid=t.relnamespace
join pg_catalog.pg_attribute a on a.attrelid=t.oid and a.attnum>0 and not a.attisdropped
left join pg_catalog.pg_constraint c on c.conrelid=t.oid and c.contype='f' and a.attnum=any(c.conkey)
where t.relkind in ('r','p') and n.nspname not like 'pg\_%'
  and n.nspname not in ('information_schema','auth','storage','vault','extensions')
order by n.nspname,t.relname,a.attnum;
