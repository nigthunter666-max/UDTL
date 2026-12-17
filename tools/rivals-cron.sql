begin;
do $check$
begin
 if coalesce(current_setting('cron.timezone',true),'') not in ('GMT','UTC','Etc/UTC')
   or (select count(*) from vault.decrypted_secrets where name='udtl_notification_key' and length(decrypted_secret)>=32)<>1
   or (select count(*) from vault.decrypted_secrets where name='udtl_notification_url'
        and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/udtl-notifications$')<>1
 then raise exception 'Check UTC cron and the existing notification configuration'; end if;
end $check$;
select cron.schedule('udtl-rivals-97','* * * * *',$job$
 select udtl_xp.tick97();
 select net.http_post(
  url:=(select replace(decrypted_secret,'/udtl-notifications','/udtl-rivals') from vault.decrypted_secrets
    where name='udtl_notification_url' and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/udtl-notifications$'),
  headers:=jsonb_build_object('Content-Type','application/json','x-udtl-cron',
    (select decrypted_secret from vault.decrypted_secrets where name='udtl_notification_key')),
  body:='{}'::jsonb,timeout_milliseconds:=60000)
 where exists(select from udtl_xp.news97 where reserved is null);
$job$);
commit;
