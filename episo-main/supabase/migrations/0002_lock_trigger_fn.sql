-- handle_new_user is a trigger function only; it must not be callable via /rest/v1/rpc.
-- (is_admin stays executable: RLS policies call it as the requesting role.)
revoke execute on function public.handle_new_user() from public, anon, authenticated;
