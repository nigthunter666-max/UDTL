-- Apply once after the UDTL catalog schema. Assign verified moderator UUIDs separately in udtl_private.moderators.
begin;
create schema udtl_private;
revoke all on schema udtl_private from public,anon,authenticated;
create table udtl_private.moderators (id uuid primary key references auth.users on delete cascade);
create table udtl_private.photos(proposal_id uuid primary key references public.drink_proposals on delete cascade, jpeg text not null);
revoke all on all tables in schema udtl_private from public,anon,authenticated;
alter table public.drink_proposals
 add column proposed_description text,
 add column manufacturer text,
 add column moderator_note text,
 add column reviewed_at timestamptz,
 add column reviewed_by uuid references auth.users on delete set null,
 add column published_id uuid unique references public.drinks on delete set null;
alter table public.drinks add column manufacturer text;
revoke insert,update,delete on public.drink_proposals from public,anon,authenticated;
create function public.udtl_is_mod() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from udtl_private.moderators where id=auth.uid());
$$;
create function udtl_private.norm(v text) returns text language sql immutable set search_path='' as $$
 select trim(regexp_replace(replace(lower(coalesce(v,'')),'ё','е'),'[^[:alnum:]]+',' ','g'));
$$;
create function public.udtl_propose(title text,cat uuid,maker text,details text,photo text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); pid uuid; n text:=udtl_private.norm(title);
begin
 if uid is null or not exists(select from public.telegram_accounts where user_id=uid) then raise exception 'login_required'; end if;
 if n='' or length(title)>120 or length(maker)>100 or length(details)>1000 or not exists(select from public.categories where id=cat) then raise exception 'bad_proposal'; end if;
 if photo is not null and (length(photo)>125000 or left(photo,4)<>'/9j/' or photo ~ '[^a-zA-Z0-9+/=]' or right(encode(decode(photo,'base64'),'hex'),4)<>'ffd9') then raise exception 'bad_photo'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 perform pg_advisory_xact_lock(hashtextextended(n,1));
 if exists(select from public.drinks where status='published' and udtl_private.norm(concat_ws(' ',name,variant_name))=n) then raise exception 'in_catalog'; end if;
 if exists(select from public.drink_proposals where status='pending' and udtl_private.norm(proposed_name)=n) then raise exception 'in_queue'; end if;
 if (select count(*) from public.drink_proposals where submitted_by=uid and created_at>now()-interval '24 hours')>=20 then raise exception 'daily_limit'; end if;
 insert into public.drink_proposals(submitted_by,proposed_name,proposed_category_id,manufacturer,proposed_description,status) values(uid,trim(title),cat,nullif(trim(maker),''),nullif(trim(details),''),'pending') returning id into pid;
 if photo is not null then insert into udtl_private.photos values(pid,photo); end if;
 return pid;
end $$;
create function public.udtl_list(queue boolean, skip_rows integer default 0) returns table(pid uuid,title text,category text,maker text,details text,state text,note text,created timestamptz,has_photo boolean) language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or (queue and not public.udtl_is_mod()) then raise exception 'not_allowed'; end if;
 return query select p.id,p.proposed_name,c.name,p.manufacturer,p.proposed_description,p.status,p.moderator_note,p.created_at,exists(select from udtl_private.photos f where f.proposal_id=p.id) from public.drink_proposals p left join public.categories c on c.id=p.proposed_category_id where (queue and p.status='pending') or (not queue and p.submitted_by=auth.uid()) order by case when queue then p.created_at end asc,p.created_at desc,p.id limit 21 offset greatest(skip_rows,0);
end $$;
create function public.udtl_photo(item uuid) returns text language sql stable security definer set search_path='' as $$
 select f.jpeg from udtl_private.photos f join public.drink_proposals p on p.id=f.proposal_id left join public.drinks d on d.id=p.published_id where auth.uid() is not null and ((p.id=item and (public.udtl_is_mod() or p.submitted_by=auth.uid())) or (d.id=item and p.status='approved' and d.status='published')) limit 1;
$$;
create function public.udtl_review(item uuid,approve boolean,reason text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.drink_proposals%rowtype; did uuid; n text;
begin
 if not public.udtl_is_mod() then raise exception 'not_allowed'; end if;
 if approve is null or length(reason)>300 or (not approve and nullif(trim(reason),'') is null) then raise exception 'need_reason'; end if;
 select * into r from public.drink_proposals where id=item and status='pending' for update;
 if not found then raise exception 'already_reviewed'; end if;
 if approve then
 n:=udtl_private.norm(r.proposed_name);
 perform pg_advisory_xact_lock(hashtextextended(n,1));
 if exists(select from public.drinks where status='published' and udtl_private.norm(concat_ws(' ',name,variant_name))=n) then raise exception 'in_catalog'; end if;
 insert into public.drinks(name,normalized_name,category_id,manufacturer,description,status,submitted_by) values(r.proposed_name,n,r.proposed_category_id,r.manufacturer,r.proposed_description,'published',r.submitted_by) returning id into did;
 end if;
 update public.drink_proposals set status=case when approve then 'approved' else 'rejected' end,moderator_note=nullif(trim(reason),''),reviewed_by=auth.uid(),reviewed_at=now(),published_id=did where id=item;
 return did;
end $$;
revoke all on function public.udtl_is_mod() from public,anon,authenticated; grant execute on function public.udtl_is_mod() to authenticated;
revoke all on function public.udtl_propose(text,uuid,text,text,text) from public,anon,authenticated; grant execute on function public.udtl_propose(text,uuid,text,text,text) to authenticated;
revoke all on function public.udtl_list(boolean,integer) from public,anon,authenticated; grant execute on function public.udtl_list(boolean,integer) to authenticated;
revoke all on function public.udtl_photo(uuid) from public,anon,authenticated; grant execute on function public.udtl_photo(uuid) to authenticated;
revoke all on function public.udtl_review(uuid,boolean,text) from public,anon,authenticated; grant execute on function public.udtl_review(uuid,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
