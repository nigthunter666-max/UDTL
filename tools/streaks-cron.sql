-- Apply after the two 0.96 migrations and the udtl-streaks deployment.
-- The two jobs need UTC/GMT cron. No token is embedded in the command text.
begin;
do $check$
begin
 if coalesce(current_setting('cron.timezone',true),'') not in ('GMT','UTC','Etc/UTC')
   or (select count(*) from vault.decrypted_secrets where name='udtl_notification_key' and length(decrypted_secret)>=32)<>1
   or (select count(*) from vault.decrypted_secrets where name='udtl_notification_url'
        and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/udtl-notifications$')<>1
 then raise exception 'Check UTC cron and the existing notification configuration'; end if;
end $check$;
select cron.schedule('udtl-streak-96','0-4 11 * * *',$job$
 select net.http_post(
  url:=(select replace(decrypted_secret,'/udtl-notifications','/udtl-streaks') from vault.decrypted_secrets
    where name='udtl_notification_url' and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/udtl-notifications$'),
  headers:=jsonb_build_object('Content-Type','application/json','x-udtl-cron',
    (select decrypted_secret from vault.decrypted_secrets where name='udtl_notification_key')),
  body:='{}'::jsonb,timeout_milliseconds:=60000);
$job$);
-- Monday, 00:00 MSK. The second pass is safe after a successful close.
select cron.schedule('udtl-podium-96','0,5 21 * * 0',$job$
 select udtl_xp.finish96((now() at time zone 'Europe/Moscow')::date-7);
$job$);
commit;
