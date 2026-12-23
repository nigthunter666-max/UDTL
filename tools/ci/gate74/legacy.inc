create type udtl_gate74.tier_grade as enum('S','A','B','C','D','F');
create table udtl_gate74.profiles(id uuid primary key);
create table udtl_gate74.telegram_accounts(user_id uuid not null primary key);
create table udtl_gate74.drinks(id uuid primary key,name text not null);
create table udtl_gate74.user_drink_ratings(user_id uuid not null,drink_id uuid not null,tier udtl_gate74.tier_grade not null);
create table udtl_gate74.reviews(user_id uuid not null,drink_id uuid not null,body text not null,is_hidden boolean);
create table udtl_gate74.people21(uid uuid primary key references udtl_gate74.profiles(id) on delete cascade,handle uuid not null unique default gen_random_uuid(),nick text not null default 'Участник',avatar text);
create table udtl_gate74.entries21(id uuid primary key default gen_random_uuid(),uid uuid not null references udtl_gate74.people21(uid) on delete cascade,cat text not null,title text not null,norm text generated always as (regexp_replace(replace(lower(title),'ё','е'),'[^а-яa-z0-9]+','','g')) stored,body text not null,grade text not null check(grade in ('F','D','C','B','A','S')),jpeg text not null,stamp timestamptz not null default now(),hidden boolean not null default false,unique(uid,cat,norm));

create function udtl_gate74.actor() returns uuid language sql stable set search_path='' as $$select current_setting('udtl_gate74.actor')::uuid$$;
create function udtl_gate74.udtl_is_mod() returns boolean language sql immutable set search_path='' as $$select false$$;
create function udtl_gate74.legacy(op text,args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $function$
declare u uuid:=udtl_gate74.actor(); c text:=args->>'cat'; t text:=trim(args->>'name'); b text:=trim(args->>'body'); j text:=args->>'image'; g text:=args->>'grade'; k text:=regexp_replace(replace(lower(t),'ё','е'),'[^а-яa-z0-9]+','','g'); v uuid; x jsonb;
begin
if u is null or not exists(select from udtl_gate74.telegram_accounts a where a.user_id=u) then raise exception 'telegram_required';end if;
if op='photo' then return (select to_jsonb(e.jpeg) from udtl_gate74.entries21 e where e.id=(args->>'id')::uuid and not e.hidden);end if;
if op='save' then
if (c=any(array['Энергетики','Виски','Лимонады','Кофе','Пиво','Соки','Вода','Чай','Молоко','Кисломолочные напитки','Растительные напитки','Какао','Квас','Морсы','Компоты','Смузи','Молочные коктейли','Безалкогольные коктейли','Спортивные напитки','Безалкогольное пиво','Вино','Игристое вино','Сидр','Водка','Ром','Джин','Текила','Коньяк','Бренди','Ликёры','Настойки','Вермут','Алкогольные коктейли','Медовуха','Саке']) and length(k)>0 and length(t)<=100 and jsonb_typeof(args->'body')='string' and (args->>'body'='' or (length(b) between 1 and 1200 and b ~ '[^[:space:]]')) and g in ('F','D','C','B','A','S')) is not true then raise exception 'invalid';end if;
if j is null then select e.jpeg into j from udtl_gate74.entries21 e where e.uid=u and e.cat=c and e.norm=k and not e.hidden;
elsif length(j) not between 100 and 1200000 or j not like '/9j/%' or j ~ '[^a-zA-Z0-9+/=]' or right(decode(j,'base64')::text,4)<>'ffd9' then raise exception 'bad_photo';end if;
if j is null then raise exception 'photo_required';end if;
insert into udtl_gate74.people21(uid) values(u) on conflict do nothing;
insert into udtl_gate74.entries21 as e(uid,cat,title,body,grade,jpeg) values(u,c,t,b,g,j) on conflict(uid,cat,norm) do update set body=excluded.body,grade=excluded.grade,jpeg=excluded.jpeg,stamp=now() where not e.hidden returning id into v;
if v is null then raise exception 'hidden';end if;
elsif op='profile' then
if (length(t) between 1 and 36) is not true or (j is not null and (length(j) not between 100 and 220000 or j not like '/9j/%' or j ~ '[^a-zA-Z0-9+/=]')) then raise exception 'invalid';end if;
insert into udtl_gate74.people21(uid,nick,avatar) values(u,t,j) on conflict(uid) do update set nick=excluded.nick,avatar=excluded.avatar;
elsif op='hide' and udtl_gate74.udtl_is_mod() then update udtl_gate74.entries21 set hidden=true where id=(args->>'id')::uuid;
elsif op<>'get' or op is null then raise exception 'invalid'; end if;
select jsonb_build_object('identity',jsonb_build_object('nick',coalesce(p.nick,'Участник')),'avatar',p.avatar,'mod',udtl_gate74.udtl_is_mod(),'entries20',coalesce((select jsonb_agg(jsonb_build_object('image',e.id,'name',e.title,'body',e.body,'cat',e.cat,'grade',e.grade,'at',extract(epoch from e.stamp)*1000,'author',case when e.uid=u then 'self' else a.handle::text end,'nick',a.nick) order by e.stamp) from udtl_gate74.entries21 e join udtl_gate74.people21 a on a.uid=e.uid where not e.hidden),'[]'::jsonb),'archive',coalesce((select jsonb_agg(jsonb_build_object('name',d.name,'grade',r.tier,'body',case when not w.is_hidden then w.body end)) from udtl_gate74.user_drink_ratings r join udtl_gate74.drinks d on d.id=r.drink_id left join udtl_gate74.reviews w on w.drink_id=d.id and w.user_id=u where r.user_id=u),'[]'::jsonb)) into x from (select u as who) q left join udtl_gate74.people21 p on p.uid=q.who;
return x;end$function$;
do $$begin if (select encode(sha256(convert_to(prosrc,'UTF8')),'hex') from pg_proc where oid='udtl_gate74.legacy(text,jsonb)'::regprocedure) is distinct from '5dbcc2da8e2a548440234a97fa36190b3c7241a1983f288683f22fd6b6837026' then raise exception 'wrong legacy';end if;end$$;
create function udtl_gate74.jpeg() returns text language sql immutable set search_path='' as $$select '/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDIBCQkJDAsMGA0NGDIhHCEyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMv/AABEIABAAEAMBEQACEQEDEQH/xAGiAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgsQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+gEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoLEQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/AO0oAKACgAoA/wD/2Q=='::text$$;
