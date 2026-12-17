-- UDTL 0.94.0. Private activity, moderation history and transactional delivery.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.activity(
 id uuid primary key default gen_random_uuid(), account uuid references auth.users on delete cascade,
 kind text not null, data jsonb not null, happened timestamptz not null default clock_timestamp(), seen boolean not null default false,
 unique_key text unique, attempts int not null default 0, due timestamptz, delivered timestamptz
);
create index if not exists activity_feed on udtl_xp.activity(account,happened desc);
create index if not exists activity_due on udtl_xp.activity(due) where due is not null;
create table if not exists udtl_xp.preferences(
 account uuid primary key references auth.users on delete cascade, topics text[] not null default '{}'
);
create table if not exists udtl_xp.tickets94(
 ticket text primary key, account uuid references auth.users on delete cascade, kind text not null, data jsonb not null,
 created timestamptz default now(), resolved boolean not null default false
);
create index if not exists tickets94_by_actor on udtl_xp.tickets94(account,created desc);
create index if not exists tickets94_pending on udtl_xp.tickets94(kind,created) where not resolved;
create table if not exists udtl_xp.recover94(
 id uuid primary key, account uuid references auth.users on delete cascade, code text not null, jpeg text not null,
 expires timestamptz not null default now()+interval '24 hours'
);
alter table udtl_xp.activity enable row level security;
alter table udtl_xp.preferences enable row level security;
alter table udtl_xp.tickets94 enable row level security;
alter table udtl_xp.recover94 enable row level security;
revoke all on udtl_xp.activity, udtl_xp.preferences, udtl_xp.tickets94, udtl_xp.recover94 from public,anon,authenticated;

create or replace function udtl_xp.emit94(who uuid, topic text, payload jsonb, dedup text default null)
returns void language sql set search_path='' as $$
 insert into udtl_xp.activity(account,kind,data,unique_key,due)
 values(who,topic,payload,dedup,case when exists(select from udtl_xp.preferences where account=who and topic=any(topics)) then now() end)
 on conflict (unique_key) do nothing
$$;
revoke all on function udtl_xp.emit94(uuid,text,jsonb,text) from public,anon,authenticated;

-- A private copy is retained only for an explicitly reviewed request, never for a competing submission.
create or replace function public.udtl_decide_cover(reviewer uuid,decision text,request_id uuid,reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item udtl_xp.cover_requests%rowtype; result jsonb; info jsonb;
begin
 if not udtl_xp.is_cover_owner(reviewer) then return jsonb_build_object('error','forbidden'); end if;
 if decision='reject' and (reason is null or reason not in ('wrong','blur','privacy','crop','other'))
    or decision='approve' and reason is not null or decision not in ('reject','approve') or decision is null
 then return jsonb_build_object('error','reason'); end if;
 select * into item from udtl_xp.cover_requests where id=request_id;
 if not found then return jsonb_build_object('error','changed'); end if;
 result:=public.udtl_review_cover(reviewer,decision,request_id);
 if result->>'status' in ('approved','rejected') then
  info:=jsonb_build_object('code',item.code,'outcome',result->>'status','reason',reason,'ticket',item.id);
  if reason is distinct from 'privacy' then
   insert into udtl_xp.recover94(id,account,code,jpeg) values(item.id,item.account,item.code,item.jpeg);
  end if;
  perform udtl_xp.emit94(null,'photo',info,'review:'||item.id);
  insert into udtl_xp.photo_events(id,account,code,outcome,reason)
  values(item.id,item.account,item.code,result->>'status',reason);
 end if;
 return result;
end $$;
revoke all on function public.udtl_decide_cover(uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.udtl_decide_cover(uuid,text,uuid,text) to service_role;

create or replace function udtl_xp.photo94() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform udtl_xp.emit94(new.account,'photo',jsonb_build_object('code',new.code,'outcome',new.outcome,'reason',new.reason,'ticket',new.id),'notice:'||new.id);
 return null;
end $$;
revoke all on function udtl_xp.photo94() from public,anon,authenticated;
create or replace trigger decision94 after insert on udtl_xp.photo_events for each row execute function udtl_xp.photo94();
insert into udtl_xp.activity(id,account,kind,data,happened,seen,unique_key)
 select id,account,'photo',jsonb_build_object('code',code,'outcome',outcome,'reason',reason,'ticket',id),created_at,seen,'notice:'||id
 from udtl_xp.photo_events on conflict do nothing;

insert into udtl_xp.activity(kind,data,happened,unique_key)
 select 'photo',jsonb_build_object('code',code,'outcome',outcome,'reason',reason,'ticket',id),created_at,'review:'||id
 from udtl_xp.photo_events where outcome in ('approved','rejected') on conflict do nothing;

create or replace function udtl_xp.rollback94(event uuid) returns jsonb language plpgsql set search_path='' as $$
declare h udtl_xp.activity%rowtype; saved udtl_xp.recover94%rowtype; award uuid;
begin
 select * into h from udtl_xp.activity where id=event and kind='photo' and account is null for update;
 if not found then return jsonb_build_object('error','changed'); end if;
 select * into saved from udtl_xp.recover94 where id=(h.data->>'ticket')::uuid and expires>now() for update;
 if not found then return jsonb_build_object('error','changed'); end if;
 perform pg_advisory_xact_lock(hashtextextended(saved.code,853));
 perform pg_advisory_xact_lock(hashtextextended(saved.account::text,852));
 if exists(select from udtl_xp.cover_requests where code=saved.code and account=saved.account)
  or exists(select from udtl_xp.activity where kind='photo' and account is null and data->>'code'=saved.code and happened>h.happened)
  or (select count(*) from udtl_xp.cover_requests where account=saved.account)>=5
 then return jsonb_build_object('error','changed'); end if;
 if h.data->>'outcome'='approved' then
  delete from udtl_xp.catalogue_photos where account=saved.account and code=saved.code and jpeg=saved.jpeg returning award_id into award;
  if not found then return jsonb_build_object('error','changed'); end if;
  delete from udtl_xp.bonuses where account=saved.account and award_id=award;
 end if;
 if exists(select from udtl_xp.catalogue_photos where code=saved.code or jpeg=saved.jpeg)
 then raise unique_violation; end if;
 insert into udtl_xp.cover_requests(code,account,jpeg) values(saved.code,saved.account,saved.jpeg);
 delete from udtl_xp.recover94 where id=saved.id;
 update udtl_xp.activity set due=null,data=data||'{"withdrawn":true}'::jsonb where unique_key in ('review:'||saved.id,'notice:'||saved.id);
 perform udtl_xp.emit94(null,'photo',jsonb_build_object('code',saved.code,'outcome','reopened'));
 perform udtl_xp.emit94(saved.account,'photo',jsonb_build_object('code',saved.code,'outcome','reopened'));
 return jsonb_build_object('status','reopened');
exception when unique_violation then return jsonb_build_object('error','changed');
end $$;
revoke all on function udtl_xp.rollback94(uuid) from public,anon,authenticated;

-- Only trusted Edge functions call this dispatcher. actor is always derived from the verified JWT.
create or replace function public.udtl_hub94(actor uuid, action text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner_ok boolean:=coalesce(udtl_xp.is_cover_owner(actor),false);
 ticket_id text:=args->>'ticket'; topic text:=args->>'kind'; recipient uuid; logbook boolean:=action='history';
 prefs text[]; outcome jsonb; batch jsonb;
begin
 if actor is null then return jsonb_build_object('error','forbidden'); end if;
 if action='role' then return jsonb_build_object('owner',owner_ok); end if;
 if action='settings' then
  select coalesce(array_agg(distinct t),'{}') into prefs from jsonb_array_elements_text(args->'topics') t
    where t in ('photo','comment','friend','category','product','reaction','issue');
  insert into udtl_xp.preferences values(actor,prefs) on conflict(account) do update set topics=excluded.topics;
  update udtl_xp.activity set due=null where account=actor and due is not null and not (kind=any(prefs));
  return jsonb_build_object('topics',prefs);
 elsif action='feed' or logbook then
  if logbook and not owner_ok then return jsonb_build_object('error','forbidden'); end if;
  if not logbook and args?'seen' then
   update udtl_xp.activity set seen=true where account=actor and not seen and id in (select value::uuid from jsonb_array_elements_text(args->'seen') limit 60);
  end if;
  select jsonb_agg(item order by happened desc) into batch from (
   select happened,data||jsonb_build_object('kind',kind,'id',id,'seen',seen,'created_at',happened,
    'undo',logbook and kind='photo' and exists(select from udtl_xp.recover94 r where r.id::text=a.data->>'ticket' and r.expires>now())) as item
   from udtl_xp.activity a where (case when logbook then account is null else account=actor end)
   and (not (args?'before') or happened<(args->>'before')::timestamptz) order by happened desc limit 50
  ) x;
  return udtl_xp.cover_stats(actor)||jsonb_build_object('items',coalesce(batch,'[]'),
   'topics',coalesce((select topics from udtl_xp.preferences where account=actor),'{}'::text[]));
 elsif action='missing' then
  select jsonb_agg(k) into batch from jsonb_array_elements_text(args->'codes') k where not exists(select from udtl_xp.catalogue_photos where code=k)
    and not exists(select from udtl_xp.cover_requests where code=k and account=actor);
  return jsonb_build_object('codes',coalesce(batch,'[]'));
 elsif action='track' then
  insert into udtl_xp.tickets94(ticket,account,kind,data) values(ticket_id,actor,topic,args-'ticket'-'kind') on conflict do nothing;
  return '{}'::jsonb;
 elsif action='report' then
  perform pg_advisory_xact_lock(hashtextextended(actor::text,949));
  if exists(select from udtl_xp.tickets94 where account=actor and kind='issue' and not resolved and data->>'source'=args->>'source')
   then return jsonb_build_object('status','pending'); end if;
  if (select count(*) from udtl_xp.tickets94 where account=actor and kind='issue' and created>now()-interval '1 day')>=10
   then return jsonb_build_object('error','limit'); end if;
  ticket_id:=gen_random_uuid()::text;
  insert into udtl_xp.tickets94(ticket,account,kind,data) values(ticket_id,actor,'issue',args);
  insert into udtl_xp.owner_alerts(kind,ticket) values('issue',ticket_id);
  return jsonb_build_object('status','sent');
 end if;
 if not owner_ok then return jsonb_build_object('error','forbidden'); end if;
 if action='requested_photo' then
  select coalesce(jsonb_agg(q order by q.target desc,q.created_at,q.id),'[]') into batch from
   (select id,code,jpeg as image,created_at,id::text=ticket_id as target from udtl_xp.cover_requests
    where account<>actor order by target desc,created_at,id limit 5) q;
  return jsonb_build_object('items',batch);
 elsif action='undo' then return udtl_xp.rollback94((args->>'id')::uuid);
 elsif action='issues' then
  select jsonb_agg(data||jsonb_build_object('ticket',ticket,'created_at',created) order by created) into batch
   from (select * from udtl_xp.tickets94 where kind='issue' and not resolved order by created limit 50) t;
  return jsonb_build_object('items',coalesce(batch,'[]'),'count',(select count(*) from udtl_xp.tickets94 where kind='issue' and not resolved));
 elsif action='audit' then
  if topic='category' and args->>'outcome'='reopened' then
   update udtl_xp.tickets94 set resolved=false where ticket=ticket_id and kind=topic and resolved returning account into recipient;
  else
   update udtl_xp.tickets94 set resolved=true where ticket=ticket_id and kind=topic and not resolved returning account into recipient;
  end if;
  if not found and topic='issue' then return jsonb_build_object('error','changed'); end if;
  outcome:=args-'kind';
  if topic='issue' then
   select outcome||data into outcome from udtl_xp.tickets94 where ticket=ticket_id;
  end if;
  perform udtl_xp.emit94(null,topic,outcome,case when topic<>'category' and ticket_id is not null then topic||':'||ticket_id end);
  if recipient is not null then perform udtl_xp.emit94(recipient,topic,outcome); end if;
  return jsonb_build_object('status','ok');
 end if;
 return jsonb_build_object('error','invalid');
end $$;
revoke all on function public.udtl_hub94(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_hub94(uuid,text,jsonb) to service_role;
alter table udtl_xp.owner_alerts drop constraint if exists owner_alerts_kind_check;
alter table udtl_xp.owner_alerts add constraint owner_alerts_kind_check check(kind in ('photo','category','product','duplicate','issue'));


-- Resolve the real foreign key through the existing review views. Never trust a client-supplied recipient.
create or replace function udtl_xp.social94() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; photo_id text; source uuid:=auth.uid();
begin
 if tg_argv[0]='friend' then
  if not new.accepted then perform udtl_xp.emit94(new.recipient,'friend','{}','friend:'||new.ticket); end if;
 elsif source is not null then
  select account,photo::text into recipient,photo_id from udtl_removal.ratings where id::text=to_jsonb(new)->>tg_argv[1];
  if recipient is not null and recipient<>source then
   perform udtl_xp.emit94(recipient,tg_argv[0],jsonb_build_object('image',photo_id),
    case when tg_argv[0]='reaction' then 'reaction:'||source||':'||photo_id||':'||current_date end);
  end if;
 end if;
 return null;
end $$;
revoke all on function udtl_xp.social94() from public,anon,authenticated;
create or replace trigger friend94 after insert on udtl_social.connections for each row execute function udtl_xp.social94('friend');
do $$
declare item record; table_ref regclass; key_name name;
begin
 for item in select * from (values('comment','udtl_removal.comments'::regclass),('reaction','udtl_removal.reactions'::regclass)) t(kind,view_id)
 loop
  select distinct d.refobjid::regclass,a.attname into strict table_ref,key_name
  from pg_catalog.pg_rewrite r join pg_catalog.pg_depend d on d.objid=r.oid and d.classid='pg_rewrite'::regclass
  join pg_catalog.pg_attribute a on a.attrelid=d.refobjid and a.attnum=d.refobjsubid
  where r.ev_class=item.view_id and d.refclassid='pg_class'::regclass and d.refobjid<>item.view_id and d.refobjsubid>0;
  execute format('create or replace trigger activity94 after insert on %s for each row execute function udtl_xp.social94(%L,%L)',table_ref,item.kind,key_name);
 end loop;
end $$;

-- Internal bot transport. Pending jobs are leased, successful jobs acknowledged individually.
create or replace function public.udtl_bot94(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner_id uuid; chat text; payload jsonb; claimed jsonb;
begin
 if action='enqueue' then
  insert into udtl_xp.owner_alerts(kind,ticket) values(args->>'topic',args->>'ticket') on conflict do nothing;
  return '{}'::jsonb;
 elsif action='owner_ack' then
  return public.udtl_owner_alert(null,null,array[(args->>'id')::uuid]);
 elsif action='ack' then
  update udtl_xp.activity set delivered=now(),due=null where id=(args->>'id')::uuid and delivered is null;
  return '{}'::jsonb;
 elsif action='personal' then
  delete from udtl_xp.recover94 where expires<=now();
  with jobs as (select a.id from udtl_xp.activity a join udtl_xp.preferences p on p.account=a.account
    where a.due<=now() and a.delivered is null and a.attempts<5 and a.kind=any(p.topics)
    order by a.due limit 6 for update of a skip locked),
  leasing as (update udtl_xp.activity a set attempts=attempts+1,due=now()+interval '1 minute'*(1<<attempts)
   from jobs where jobs.id=a.id returning a.account,a.id,a.kind,a.data)
  select jsonb_agg(jsonb_build_object('id',j.id,'kind',j.kind,'outcome',j.data->>'outcome','chat',t.telegram_user_id::text))
   into payload from leasing j join public.telegram_accounts t on t.user_id=j.account;
  return jsonb_build_object('items',coalesce(payload,'[]'));
 end if;
 select o.account,t.telegram_user_id::text into owner_id,chat from udtl_xp.cover_owner o
 join public.telegram_accounts t on o.account=t.user_id where udtl_xp.is_cover_owner(o.account);
 if owner_id is null then return jsonb_build_object('error','forbidden'); end if;
 if action='owner' then
  claimed:=public.udtl_owner_alert(args->>'topic',args->>'ticket',null);
  select jsonb_agg(jsonb_build_object('id',a.id,'kind',a.kind,'ticket',a.ticket,'image',r.jpeg,'code',r.code))
   into payload from jsonb_array_elements(claimed->'items') j join udtl_xp.owner_alerts a on a.id=(j->>'id')::uuid
   left join udtl_xp.cover_requests r on a.kind='photo' and r.id::text=a.ticket and r.account<>owner_id;
  return jsonb_build_object('chat',chat,'items',coalesce(payload,'[]'));
 end if;
 if (args->>'chat') is distinct from chat then return jsonb_build_object('error','forbidden'); end if;
 if action='review' then
  return public.udtl_decide_cover(owner_id,args->>'decision',(args->>'ticket')::uuid,args->>'reason');
 elsif action='check' then
  return jsonb_build_object('pending',exists(select from udtl_xp.cover_requests where id::text=args->>'ticket' and account<>owner_id));
 end if;
 return jsonb_build_object('error','invalid');
end $$;
revoke all on function public.udtl_bot94(text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_bot94(text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
