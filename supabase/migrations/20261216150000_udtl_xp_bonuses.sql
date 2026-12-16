-- Apply after reward_history. Only the authenticated owner's aggregate is returned.
set local lock_timeout='4s';
create table udtl_xp.bonuses(
 account uuid not null references auth.users(id) on delete cascade,
 award_id uuid not null,
 points integer not null check(points>0),
 awarded_at timestamptz not null default now(),
 primary key(account,award_id)
);
alter table udtl_xp.bonuses enable row level security;
revoke all on udtl_xp.bonuses from public,anon,authenticated;
create or replace function udtl_xp.with_history(actor uuid, snapshot jsonb)
returns jsonb language sql stable set search_path='' as $$
  select snapshot||jsonb_build_object(
   'xpBonus',coalesce((select sum(points) from udtl_xp.bonuses where account=actor),0),
   'xpHistory',coalesce((select jsonb_agg(credit order by category,drink)
      from udtl_xp.receipts where account=actor and credit is not null and credit<>'{}'::jsonb),'[]'::jsonb),
   'entries20',coalesce((select jsonb_agg(
     case when x.credit is null then r else r||jsonb_build_object('xpMeta',
      coalesce(r->'xpMeta','{}'::jsonb)||jsonb_build_object('repeat',true,'first',null,'originalAt',null)) end
      order by n)
     from jsonb_array_elements(snapshot->'entries20') with ordinality as e(r,n)
     left join udtl_xp.receipts x on r->>'author'='self' and x.account=actor
       and x.category=r->>'cat' and x.drink=udtl_xp.drink_id(r->>'cat',r->>'name')),'[]'::jsonb))
$$;
revoke all on function udtl_xp.with_history(uuid,jsonb) from public,anon,authenticated;
