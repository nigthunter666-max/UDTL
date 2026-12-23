do $$
declare a jsonb:=lab.input(2)||jsonb_build_object('code','04600494694202','request',repeat('a',32));
 z jsonb:=lab.input(3)||jsonb_build_object('code','04600494699481','revision',4,'request',repeat('b',32));
 s jsonb; t jsonb; old jsonb; stamp bigint; r text;
begin
 foreach r in array array['authenticated','anon','service_role','authenticator'] loop
  perform lab.check_ok(not has_schema_privilege(r,'lab','usage') and
   not has_function_privilege(r,'lab.udtl_xp57(text,jsonb,boolean)','execute') and
   not has_table_privilege(r,'lab.results','select,insert,update,delete') and
   has_function_privilege(r,'public.udtl_xp57(text,jsonb,boolean)','execute')=(r='authenticated'),'ACL');
 end loop;
 perform lab.check_ok(not has_function_privilege('lab_resolver','lab.advance(text,int)','execute')
  and not has_table_privilege('lab_curator','lab.pins','update') and lab.resolve('04006381333931') is null,'roles');
 begin delete from lab.pins;raise exception 'delete succeeded';exception when raise_exception then if sqlerrm<>'sealed' then raise;end if;end;
 begin update lab.evidence set approved=true;raise exception 'mutated';exception when raise_exception then if sqlerrm<>'sealed' then raise;end if;end;
 begin perform lab.advance('04600494694202',0);raise exception 'stale CAS';exception when raise_exception then if sqlerrm<>'decision_changed' then raise;end if;end;
 perform lab.advance('04600494699481',3);
 perform lab.login(23);
 perform lab.deny(a,'exact_edit_required',true);
 perform lab.deny(a-'request','binding_required');
 perform lab.deny(a-'revision','revision_required');
 perform lab.deny(a||'{"editOnly":true}','exact_edit_required');
 perform lab.deny(a||'{"probe":true}','unconfirmed');
 perform lab.deny(a||'{"image":"AAAA"}','separate_photo');
 perform lab.deny(a||'{"taste":{}}','invalid_taste');
 perform lab.check_ok(not exists(select from lab.results),'premature receipt');
 s:=public.udtl_xp57('save',a,true);
 select first_ms into strict stamp from udtl_xp.ratings where account=auth.uid();
 t:=public.udtl_xp57('save',a||'{"probe":true}',true);
 perform lab.check_ok(s->'committed'=t->'committed' and t->'replay'='true'::jsonb,'receipt');
 perform lab.deny(a||'{"body":"other"}','request_conflict');
 perform lab.deny(a||'{"image":"AAAA"}','request_conflict');
 perform lab.deny(a||jsonb_build_object('request',repeat('f',32)),'identity_hold');
 perform lab.deny(lab.input(1)||jsonb_build_object('request',repeat('e',32),'code','04600494223013','revision',2),'identity_hold');
 perform public.udtl_xp57('save',a||jsonb_build_object('request',repeat('d',32),'editOnly',true,'grade','S'),true);
 perform public.udtl_tiers21('save',a-'request'-'image'-'code'-'revision');
 perform lab.deny(a-'code','separate_photo',true);
 perform lab.check_ok((select first_ms=stamp from udtl_xp.ratings where account=auth.uid()),'edit first');
 select v into strict old from jsonb_array_elements(public.udtl_xp57('get')->'entries20') v where v->>'author'='self';
 perform public.udtl_delete_review(old);
 t:=public.udtl_xp57('save',a,true);
 perform lab.check_ok(t->'committed'=s->'committed' and not exists(select from udtl_private.entries21 where uid=auth.uid()),'no resurrection');
 t:=public.udtl_xp57('save',a||jsonb_build_object('request',repeat('c',32)),true);
 perform lab.check_ok((t#>>'{xpHistory,0,xpMeta,first}')::bigint=stamp and
  (select (credit#>>'{xpMeta,first}')::bigint=stamp from udtl_xp.receipts where account=auth.uid())
  and (select v#>'{xpMeta,first}'='null'::jsonb and v#>'{xpMeta,repeat}'='true'::jsonb
   from jsonb_array_elements(t->'entries20') v where v->>'author'='self'),'retained');
 perform public.udtl_xp57('save',z,true);
 perform lab.check_ok((select count(*)=2 from udtl_xp.receipts where account=auth.uid()),'distinct Zero');
end$$;
