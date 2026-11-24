-- supabase/grants.sql — table permissions for the app's two roles.
-- "anon" = visitors who aren't logged in; "authenticated" = logged-in users.
-- These say WHICH KINDS of actions each role may attempt; the Row Level Security policies in
-- schema.sql then decide WHICH ROWS. Both must allow an action for it to work.
-- (Newer Supabase projects don't grant these automatically.) Safe to run more than once.

grant usage on schema public to anon, authenticated;

-- Everyone may read; RLS limits this to public courses (plus your own when logged in).
grant select on public.profiles, public.courses, public.lessons to anon, authenticated;

-- Logged-in users may write; RLS limits this to their own data.
grant insert, delete on public.courses to authenticated;
grant update (course, visibility) on public.courses to authenticated;
grant insert, update, delete on public.lessons to authenticated;
grant select, insert, update, delete on public.progress to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Helper used inside the security policies.
grant execute on function public.is_admin() to anon, authenticated;
