-- Close two findings Supabase's security advisor raises on 0001_init.sql.
--
-- set_updated_at had no fixed search_path, so a caller who controls their
-- search_path could make now() resolve to a function of their own. An empty
-- search_path leaves only pg_catalog, where now() lives.
alter function public.set_updated_at() set search_path = '';

-- handle_new_user runs as its owner (security definer). Postgres lets every
-- role execute a new function, and Supabase grants anon and authenticated
-- execute on functions in public, so both could call it through the API.
-- Only the on_auth_user_created trigger needs it, and a firing trigger does
-- not check EXECUTE, so revoking changes nothing for sign-up.
revoke all on function public.handle_new_user() from public, anon, authenticated;
