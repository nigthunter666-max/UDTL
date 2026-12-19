-- UDTL 1.6. Server time and confirmed ratings are the only sources of progress.
begin;
set local lock_timeout='4s';
create schema if not exists udtl_club;
revoke all on schema udtl_club from public,anon,authenticated;

create table udtl_club.rounds (
 week date not null, stage int not null check(stage between 1 and 4), slot int not null,
 a jsonb not null, b jsonb not null, winner int check(winner in (1,2)),
 primary key(week,stage,slot)
);
create table udtl_club.ballots (
 week date, stage int, slot int, actor uuid references auth.users on delete cascade,
 pick int not null check(pick in(1,2)), primary key(week,stage,slot,actor),
 foreign key(week,stage,slot) references udtl_club.rounds on delete cascade
);
create table udtl_club.picks (
 week date, actor uuid references auth.users on delete cascade, cat text not null, norm text not null,
 primary key(week,actor)
);
create table udtl_club.launch (
 month date primary key default date_trunc('month',now() at time zone 'Europe/Moscow')::date
);
insert into udtl_club.launch default values;
alter table udtl_club.launch enable row level security;
create table udtl_club.awards (
 actor uuid references auth.users on delete cascade, month date, worn boolean not null default false,
 primary key(actor,month)
);
create unique index one_frame on udtl_club.awards(actor) where worn;
create table udtl_club.follows (
 actor uuid references auth.users on delete cascade, target uuid references auth.users on delete cascade,
 primary key(actor,target), check(actor<>target)
);
create table udtl_club.posts (
 id uuid primary key default gen_random_uuid(), actor uuid not null references auth.users on delete cascade,
 created timestamptz not null default now(), body text not null check(length(body) between 1 and 1200),
 photo text, status text not null default 'live' check(status in ('live','waiting','declined')),
 board jsonb, drink text, pinned boolean not null default false, source uuid references udtl_club.posts on delete set null
);
create unique index one_pin on udtl_club.posts(actor) where pinned;
create index live_posts on udtl_club.posts(status,created desc);
create index author_posts on udtl_club.posts(actor,created desc);
create table udtl_club.hearts (
 post uuid references udtl_club.posts on delete cascade, actor uuid references auth.users on delete cascade,
 primary key(post,actor)
);
create table udtl_club.comments (
 id uuid primary key default gen_random_uuid(), post uuid not null references udtl_club.posts on delete cascade,
 actor uuid not null references auth.users on delete cascade, created timestamptz not null default now(),
 body text not null check(length(body) between 1 and 500),
 unique(post,id), parent uuid, foreign key(post,parent) references udtl_club.comments(post,id) on delete cascade
);
create index comment_thread on udtl_club.comments(post,created);
create index author_comments on udtl_club.comments(actor,created);
revoke all on all tables in schema udtl_club from public,anon,authenticated;
alter table udtl_club.rounds enable row level security;
alter table udtl_club.ballots enable row level security;
alter table udtl_club.picks enable row level security;
alter table udtl_club.awards enable row level security;
alter table udtl_club.follows enable row level security;
alter table udtl_club.posts enable row level security;
alter table udtl_club.hearts enable row level security;
alter table udtl_club.comments enable row level security;

-- A round closes lazily on the first visit after its deadline. Late votes
-- always include their original week and round. A tie favours the higher seed.
create function udtl_club.league(actor_id uuid,action text,p jsonb,today date)
returns jsonb language plpgsql set search_path='' as $$
declare
 monday date:=today-(extract(isodow from today)::int-1);
 active int:=1+(today-monday)/2;
 w date; s int; target int; lineup jsonb[]; item record;
begin
 perform pg_advisory_xact_lock(160,1);
 if action='nominate' then
  select cat,norm into item from udtl_private.entries21 where id=(p->>'id')::uuid and hidden is not true;
  if not found then return '{"error":"drink"}'; end if;
  insert into udtl_club.picks values(monday+7,actor_id,item.cat,item.norm)
   on conflict(week,actor) do update set cat=excluded.cat,norm=excluded.norm;
 end if;
 if not exists(select 1 from udtl_club.rounds where week=monday) then
  with nominees as (
    select cat,norm,count(*) votes from udtl_club.picks where week=monday group by cat,norm
  ), candidates as (
    select distinct on (cat,norm) cat,norm,title,id from udtl_private.entries21
     where hidden is not true order by cat,norm,stamp desc,id
  ), chosen as (
    select c.*,coalesce(n.votes,0) votes,md5(monday::text||c.cat||c.norm) lot
    from candidates c left join nominees n using(cat,norm) order by votes desc,lot limit 16
  ) select array_agg(jsonb_build_object('id',id,'cat',cat,'name',title) order by votes desc,lot)
   into lineup from chosen;
  if cardinality(lineup)=16 then
   insert into udtl_club.rounds(week,stage,slot,a,b)
    select monday,1,i,lineup[i],lineup[17-i] from generate_series(1,8) i;
  end if;
 end if;
 for w in select distinct week from udtl_club.rounds where winner is null and week<=monday loop
  target:=case when w=monday then active else 5 end;
  for s in 1..target-1 loop
   if exists(select 1 from udtl_club.rounds where week=w and stage=s and winner is null) then
    update udtl_club.rounds r set winner=case when
     (select sum(case pick when 2 then 1 else -1 end) from udtl_club.ballots v
       where (v.week,v.stage,v.slot)=(r.week,r.stage,r.slot))>0 then 2 else 1 end
     where r.week=w and r.stage=s and winner is null;
    if s<4 then
     insert into udtl_club.rounds(week,stage,slot,a,b)
      select w,s+1,(l.slot+1)/2,case l.winner when 1 then l.a else l.b end,case r.winner when 1 then r.a else r.b end
       from udtl_club.rounds l join udtl_club.rounds r on r.week=l.week and r.stage=l.stage and r.slot=l.slot+1
       where l.week=w and l.stage=s and l.slot%2=1 on conflict do nothing;
    end if;
   end if;
  end loop;
 end loop;
 if action='vote' then
  if (p->>'week')::date is distinct from monday or (p->>'stage')::int is distinct from active then
   return '{"error":"closed"}';
  end if;
  insert into udtl_club.ballots values(monday,active,(p->>'slot')::int,actor_id,(p->>'pick')::int)
    on conflict do nothing;
 end if;
 return jsonb_build_object('week',monday,'stage',active,'until',monday+least(active*2,7),
  'nominee',(select e.title from udtl_club.picks n join udtl_private.entries21 e using(cat,norm)
    where n.week=monday+7 and n.actor=actor_id and e.hidden is not true limit 1),
  'matches',coalesce((select jsonb_agg(to_jsonb(x) order by stage,slot) from (
   select r.stage,r.slot,r.a,r.b,r.winner,count(*) filter(where v.pick=1) home,count(*) filter(where v.pick=2) away,
    max(v.pick) filter(where v.actor=actor_id) mine from udtl_club.rounds r
     left join udtl_club.ballots v using(week,stage,slot) where r.week=monday
    group by r.week,r.stage,r.slot) x),'[]'),
  'hall',coalesce((select jsonb_agg(to_jsonb(h) order by h.week desc) from (
   select week,case winner when 1 then a else b end champion from udtl_club.rounds
   where stage=4 and winner is not null order by week desc limit 52) h),'[]'));
end $$;

-- Only active, public ratings contribute. Never return another person's
-- ratings or identifiers in the aggregate used in Replay.
create function udtl_club.stats(actor_id uuid,action text,p jsonb,today date)
returns jsonb language plpgsql set search_path='' as $$
declare
 yearly boolean:=action='replay' and p->>'period'='year';
 span interval:=case when yearly then interval '1 year' else interval '1 month' end;
 first_day date:=date_trunc(case when yearly then 'year' else 'month' end,today::timestamp)::date;
 since_time timestamptz; until_time timestamptz; data jsonb; goal int; chosen date;
begin
 if action='replay' and p->>'previous'='true' then first_day:=(first_day-span)::date; end if;
 since_time:=first_day::timestamp at time zone 'Europe/Moscow';
 until_time:=(first_day+span) at time zone 'Europe/Moscow';
 with mine as (
   select cat,norm,title,grade,stamp,position(grade in 'FDCBAS') score
    from udtl_private.entries21 where uid=actor_id and hidden is not true and stamp>=since_time and stamp<until_time
 ), peers as (
   select e.cat,e.norm,avg(position(e.grade in 'FDCBAS')) mean from udtl_private.entries21 e
    join mine m using(cat,norm) where action='replay' and e.uid<>actor_id and e.hidden is not true
     and e.stamp>=since_time and e.stamp<until_time group by e.cat,e.norm having count(distinct e.uid)>=2
 )
 select jsonb_build_object('start',first_day,'end',(first_day+span)::date,
  'count',count(*),'categories',count(distinct cat),'days',count(distinct (stamp at time zone 'Europe/Moscow')::date),
  'best',(array_agg(title order by score desc,stamp desc,title))[1],
  'grade',(array_agg(grade order by score desc,stamp desc,title))[1],
  'favorite',(select cat from mine group by cat order by count(*) desc,cat limit 1),
  'surprise',(select jsonb_build_object('name',m.title,'grade',m.grade,'avg',round((q.mean-1)*20))
    from mine m join peers q using(cat,norm) where abs(m.score-q.mean)>=1 order by abs(m.score-q.mean) desc,m.title limit 1),
  'common',(select count(*) from peers),
  'agree',(select count(*) from mine m join peers q using(cat,norm) where abs(m.score-q.mean)<1),
  'rare',(select coalesce(jsonb_agg(medal order by earned desc),'[]') from udtl_xp.medals110
     where account=actor_id and rare and earned>=since_time and earned<until_time)
 ) into data from mine;
 if action='replay' then return data; end if;
 goal:=5+extract(month from first_day)::int%3;
 perform pg_advisory_xact_lock(161,hashtext(actor_id::text));
 -- Also collect qualifying months missed while the member was away.
 insert into udtl_club.awards(actor,month)
 select actor_id,period from (
  select date_trunc('month',stamp at time zone 'Europe/Moscow')::date period,
   (stamp at time zone 'Europe/Moscow')::date day_msk,cat
  from udtl_private.entries21
  where uid=actor_id and hidden is not true and stamp<until_time
   and stamp>=((select min(month) from udtl_club.launch)::timestamp at time zone 'Europe/Moscow')
 ) r group by period having count(*)>=5+extract(month from period)::int%3
  and count(distinct day_msk)>=3 and count(distinct cat)>=2
 on conflict do nothing;
 if action='wear' then
  chosen:=(p->>'month')::date;
  if chosen is not null and not exists(select 1 from udtl_club.awards where actor=actor_id and month=chosen) then
   return '{"error":"locked"}';
  end if;
  update udtl_club.awards set worn=false where actor=actor_id and worn;
  update udtl_club.awards set worn=true where actor=actor_id and month=chosen;
 end if;
 return data||jsonb_build_object('goal',goal,'medals',coalesce((select jsonb_agg(month order by month desc)
  from udtl_club.awards where actor=actor_id),'[]'),'frame',(select month from udtl_club.awards where actor=actor_id and worn));
end $$;

-- Published boards only store row configuration and verified catalogue references.
create function udtl_club.valid_board(b jsonb) returns boolean language plpgsql stable set search_path='' as $$
declare r jsonb; n int; distinct_n int; valid_n int;
begin
 if jsonb_typeof(b) is distinct from 'object' or octet_length(b::text)>16000 then return false; end if;
 if b-array['theme','rows']<>'{}'::jsonb or
   coalesce(b->>'theme','') not in ('ocean','dawn','berry') or
   jsonb_typeof(b->'rows') is distinct from 'array' or jsonb_array_length(b->'rows') not between 2 and 8 then return false; end if;
 for r in select value from jsonb_array_elements(b->'rows') loop
  if jsonb_typeof(r) is distinct from 'object' then return false; end if;
  if r-array['name','ids','color']<>'{}'::jsonb or jsonb_typeof(r->'name') is distinct from 'string' or jsonb_typeof(r->'ids') is distinct from 'array' or length(btrim(coalesce(r->>'name',''))) not between 1 and 18
   or coalesce(r->>'color','')!~'^#[0-9A-Fa-f]{6}$' then return false; end if;
 end loop;
 select count(*),count(distinct (e.cat,e.norm)),count(e.id) into n,distinct_n,valid_n
 from jsonb_array_elements(b->'rows') row_item cross join lateral jsonb_array_elements_text(row_item->'ids') j(ref)
 left join udtl_private.entries21 e on e.id=j.ref::uuid and e.hidden is not true;
 return n between 1 and 32 and n=distinct_n and n=valid_n;
end $$;

create function udtl_club.social(actor_id uuid,action text,p jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
 owner_mode boolean:=coalesce(udtl_xp.is_cover_owner(actor_id),false);
 self_code text; target_id uuid; item_id uuid; text_body text:=btrim(p->>'body');
 photo_data text:=nullif(p->>'photo',''); state text:='live'; label text;
 scope text:=coalesce(p->>'scope','all'); data jsonb; parent_id uuid; original uuid;
begin
 select code into self_code from udtl_social.members where account=actor_id;
 if self_code is null then return '{"error":"member"}'; end if;
 if action='follow' or scope='author' then
  select account into target_id from udtl_social.members where code=p->>'code';
  if target_id is null then return '{"error":"member"}'; end if;
 end if;
 if action='follow' then
  if target_id=actor_id then return '{"error":"invalid"}'; end if;
  if p->>'on'='true' then insert into udtl_club.follows values(actor_id,target_id) on conflict do nothing;
  else delete from udtl_club.follows where actor=actor_id and target=target_id; end if;
  return '{}';
 end if;
 if action in ('publish','comment','pin') then
  perform pg_advisory_xact_lock(162,hashtext(actor_id::text));
 end if;
 if action='publish' then
  if coalesce(text_body,'')='' or length(text_body)>1200 then return '{"error":"invalid"}'; end if;
  if (select count(*) from udtl_club.posts where actor=actor_id and created>now()-interval '1 day')>=25 then return '{"error":"limit"}'; end if;
  if p?'board' and not udtl_club.valid_board(p->'board') then return '{"error":"board"}'; end if;
  if p?'source' then
   select id into original from udtl_club.posts where id=(p->>'source')::uuid and board is not null and status='live';
  end if;
  if photo_data is not null then
   if length(photo_data)>300000 or left(photo_data,4)<>'/9j/' or photo_data!~'^[A-Za-z0-9+/]+={0,2}$'
    or right(encode(decode(photo_data,'base64'),'hex'),4)<>'ffd9' then return '{"error":"photo"}'; end if;
   if not owner_mode then state:='waiting'; end if;
  end if;
  if p?'drink' then
   select title into label from udtl_private.entries21 where id=(p->>'drink')::uuid and hidden is not true;
   if label is null then return '{"error":"drink"}'; end if;
  end if;
  insert into udtl_club.posts(actor,body,photo,status,board,drink,source)
   values(actor_id,text_body,photo_data,state,p->'board',label,original) returning id into item_id;
  return jsonb_build_object('status',state,'id',item_id);
 elsif action in ('comment','like','pin','delete','moderate','thread','photo') then
  item_id:=(p->>'id')::uuid;
  select actor,status into target_id,state from udtl_club.posts where id=item_id and (status='live' or actor=actor_id or owner_mode);
  if not found then return '{"error":"missing"}'; end if;
  if action='moderate' and owner_mode and state='waiting' and p->>'decision' in ('live','declined') then
   update udtl_club.posts set status=p->>'decision',photo=case when p->>'decision'='live' then photo end
    where id=item_id and status='waiting';
  elsif action='delete' and (target_id=actor_id or owner_mode) then
   delete from udtl_club.posts where id=item_id;
  elsif action='photo' then
   return jsonb_build_object('image',(select photo from udtl_club.posts where id=item_id));
  elsif state<>'live' then return '{"error":"missing"}';
  elsif action='like' then
   if p->>'on'='true' then insert into udtl_club.hearts values(item_id,actor_id) on conflict do nothing;
   else delete from udtl_club.hearts where post=item_id and actor=actor_id; end if;
  elsif action='pin' and target_id=actor_id then
   update udtl_club.posts set pinned=false where actor=actor_id and pinned;
   if p->>'on'='true' then update udtl_club.posts set pinned=true where id=item_id; end if;
  elsif action='comment' then
   parent_id:=(p->>'parent')::uuid;
   if coalesce(text_body,'')='' or length(text_body)>500 then return '{"error":"invalid"}'; end if;
   if (select count(*) from udtl_club.comments where actor=actor_id and created>now()-interval '1 minute')>=12 then return '{"error":"limit"}'; end if;
   insert into udtl_club.comments(actor,post,parent,body) values(actor_id,item_id,parent_id,text_body);
  elsif action='thread' then
   return jsonb_build_object('comments',coalesce((select jsonb_agg(to_jsonb(t) order by t.created) from (
    select c.id,c.body,c.created,m.code,m.nickname,c.parent,c.actor=actor_id as own,
      pm.nickname replying,left(pc.body,70) quote
    from udtl_club.comments c join udtl_social.members m on m.account=c.actor
    left join udtl_club.comments pc on pc.id=c.parent left join udtl_social.members pm on pm.account=pc.actor
    where c.post=item_id order by c.created desc limit 100) t),'[]'));
  else return '{"error":"forbidden"}'; end if;
  return '{}';
 elsif action='removeComment' then
  update udtl_club.comments set body='Комментарий удалён' where id=(p->>'id')::uuid and (owner_mode or actor=actor_id);
  return '{}';
 elsif action<>'feed' then return '{"error":"invalid"}';
 end if;


 select coalesce(jsonb_agg(to_jsonb(t) order by t.fixed desc,t.score desc,t.created desc,t.id),'[]') into data
 from (
  select q.id,q.created,q.body,q.photo is not null as photo,q.status,q.board,q.drink,q.pinned,
   q.actor=actor_id as own,m.code,m.nickname,ap.month as frame,orig.nickname as source,
   f.actor is not null as following,coalesce(liked.mine,false) as liked,liked.total likes,talk.total replies,
   (scope in ('mine','author') and q.pinned) fixed,
   case when scope='popular' then liked.total+talk.total else 0 end score
  from udtl_club.posts q join udtl_social.members m on m.account=q.actor
   left join udtl_club.awards ap on ap.actor=q.actor and ap.worn
   left join udtl_club.follows f on f.actor=actor_id and f.target=q.actor
   left join udtl_club.posts src on src.id=q.source and src.status='live'
   left join udtl_social.members orig on orig.account=src.actor
   cross join lateral (select count(*) total,bool_or(actor=actor_id) mine from udtl_club.hearts where post=q.id) liked
   cross join lateral (select count(*) total from udtl_club.comments where post=q.id) talk
  where case scope
   when 'waiting' then owner_mode and q.status='waiting'
   when 'mine' then q.actor=actor_id
   when 'author' then q.actor=target_id and q.status='live'
   when 'following' then f.actor is not null and q.status='live'
   when 'boards' then q.board is not null and q.status='live'
   when 'popular' then q.status='live' and q.drink is not null and q.created>=now()-interval '7 days'
   when 'mentions' then q.status='live' and (q.body ~ ('@'||self_code||'([^0-9]|$)') or exists(
    select 1 from udtl_club.comments c where c.post=q.id and c.body ~ ('@'||self_code||'([^0-9]|$)')))
   else q.status='live' end
  order by fixed desc,score desc,q.created desc,q.id limit 15 offset least(10000,greatest(0,(p->>'offset')::int))
 ) t;
 return jsonb_build_object('posts',data,'me',self_code,'owner',owner_mode,
  'waiting',case when owner_mode then (select count(*) from udtl_club.posts where status='waiting') else 0 end,
  'friends',coalesce((select jsonb_agg(jsonb_build_object('code',m.code,'name',m.nickname) order by m.nickname)
    from udtl_social.connections c join udtl_social.members m on m.account=case when c.sender=actor_id then c.recipient else c.sender end
    where c.accepted and actor_id in(c.sender,c.recipient)),'[]'),
  'following',coalesce((select jsonb_agg(m.code) from udtl_club.follows f join udtl_social.members m on m.account=f.target where f.actor=actor_id),'[]'));
end $$;

create function public.udtl_club160(op text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); day_msk date:=(statement_timestamp() at time zone 'Europe/Moscow')::date;
begin
 if uid is null then raise exception 'authentication required'; end if;
 if op is null or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>330000 then return '{"error":"invalid"}'; end if;
 if op in ('league','nominate','vote') then return udtl_club.league(uid,op,payload,day_msk); end if;
 if op in ('season','wear','replay') then return udtl_club.stats(uid,op,payload,day_msk); end if;
 if op='badge' then
  return (select jsonb_build_object('frame',a.month,'pin',left(q.body,84),'code',m.code)
    from udtl_social.members m left join udtl_club.awards a on a.actor=m.account and a.worn
     left join udtl_club.posts q on q.actor=m.account and q.pinned and q.status='live'
    where case when payload?'code' then m.code=payload->>'code' else m.account=uid end);
 end if;
 return udtl_club.social(uid,op,payload);
exception when invalid_text_representation or check_violation or foreign_key_violation or not_null_violation
 or invalid_parameter_value or numeric_value_out_of_range or invalid_datetime_format or datetime_field_overflow then
 return '{"error":"invalid"}';
end $$;
revoke all on all functions in schema udtl_club from public,anon,authenticated;
revoke all on function public.udtl_club160(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_club160(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
