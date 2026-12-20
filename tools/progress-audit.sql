-- Read only. No account IDs, social codes, images, names of people, or review bodies.
-- Source labels are needed for package and brand matching. Keep this input private.
with people as materialized (
 select t.user_id who,public.udtl_level_inputs186(t.user_id,array['self'])#>'{0,snapshot}' snap,
   udtl_xp.league99(t.user_id) league
 from public.telegram_accounts t
), users as (
 select p.*,udtl_xp.is_cover_owner(who) owner,
   (select count(*) from udtl_xp.catalogue_photos f where f.account=p.who) photos,
   (select count(*) from udtl_xp.week96 w where w.account=p.who and w.result->>'rank'='1'
     and (result->>'xp')::int>0 and (result->>'members')::int>=2) weeks,
   (select count(*) from udtl_xp.months97 w where w.account=p.who and w.result->>'rank'='1'
     and (result->>'xp')::int>0 and (result->>'members')::int>=2) months,
   (select count(*) from udtl_xp.duels97 d join udtl_social.connections c on c.ticket=d.pair and c.accepted
     where d.phase='done' and (d.host=p.who and d.home_score>d.away_score or d.guest=p.who and d.away_score>d.home_score)) won,
   (select jsonb_build_object('finished',count(*),'hits',coalesce(sum(q.exact),0),'perfect',count(*) filter(where q.exact=5))
      from udtl_xp.quiz99 q join udtl_social.connections c on c.ticket=q.pair
      where q.player=p.who and q.done is not null and c.accepted and p.who in(c.sender,c.recipient)) quiz,
   (select coalesce(max((r->>'wins')::int),0) from jsonb_array_elements(coalesce(league->'table','[]')||coalesce(league->'awards','[]')) r
     where r->>'me'='true' or not (r?'me')) wins,
   exists(select from udtl_xp.founder100 f where f.account=p.who) founder,
   coalesce((select jsonb_agg(medal order by medal) from udtl_xp.medals110 m where m.account=p.who),'[]') owned,
   (select jsonb_build_object('xp',coalesce(sum(points),0),'run',coalesce(max(run),0)) from
    udtl_xp.score96(p.who,(now() at time zone 'Europe/Moscow')::date)) board
 from people p
)
select jsonb_build_object(
 'snapshot', (snap - 'entries20' - 'photoPin' - 'photoPrism' - 'coverOwner') || jsonb_build_object(
   'entries20',coalesce((select jsonb_agg(jsonb_build_object('cat',r->'cat','name',r->'name','author','self','image',n::text,
    'grade','A','at',r->'at','xpMeta',r->'xpMeta','body',case when coalesce(trim(r->>'body'),'')='' then ''
      when r->>'body' ~ '^По сравнению с «[^»]{1,100}»[[:space:]]+' and
        length(regexp_replace(regexp_replace(r->>'body','^По сравнению с «[^»]{1,100}»[[:space:]]+',''),'[^[:alpha:]]','','g'))>=20
      then 'По сравнению с «'||substring(r->>'body' from '^По сравнению с «([^»]{1,100})»')||'» '||repeat('x',20)
      else 'ok' end) order by n)
     from jsonb_array_elements(snap->'entries20') with ordinality as x(r,n)),'[]')),
 'stored',owned,'board',board,'records',jsonb_build_object('bestRun',udtl_xp.best_run1105(who,(board->>'run')::int),'weeks',weeks,'months',months,'photos',photos,'won',won),
 'proof',jsonb_build_object('owner',owner,'receipts',owned,'serial',case when founder then 1 end,
   'earned',quiz,'league',jsonb_build_object('awards',jsonb_build_array(jsonb_build_object('wins',wins)))),
 'hasLinks',exists(select from storage.objects where bucket_id='udtl-drink-duplicates-v1' and name like 'decisions/%'),
 'revision',(select max(substring(name from '^decisions/([0-9]{12})[.]json$')::bigint)
    from storage.objects where bucket_id='udtl-drink-duplicates-v1' and name like 'decisions/%')
) sample from users;
