with x as (
 select hashtextextended(udtl_gate74.uid(@N@)::text,74) k
 where udtl_gate74.check_run('@REF@','@RUN@')
), locks as (
 select l.pid,l.granted,l.classid,l.objid,l.objsubid,x.k,act.application_name,act.xact_start
 from x join pg_locks l on l.locktype='advisory' and l.mode='ExclusiveLock'
 and l.database=(select oid from pg_database where datname=current_database())
 and l.objsubid=1 and l.classid::bigint=((x.k>>32)&4294967295)
 and l.objid::bigint=(x.k&4294967295)
 join pg_stat_activity act on act.pid=l.pid
)
select @N@ as scenario,a.k::text actor_key,pg_backend_pid() observer,a.pid holder,b.pid waiter,
 a.classid::bigint high,b.objid::bigint low,a.objsubid,
 a.xact_start holder_start,b.xact_start waiter_start,clock_timestamp() observed,
 pg_blocking_pids(b.pid) blockers
from locks a join locks b on a.pid<>b.pid
where a.granted and not b.granted and a.application_name='gate74-@N@A' and b.application_name='gate74-@N@B'
 and pg_backend_pid() not in (a.pid,b.pid) and a.pid=any(pg_blocking_pids(b.pid));
