do $$
declare
 moderator uuid:=lab.actor(32); x jsonb; r jsonb; old_credit jsonb; stamp bigint; submit jsonb; id0 uuid;
 edit1 jsonb:=lab.input(1)-'code'-'revision'-'image'||'{"grade":"S"}'::jsonb;
begin
 -- An old review with no original receipt is editable, with no new first event.
 perform lab.login(1);
 perform public.udtl_tiers21('save',edit1);
 perform public.udtl_xp57('save',edit1,true);
 perform lab.check_ok((select first_ms is null from udtl_xp.ratings where account=auth.uid())
  and not exists(select from udtl_xp.receipts where account=auth.uid()),'old exact edit');
 perform lab.deny(lab.input(2),'identity_hold');
 perform lab.deny(edit1||'{"name":"Adrenaline Rush Оригинальный!"}', 'exact_edit_required',true);
 perform lab.login(2);
 perform public.udtl_xp57('save',edit1,true);
 perform lab.check_ok((select count(*)=2 from udtl_xp.receipts where account=auth.uid()),'existing conflict untouched');
 perform lab.login(3);
 perform lab.deny(lab.input(1)-'code','exact_edit_required',true);
 perform lab.deny(lab.input(2),'exact_edit_required',true);
 perform lab.deny(lab.input(2)-'revision','revision_required');
 perform lab.deny(lab.input(2)||'{"code":"4650069362715"}','binding_required');
 perform lab.deny(lab.input(2)||'{"name":"Адреналин"}','binding_required');
 perform lab.deny(lab.input(2)||'{"cat":"Вода"}','binding_required');
 perform lab.deny(lab.input(2)||'{"code":"4600494699481"}','binding_required');
 perform lab.deny(lab.input(2)||'{"code":"4006381333931","cat":"Вода","name":"Тест","review":true}','binding_required');
 perform lab.deny(lab.input(2)||'{"image":"broken"}','bad_photo');
 perform lab.deny(lab.input(2)||'{"taste":{}}','invalid_taste');
 perform lab.check_ok(not exists(select from udtl_private.entries21 where uid=auth.uid())
   and not exists(select from udtl_xp.receipts where account=auth.uid())
   and not exists(select from lab.delegation),'no partial writes');
 x:=public.udtl_xp57('save',lab.input(1),true);
 select first_ms into strict stamp from udtl_xp.ratings where account=auth.uid();
 perform lab.deny(lab.input(2),'identity_hold');
 perform lab.deny(lab.input(1),'identity_hold');
 perform public.udtl_xp57('save',edit1,true);
 perform lab.check_ok((select first_ms=stamp from udtl_xp.ratings where account=auth.uid())
  and (select title=edit1->>'name' and grade='S' from udtl_private.entries21 where uid=auth.uid()),'unchanged raw edit');
 select v into strict r from jsonb_array_elements(public.udtl_xp57('get')->'entries20') v where v->>'author'='self';
 id0:=(r->>'image')::uuid;
 insert into udtl_private.comments26 values(id0);
 insert into udtl_private.reactions25 values(id0);
 x:=public.udtl_delete_review(r);
 select credit into strict old_credit from udtl_xp.receipts where account=auth.uid();
 perform lab.check_ok((old_credit#>>'{xpMeta,first}')::bigint=stamp and not exists(select from udtl_private.entries21 where uid=auth.uid())
   and not exists(select from udtl_private.comments26 where entry_id=id0) and not exists(select from udtl_private.reactions25 where entry_id=id0),'delete history');
 perform lab.deny(lab.input(2),'identity_hold');
 x:=public.udtl_xp57('save',lab.input(1)||'{"body":"Заново"}',true);
 select v into strict r from jsonb_array_elements(x->'entries20') v where v->>'author'='self';
 perform lab.check_ok(x->'xpHistory'=jsonb_build_array(old_credit) and r#>'{xpMeta,repeat}'='true'::jsonb
  and r#>'{xpMeta,first}'='null'::jsonb and r->>'body'='Заново'
  and (select credit=old_credit from udtl_xp.receipts where account=auth.uid()),'re-add preserves first credit');
 perform public.udtl_xp57('save',lab.input(3),true);
 perform lab.check_ok((select count(*)=2 from udtl_xp.receipts where account=auth.uid()),'zero distinct');
 perform lab.login(4);
 update lab.pins set rev=2 where pack='04600494699481' and rev=1;
 perform lab.deny(lab.input(3),'revision_required');
 perform public.udtl_xp57('save',lab.input(3)||'{"revision":2}',true);
 perform lab.login(5);
 update lab.pins set approved=false,rev=3 where pack='04600494699481' and rev=2;
 perform lab.deny(lab.input(3)||'{"revision":3}','binding_required');
 insert into udtl_xp.receipts(account,category,drink,credit) values(auth.uid(),'Энергетики','adrenalinerushоригинальный','{}');
 perform lab.deny(lab.input(2),'identity_hold');
 -- Delegated approval uses the original product_review implementation.
 submit:=jsonb_build_object('ticket','lab-review','code','04690363226269','sha',repeat('1',64),
   'cat','Вода','name','Проба','grade','A','body','Синтетика','image',udtl_gate74.jpeg());
 insert into udtl_xp.tickets94 values('lab-review','product',lab.actor(6),submit||'{"revision":1}',false);
 perform lab.login(7);
 perform lab.check_ok(public.udtl_product_review(lab.actor(7),'approve',submit)->>'error'='forbidden','wrong moderator');
 begin
  perform public.udtl_product_review(lab.actor(32),'approve',submit||'{"name":"Другая"}');
  raise exception 'unexpected approval';
 exception when sqlstate 'P0001' then if sqlerrm<>'binding_required' then raise;end if;
 end;
 perform lab.check_ok(not exists(select from udtl_xp.catalogue_additions) and auth.uid()=lab.actor(7),'atomic moderation hold');
 set local role service_role;
 x:=public.udtl_product_review(moderator,'approve',submit);
 reset role;
 perform lab.check_ok(x->>'status'='approved' and auth.uid()=lab.actor(7)
   and (select count(*)=1 from udtl_xp.receipts where account=lab.actor(6))
   and not exists(select from udtl_xp.receipts where account=lab.actor(7)),'correct author');
 perform lab.login(8);
 perform lab.deny(edit1,'exact_edit_required',true);
 perform lab.deny(edit1,'binding_required');
 perform public.udtl_xp57('save',lab.input(1),true);
 update udtl_private.entries21 set hidden=true where uid=auth.uid();
 perform lab.deny(edit1,'exact_edit_required',true);
 perform lab.deny(edit1,'binding_required');
 perform lab.deny(lab.input(2),'identity_hold');
 perform lab.check_ok((select hidden from udtl_private.entries21 where uid=auth.uid())
    and (select count(*)=1 from udtl_xp.receipts where account=auth.uid()),'hidden preserved');
 perform lab.check_ok(not exists(select from lab.delegation),'unused delegation');
end$$;
