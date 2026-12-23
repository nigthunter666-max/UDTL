with c as (
 select @N@ s,udtl_gate74.uid(@N@) a,case when @N@ in (1,4) then '04600494223013' else '04600494694202' end win
 where udtl_gate74.check_run('@REF@','@RUN@')
), facts as (
select s,win,hashtextextended(a::text,74)::text actor_key,
 (select count(*) from udtl_gate74.entries21 where uid=a) entries,
 (select count(*) from udtl_gate74.ratings where account=a) ratings,
 (select count(*) from udtl_gate74.receipts where account=a) receipts,
 (select count(*) from udtl_gate74.events where account=a) awards,
 (select sum(points) from udtl_gate74.events where account=a) points,
 exists(select from udtl_gate74.ratings r join udtl_gate74.receipts p using(account,category,drink)
 join udtl_gate74.entries21 e on e.uid=r.account and e.id::text=r.photo_id and e.norm=r.drink and e.cat=r.category
 join udtl_gate74.events v on v.account=r.account and v.pack=p.gtin
 where r.account=a and p.gtin=win and p.credit is null and not e.hidden and r.first_ms=1700000000000+s and v.first_ms=r.first_ms
 and e.title=case when win='04600494223013' then 'Adrenaline Rush Оригинальный.' else 'Adrenaline Rush' end) linked,
 (select count(*) from udtl_gate74.trace t where t.s=c.s) traces,
 (select jsonb_agg(to_jsonb(t) order by t.side) from udtl_gate74.trace t where t.s=c.s) timeline,
 (select count(*) from udtl_gate74.trace t where t.s=c.s and t.outcome='created' and t.pack=c.win) winners,
 exists(select from udtl_gate74.trace t where t.s=c.s and t.side='R' and t.outcome='duplicate' and t.pack<>win) retry_ok
 from c)
select *,entries=1 and ratings=1 and receipts=1 and awards=1 and points=40 and linked and winners=1 and retry_ok
 and traces=case when s in (1,3) then 3 else 2 end as serial_state_ok from facts;
