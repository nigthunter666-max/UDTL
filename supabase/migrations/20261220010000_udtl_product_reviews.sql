-- A verified package suggestion can carry the author's first rating.
-- Only catalogue metadata survives here. The private ticket, never the
-- moderator's form, identifies the author. No token is stored or replayed.
begin;
set local lock_timeout='4s';
create table if not exists udtl_xp.catalogue_additions(
 code text primary key check(code ~ '^[0-9]{14}$'),
 ticket text not null unique, cat text not null, name text not null,
 sha text not null check(sha ~ '^[0-9a-f]{64}$')
);
alter table udtl_xp.catalogue_additions enable row level security;
revoke all on udtl_xp.catalogue_additions from public,anon,authenticated;

create or replace function public.udtl_product_review(actor uuid, action text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 t udtl_xp.tickets94%rowtype;
 item udtl_xp.catalogue_additions%rowtype;
 barcode text:=args->>'code';
 label_cat text:=args->>'cat';
 label_name text:=args->>'name';
 saved_cat text:=label_cat;
 saved_name text:=label_name;
 previous_sub text:=current_setting('request.jwt.claim.sub',true);
 previous_claims text:=current_setting('request.jwt.claims',true);
 snapshot jsonb;
 decision text;
begin
 if actor is null then return jsonb_build_object('error','forbidden'); end if;
 if action='catalogue' then
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object(
   'code',code,'cat',cat,'name',name) order by code) from udtl_xp.catalogue_additions),'[]'));
 end if;
 if action='lookup' then
  select * into item from udtl_xp.catalogue_additions where code=barcode;
  if not found then return '{}'::jsonb; end if;
  return jsonb_build_object('udtl',item.code,'cat',item.cat,'name',item.name,'sha',item.sha);
 end if;
 if action is null or action not in ('approve','reject') or udtl_xp.is_cover_owner(actor) is not true then
  return jsonb_build_object('error','forbidden');
 end if;
 select * into t from udtl_xp.tickets94
  where ticket=args->>'ticket' and kind='product' and data->>'code'=barcode
   and data->>'sha'=args->>'sha' for update;
 if not found or t.account is null then return jsonb_build_object('error','changed'); end if;
 -- Retrying a failed Storage pin must never run the save twice, even if the
 -- first author has since edited or deleted their review.
 if t.resolved then
  select * into item from udtl_xp.catalogue_additions where ticket=t.ticket;
  if not found then return jsonb_build_object('status','rejected'); end if;
  return jsonb_build_object('status','approved','cat',item.cat,'name',item.name);
 end if;
 if action='approve' then
  if (length(label_cat) between 1 and 100 and length(label_name) between 2 and 100
      and label_name !~* '\[UDTL|[<>]|https?:' and barcode ~ '^[0-9]{14}$'
      and args->>'grade' in ('F','D','C','B','A','S')
      and jsonb_typeof(args->'body')='string' and length(args->>'body') between 1 and 1200
      and args->>'body' ~ '[^[:space:]]' and args->>'image' like '/9j/%'
      and length(args->>'image')<=153336) is not true then
   return jsonb_build_object('error','invalid');
  end if;
  -- Match the legacy partitions used by saveRating in index.html.
  if label_cat='Газированные напитки' then
   saved_cat:='Лимонады';
   if length(label_name)<=90 then saved_name:='[UDTL1:G] '||label_name; end if;
  elsif label_cat='Соджу' then saved_cat:='Саке';saved_name:='[UDTL1:S] '||label_name;
  elsif label_cat='Цикорий' then saved_cat:='Кофе';saved_name:='[UDTL1:C] '||label_name;
  end if;
  if length(saved_name)>100 then return jsonb_build_object('error','invalid'); end if;
  perform pg_advisory_xact_lock(hashtextextended(t.account::text,74));
  -- Use the normal validation, XP, streak, history and feed path under
  -- the verified submitter only. The caller cannot supply this identity.
  perform set_config('request.jwt.claim.sub',t.account::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',t.account,'role','authenticated')::text,true);
  snapshot:=public.udtl_xp57('get','{}',true);
  if exists(select from jsonb_array_elements(snapshot->'entries20') r
    where r->>'author'='self' and r->>'cat' in (saved_cat,label_cat) and
    (udtl_xp.drink_id(r->>'cat',r->>'name')=udtl_xp.drink_id(saved_cat,saved_name)
     or udtl_xp.drink_id(r->>'cat',r->>'name')=udtl_xp.drink_id(label_cat,label_name))) then
   perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
   perform set_config('request.jwt.claims',coalesce(previous_claims,''),true);
   return jsonb_build_object('error','already_rated');
  end if;
  insert into udtl_xp.catalogue_additions(code,ticket,cat,name,sha)
   values(barcode,t.ticket,label_cat,label_name,t.data->>'sha');
  perform public.udtl_xp57('save',jsonb_build_object('code',barcode,'cat',saved_cat,'name',saved_name,
   'grade',args->>'grade','body',args->>'body','image',args->>'image'),true);
  perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
  perform set_config('request.jwt.claims',coalesce(previous_claims,''),true);
  decision:='approved';
 else
  decision:='rejected';
 end if;
 perform public.udtl_hub94(actor,'audit',jsonb_build_object('kind','product','ticket',t.ticket,
  'code',barcode,'name',coalesce(label_name,barcode),'outcome',decision,'review',true));
 return jsonb_build_object('status',decision,'cat',label_cat,'name',label_name);
end $$;
revoke all on function public.udtl_product_review(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.udtl_product_review(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
