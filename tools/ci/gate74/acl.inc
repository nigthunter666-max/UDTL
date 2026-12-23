select r.rolname,r.rolbypassrls,has_schema_privilege(r.oid,'udtl_gate74','USAGE') as usage,
 has_function_privilege(r.oid,'udtl_gate74.probe()','execute') as probe,
 (select count(*) from pg_proc p where p.pronamespace='udtl_gate74'::regnamespace and p.proname<>'probe'
 and has_function_privilege(r.oid,p.oid,'execute')) other_exec,
 (select count(*) from pg_class c where c.relnamespace='udtl_gate74'::regnamespace and c.relkind='r'
 and (has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
 or has_table_privilege(r.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN'))) table_access
from pg_roles r where rolname in ('anon','authenticated','service_role','authenticator')
and udtl_gate74.check_run('@REF@','@RUN@') order by 1;
