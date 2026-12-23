begin;
do $$begin
 perform udtl_removal.bind_storage('udtl_private.entries21','uid','id','id',
   'udtl_private.comments26','entry_id','udtl_private.reactions25','entry_id');
end$$;
-- Private synthetic ticket and audit sink. No delivery, real moderator or production inbox.
create table udtl_xp.tickets94(ticket text primary key,kind text,account uuid,data jsonb,resolved boolean default false);
create function public.udtl_hub94(uuid,text,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
commit;
