create function lab.input(i integer) returns jsonb language sql as $$
 select jsonb_build_object('cat','Энергетики','body','Тест','grade','A','image',udtl_gate74.jpeg(),'revision',1,
 'name',case i when 1 then 'Adrenaline Rush Оригинальный.' when 2 then 'Adrenaline Rush' else 'Adrenaline Rush Zero Sugar' end,
 'code',case i when 1 then '4600494223013' when 2 then '4600494694202' else '4600494699481' end)
$$;
create function lab.check_ok(ok boolean, why text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAIL %',why;end if;end$$;
create function lab.login(i integer) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub',lab.actor(i)::text,true);end$$;
create function lab.deny(a jsonb, why text, legacy boolean default false) returns void language plpgsql as $$
begin
 begin
  if legacy then perform public.udtl_tiers21('save',a);else perform public.udtl_xp57('save',a,true);end if;
 exception when sqlstate 'P0001' then if sqlerrm=why then return;end if;raise;
 end;
 raise exception 'did not reject %',why;
end$$;
