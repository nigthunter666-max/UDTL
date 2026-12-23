do $$
begin
 perform lab.login(1);
 perform public.udtl_tiers21('save',lab.input(1)-'code'-'revision');
 perform lab.check_ok((select count(*)=1 from udtl_private.entries21 where uid=auth.uid()) and not exists(select from udtl_xp.receipts where account=auth.uid()),'direct bypass');
 perform lab.login(2);
 perform public.udtl_xp57('save',lab.input(1)-'revision',true);
 perform public.udtl_xp57('save',lab.input(2)-'revision',true);
 perform lab.check_ok((select count(*)=2 from udtl_private.entries21 where uid=auth.uid())
  and (select count(*)=2 from udtl_xp.ratings where account=auth.uid())
  and (select count(*)=2 from udtl_xp.receipts where account=auth.uid()),'two raw keys');
end$$;
