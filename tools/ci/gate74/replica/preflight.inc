do $$
declare x record;
begin
 for x in select * from (values
 ('public.udtl_tiers21(text,jsonb)','1d4a75752247c24a941cfa758665df96363b867c3119bcf8cc932c07372dc96e'),
 ('public.udtl_xp57(text,jsonb,boolean)','a2634091ea925313113f9b661eacef091e12c1255642a5cfa9f2b208b352f2a4'),
 ('udtl_xp.udtl_xp57(text,jsonb,boolean)','c04b3cc919cf50d8d6462173f68e50b7c34cf7aa7a8de09e52aba9d4c6e02ef4')
 ) s(sig,digest) loop
  if not exists(select from pg_proc p where oid=x.sig::regprocedure and prosecdef
    and proconfig=array['search_path=""'] and pg_get_userbyid(proowner)='postgres'
    and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')=x.digest
    and not has_function_privilege('anon',oid,'execute') and not has_function_privilege('service_role',oid,'execute')
    and has_function_privilege('authenticated',oid,'execute')=(x.sig like 'public.%'))
  then raise exception 'unexpected source/ACL %',x.sig;end if;
 end loop;
end$$;
