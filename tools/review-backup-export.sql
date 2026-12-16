-- Личная копия UDTL. В результате будут все сохранённые отзывы и фотографии.
-- Не отправляйте результат или CSV в чат. Храните файл в защищённом месте.
-- В SQL Editor выберите No limit и выполните целиком, затем Export → CSV.
-- Сравните число строк с total_rows из BACKUP_OK. Частичный файл непригоден.
select part, kind, sha, payload, count(*) over () as total_rows
from udtl_review_backup_0751.archive
order by part;
