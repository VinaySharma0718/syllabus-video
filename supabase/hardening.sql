-- supabase/hardening.sql — tighter security rules. Run once in Supabase → SQL Editor
-- (safe to re-run). Keeps all existing data.

-- 1) Only the VERY FIRST account ever becomes admin. (Before: if the admin account was deleted,
--    the next stranger to sign up would have become admin.)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 60),
    case when exists (select 1 from public.profiles) then 'student' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- 2) Lessons: only the course owner (or an admin) can add or replace them, and only for topics
--    that really are in that course. Stops others writing into your public courses.
drop policy if exists "add lessons" on public.lessons;
create policy "add lessons" on public.lessons for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.courses c
      where c.id = course_id
        and (c.owner_id = auth.uid() or public.is_admin())
        and exists (select 1 from jsonb_array_elements(c.topics) t where t ->> 'title' = topic_title)
    )
  );
drop policy if exists "owner or admin replaces lessons" on public.lessons;
create policy "owner or admin replaces lessons" on public.lessons for update to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and (c.owner_id = auth.uid() or public.is_admin())))
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_id
        and (c.owner_id = auth.uid() or public.is_admin())
        and exists (select 1 from jsonb_array_elements(c.topics) t where t ->> 'title' = topic_title)
    )
  );

-- 3) Profiles: you can see your own; admins see everyone; others only see the NAME of people
--    who share a public course ("Shared by …"). The full user list is no longer public.
drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select
  using (
    id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.courses c where c.owner_id = profiles.id and c.visibility = 'public')
  );

-- 4) Storage-abuse limits enforced by the DATABASE itself (even if someone skips the app and
--    writes directly with the public key): per non-admin user, per day,
--    at most 20 new courses and 60 new lessons.
create or replace function public.enforce_daily_write_limits()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  since timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  n int;
begin
  if uid is null or public.is_admin() then
    return new;
  end if;
  if tg_table_name = 'courses' then
    select count(*) into n from public.courses where owner_id = uid and created_at >= since;
    if n >= 20 then raise exception 'Daily course limit reached'; end if;
  elsif tg_table_name = 'lessons' then
    select count(*) into n from public.lessons where created_by = uid and created_at >= since;
    if n >= 60 then raise exception 'Daily lesson limit reached'; end if;
  end if;
  return new;
end $$;

drop trigger if exists courses_daily_limit on public.courses;
create trigger courses_daily_limit before insert on public.courses
  for each row execute function public.enforce_daily_write_limits();
drop trigger if exists lessons_daily_limit on public.lessons;
create trigger lessons_daily_limit before insert on public.lessons
  for each row execute function public.enforce_daily_write_limits();

-- 5) Display names: trim, and no control characters.
alter table public.profiles drop constraint if exists profiles_display_name_clean;
alter table public.profiles add constraint profiles_display_name_clean
  check (display_name !~ '[[:cntrl:]]') not valid;
