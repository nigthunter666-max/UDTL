-- Retired in 2.0. Leave all XP, reminder and moderation jobs untouched.
select cron.unschedule(jobid) from cron.job where jobname='udtl-games-99';
