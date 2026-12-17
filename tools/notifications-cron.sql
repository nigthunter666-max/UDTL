-- After enabling pg_cron, pg_net and provisioning the two private Vault entries.
-- Use a separate test project and bot for smoke tests. Never run on the staging web server.
do $$ begin
 if (select count(*) from vault.secrets where name in ('udtl_notification_url','udtl_notification_key'))<>2
 then raise exception 'Missing notification configuration'; end if;
end $$;
select cron.schedule('udtl-notifications-94','* * * * *',$job$
 select net.http_post(
  url:=(select decrypted_secret from vault.decrypted_secrets where name='udtl_notification_url'),
  headers:=jsonb_build_object('Content-Type','application/json','x-udtl-cron',
    (select decrypted_secret from vault.decrypted_secrets where name='udtl_notification_key')),
  body:='{}'::jsonb,timeout_milliseconds:=60000);
$job$);
