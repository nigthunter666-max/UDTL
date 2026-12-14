-- UDTL 0.39.9: resolve a contact from a visible, unambiguous catalogue photo.
-- Apply after 20261214000000_udtl_friends.sql; does not alter existing relationships.
begin;
set local lock_timeout = '4s';
create index if not exists udtl_member_photos on udtl_social.members using gin(photos);

create or replace function public.udtl_social35(op text, target text default null, token uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  peer uuid;
  mine text;
  snapshot jsonb;
  items jsonb;
  photo_ids text[];
  matched_codes text[];
  author_count bigint;
  invalid_author boolean;
  card jsonb;
  edge udtl_social.connections%rowtype;
  relation text;
  stamp date := current_date;
begin
  if actor is null or not exists(select from public.telegram_accounts where user_id=actor) then
    raise exception 'login_required';
  end if;
  if op is null or op not in ('sync','list','view','author','request','accept','decline','cancel','remove') then
    raise exception 'invalid_operation';
  end if;
  if op='sync' then
    mine := udtl_social.ensure_id(actor);
    -- Serialize concurrent logins and saves for the same account. Do not
    -- accept a client-supplied name, avatar, author handle or list of votes.
    perform 1 from udtl_social.members where account=actor for update;
    snapshot := public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
    if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then
      raise exception 'invalid_catalogue';
    end if;
    select coalesce(array_agg(distinct r->>'image'),'{}'::text[]) into photo_ids
      from jsonb_array_elements(snapshot->'entries20') r
      where r->>'author'='self' and length(r->>'image')=36;
    -- The avatar may be a photo reference or the saved JPEG itself.
    update udtl_social.members set
      nickname=coalesce(nullif(left(trim(snapshot#>>'{identity,nick}'),36),''),'Участник'),
      avatar=case when length(snapshot->>'avatar')=36 or
        (snapshot->>'avatar' like '/9j/%' and length(snapshot->>'avatar')<=690000)
        then snapshot->>'avatar' end,
      photos=photo_ids
      where account=actor;
  else
    select m.code into mine from udtl_social.members m where m.account=actor and m.nickname is not null;
    if mine is null then return jsonb_build_object('error','sync_required'); end if;
  end if;
  if op in ('sync','list') then
    select coalesce(jsonb_agg(jsonb_build_object('id',p.code,'name',p.nickname,'ticket',c.ticket,
        'status',case when c.accepted then 'friend' when c.sender=actor then 'outgoing' else 'incoming' end)
        order by c.changed desc,c.ticket),'[]'::jsonb) into items
      from udtl_social.connections c
      join udtl_social.members p on p.account=case when c.sender=actor then c.recipient else c.sender end
      where (actor=c.sender or actor=c.recipient)
        and exists(select from public.telegram_accounts t where t.user_id=p.account);
    return jsonb_build_object('id',mine,'items',items);
  end if;

  if op='author' then
    if target is null or length(target)<>36 then return jsonb_build_object('error','unknown'); end if;
  else
    if target is null or target !~ '^[1-9][0-9]{8}$' then return jsonb_build_object('error','bad_id'); end if;
    if target=mine then return jsonb_build_object('error','self'); end if;
  end if;
  -- Charge even misses. No prefix, username or global directory queries.
  if op in ('view','request','author') then
    update udtl_social.members set quota_date=stamp,
      lookups=case when quota_date=stamp then lookups+1 else 1 end,
      sent=case when quota_date=stamp then sent else 0 end
      where account=actor and (quota_date<>stamp or lookups<200);
    if not found then return jsonb_build_object('error','limit'); end if;
  end if;
  if op='author' then
    -- First prove that the requested photo appears in the caller's current
    -- public catalogue and is associated with exactly one non-self author.
    -- A shared, private, missing or ambiguous photo cannot identify a contact.
    snapshot := public.udtl_tiers21(op=>'get',args=>'{}')::jsonb;
    if jsonb_typeof(snapshot->'entries20') is distinct from 'array' then
      return jsonb_build_object('error','unknown');
    end if;
    select count(distinct r->'author'),
           bool_or(r->>'author' is null or r->>'author'='self')
      into author_count,invalid_author
      from jsonb_array_elements(snapshot->'entries20') r
      where r->>'image'=target;
    if author_count<>1 or coalesce(invalid_author,true) then
      return jsonb_build_object('error','unknown');
    end if;
    select array_agg(m.code) into matched_codes
      from udtl_social.members m
      where m.photos @> array[target] and m.nickname is not null
        and exists(select from public.telegram_accounts t where t.user_id=m.account);
    if coalesce(cardinality(matched_codes),0)<>1 or matched_codes[1]=mine then
      return jsonb_build_object('error','unknown');
    end if;
    target:=matched_codes[1];
  end if;
  select m.account into peer from udtl_social.members m
    where m.code=target and m.nickname is not null
      and exists(select from public.telegram_accounts t where t.user_id=m.account);
  if not found then return jsonb_build_object('error','unknown'); end if;
  if op='request' then
    if (select m.sent from udtl_social.members m where m.account=actor)>=25 then
      return jsonb_build_object('error','limit');
    end if;
    insert into udtl_social.connections(sender,recipient) values(actor,peer) on conflict do nothing;
    if found then update udtl_social.members set sent=sent+1 where account=actor; end if;
  elsif op='accept' then
    update udtl_social.connections set accepted=true,changed=now()
      where ticket=token and sender=peer and recipient=actor and not accepted;
    if not found then return jsonb_build_object('error','changed'); end if;
  elsif op in ('cancel','decline','remove') then
    delete from udtl_social.connections where ticket=token and (
      (op='decline' and not accepted and sender=peer and recipient=actor) or
      (op='cancel' and not accepted and sender=actor and recipient=peer) or
      (op='remove' and accepted and ((sender=peer and recipient=actor) or (sender=actor and recipient=peer))));
    if not found then return jsonb_build_object('error','changed'); end if;
    return jsonb_build_object('status','none','id',target);
  end if;
  select * into edge from udtl_social.connections
    where (sender=peer and recipient=actor) or (sender=actor and recipient=peer);
  relation:=case when edge.accepted then 'friend' when edge.sender=actor then 'outgoing'
                 when edge.recipient=actor then 'incoming' else 'none' end;
  select jsonb_build_object('id',m.code,'name',m.nickname,'status',relation,'ticket',edge.ticket)
    || case when relation='friend' then jsonb_build_object('avatar',m.avatar,'photos',m.photos)
            else '{}'::jsonb end into card from udtl_social.members m where m.account=peer;
  return coalesce(card,jsonb_build_object('error','unknown'));
end $$;
revoke all on function public.udtl_social35(text,text,uuid) from public, anon, authenticated;
grant execute on function public.udtl_social35(text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
