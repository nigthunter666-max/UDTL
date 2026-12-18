begin;
set local lock_timeout='4s';
create or replace function udtl_xp.league99(actor uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with people as (
  select actor account,'Ты' as nickname,true me union all
  select m.account,coalesce(nullif(trim(m.nickname),''),'Друг'),false from udtl_social.connections c
   join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
   where c.accepted and actor in (c.sender,c.recipient)
 ), games as (
  select p.account,d.id,d.ends,date_trunc('quarter',d.ends at time zone 'Europe/Moscow')::date season,
   (case when d.host=p.account then d.home_score>d.away_score else d.away_score>d.home_score end) won
  from people p join udtl_xp.duels97 d on p.account in (d.host,d.guest)
  join udtl_social.connections c on c.ticket=d.pair and c.accepted where d.phase='done' and d.ends<=now()
 ), runs as (
  select *,count(*) filter(where not won) over(order by ends desc,id desc) block from games where account=actor
 ), streak as (select count(*) n,block from runs where won group by block),
 quarters as (select season,count(*) victories from games where account=actor and won group by season),
 today as (select date_trunc('quarter',now() at time zone 'Europe/Moscow')::date season),
 scores as (
  select p.me,p.nickname,count(g.id) games,count(*) filter(where won) wins from people p
   cross join today t left join games g on g.account=p.account and g.season=t.season group by p.account,p.me,p.nickname
 ), places as (select *,rank() over(order by wins desc) pos from scores)
 select jsonb_build_object('season',(select season from today),'streak',coalesce((select n from streak where block=0),0),
  'best',coalesce((select max(n) from streak),0),
  'awards',coalesce((select jsonb_agg(jsonb_build_object('season',season,'wins',victories) order by season desc)
    from quarters where victories>=3),'[]'),
  'table',(select jsonb_agg(to_jsonb(p) order by pos,me desc,nickname) from places p))
$$;
revoke all on function udtl_xp.league99(uuid) from public,anon,authenticated;

create or replace function udtl_xp.play99(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb:='{}'; friends jsonb; quizzes jsonb; tasting jsonb; earned jsonb;
begin
 if actor is null then raise exception 'authentication required'; end if;
 if op is distinct from 'list' then
  perform pg_advisory_xact_lock(hashtextextended(actor::text,99));
  result:=udtl_xp.move99(actor,op,payload);
  if result?'error' then return result;end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('pair',c.ticket,'name',coalesce(nullif(trim(m.nickname),''),'Друг'))
   order by m.nickname,c.ticket),'[]') into friends
 from udtl_social.connections c join udtl_social.members m on m.account=case when c.sender=actor then c.recipient else c.sender end
 where c.accepted and actor in(c.sender,c.recipient);
 -- Answers and friend grades never travel with an unplayed slot.
 with history as materialized (
  select q.* from udtl_xp.quiz99 q join udtl_social.connections c on c.ticket=q.pair
   where q.player=actor and c.accepted and actor in(c.sender,c.recipient)
 ), recent as (select * from history where done is not null order by done desc limit 30),
 visible as (select * from history where done is null union all select * from recent)
 select (select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'pair',v.pair,'opened',v.opened,'done',v.done,
   'exact',v.exact,'near',v.near,'slot',length(v.answers),'items',(
    select jsonb_agg(case when i<length(v.answers) then (v.items->i)||jsonb_build_object('guess',substr(v.answers,i+1,1))
     else (v.items->i)-'grade' end order by i)
    from generate_series(0,least(4,length(v.answers))) i
   )) order by coalesce(v.done,v.opened) desc),'[]') from visible v),
  (select jsonb_build_object('finished',count(*),'hits',coalesce(sum(exact),0),'perfect',count(*) filter(where exact=5))
    from history where done is not null)
 into quizzes,earned;
 with rooms as (
  select t.* from udtl_xp.taste99 t join udtl_social.connections c on c.ticket=t.pair
   where c.accepted and not closed and actor in(host,guest) and (done is not null or opened>now()-interval '48 hours')
 ), shown as (
  select * from rooms where done is null union all (select * from rooms where done is not null order by done desc limit 30)
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'pair',pair,'sent',host=actor,'name',title,'cat',category,
  'until',opened+interval '48 hours','done',done,'voted',(case when host=actor then a else b end) is not null)
  ||case when done is not null then jsonb_build_object('my',case when host=actor then a else b end,
    'their',case when host=actor then b else a end) else '{}'::jsonb end
  order by opened desc),'[]') into tasting from shown;
 return result||jsonb_build_object('friends',friends,'quizzes',quizzes,'earned',earned,'rooms',tasting,
  'league',udtl_xp.league99(actor),'now',now());
end $$;
revoke all on function udtl_xp.play99(text,jsonb) from public,anon,authenticated;
grant execute on function udtl_xp.play99(text,jsonb) to authenticated;
create or replace function public.udtl_play99(op text default 'list',payload jsonb default '{}')
returns jsonb language sql security invoker set search_path=''
return udtl_xp.play99(op,payload);
revoke all on function public.udtl_play99(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_play99(text,jsonb) to authenticated;
commit;
