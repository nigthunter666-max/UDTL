-- Retired in 1.8.0 Simplicity. Leave all XP, reminder and moderation jobs untouched.
select cron.unschedule(jobid) from cron.job where jobname='udtl-games-99';
