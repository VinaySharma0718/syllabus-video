-- supabase/check.sql — a quick health check of LUMA's database setup. Read-only.
select 'users (auth)' as item, count(*)::text as value from auth.users
union all select 'profiles', count(*)::text from public.profiles
union all select 'admins', count(*)::text from public.profiles where role = 'admin'
union all select 'security policies', count(*)::text from pg_policies where schemaname = 'public'
union all select 'sign-up trigger installed', (count(*) > 0)::text from pg_trigger where tgname = 'on_auth_user_created'
union all select 'guests can read profiles', has_table_privilege('anon', 'public.profiles', 'select')::text
union all select 'RLS on profiles', relrowsecurity::text from pg_class where oid = 'public.profiles'::regclass;
