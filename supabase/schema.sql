-- supabase/schema.sql — LUMa's database: tables + Row Level Security (RLS).
-- HOW TO USE: Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
-- Safe to run again: it only creates things that don't exist yet and replaces functions/policies.
--
-- RLS = the database checks EVERY request against these rules, so even though the browser
-- talks to the database directly (with the public "publishable" key), users can only ever
-- read or change what the rules allow.

-- ============================== tables ==============================

-- One row per user. Created automatically on sign-up (see trigger below).
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

-- A syllabus that was turned into topics.
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  course text not null default '' check (char_length(course) <= 150),
  file_name text not null default '' check (char_length(file_name) <= 200),
  topics jsonb not null check (
    jsonb_typeof(topics) = 'array'
    and jsonb_array_length(topics) between 1 and 40
    and octet_length(topics::text) <= 60000
  ),
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists courses_owner_idx on public.courses (owner_id, created_at desc);
create index if not exists courses_public_idx on public.courses (visibility, created_at desc);

-- A generated lesson (slides) for one topic of a course.
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  topic_title text not null check (char_length(topic_title) between 1 and 150),
  slides jsonb not null check (
    jsonb_typeof(slides) = 'array'
    and jsonb_array_length(slides) between 1 and 10
    and octet_length(slides::text) <= 120000
  ),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, topic_title)
);
create index if not exists lessons_course_idx on public.lessons (course_id);

-- Each user's own "continue from slide N", per lesson. Works on other people's public courses too.
create table if not exists public.progress (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  topic_title text not null check (char_length(topic_title) between 1 and 150),
  last_slide int not null default 0 check (last_slide between 0 and 20),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id, topic_title)
);

-- ============================== helpers ==============================

-- Is the person making this request an admin? ("security definer" = runs with the function
-- owner's rights, so it can read profiles without tripping over profiles' own rules.)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists courses_updated_at on public.courses;
create trigger courses_updated_at before update on public.courses
  for each row execute function public.set_updated_at();
drop trigger if exists lessons_updated_at on public.lessons;
create trigger lessons_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();

-- New sign-up → create their profile. The VERY FIRST account becomes the admin ("master").
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)), 60),
    case when exists (select 1 from public.profiles where role = 'admin') then 'student' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Admin-only: list every user with their email (emails live in auth.users, which the browser
-- can't read directly — this function checks you're an admin first).
create or replace function public.admin_list_users()
returns table (id uuid, email text, display_name text, role text, created_at timestamptz,
               last_sign_in_at timestamptz, course_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  return query
    select u.id, u.email::text, p.display_name, p.role, u.created_at, u.last_sign_in_at,
           (select count(*) from public.courses c where c.owner_id = u.id)
    from auth.users u
    left join public.profiles p on p.id = u.id
    order by u.created_at;
end $$;

-- Admin-only: make someone an admin or a student.
create or replace function public.admin_set_role(target uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only';
  end if;
  if new_role not in ('student', 'admin') then
    raise exception 'Invalid role';
  end if;
  update public.profiles set role = new_role where id = target;
end $$;

revoke execute on function public.admin_list_users() from public, anon;
revoke execute on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

-- ============================== Row Level Security ==============================

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.lessons enable row level security;
alter table public.progress enable row level security;

-- PROFILES: display names are public (shown as "Shared by …"); you may only rename yourself.
drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select using (true);
drop policy if exists "rename yourself" on public.profiles;
create policy "rename yourself" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
-- Column-level: users can change ONLY their display name (never their own role).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;

-- COURSES: public ones for everyone; private ones only for the owner (and admins).
drop policy if exists "read visible courses" on public.courses;
create policy "read visible courses" on public.courses for select
  using (visibility = 'public' or owner_id = auth.uid() or public.is_admin());
drop policy if exists "create own courses" on public.courses;
create policy "create own courses" on public.courses for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "owner or admin edits" on public.courses;
create policy "owner or admin edits" on public.courses for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
drop policy if exists "owner or admin deletes" on public.courses;
create policy "owner or admin deletes" on public.courses for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());
-- Column-level: after creation only the title and visibility can change (never the owner).
revoke update on public.courses from anon, authenticated;
grant update (course, visibility) on public.courses to authenticated;
revoke insert, delete on public.courses from anon;

-- LESSONS: readable whenever their course is readable. Owners/admins can add or replace;
-- any signed-in user may ADD a missing lesson to a PUBLIC course (helping fill it in).
drop policy if exists "read lessons of visible courses" on public.lessons;
create policy "read lessons of visible courses" on public.lessons for select
  using (exists (select 1 from public.courses c where c.id = course_id));
drop policy if exists "add lessons" on public.lessons;
create policy "add lessons" on public.lessons for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.courses c
      where c.id = course_id
        and (c.owner_id = auth.uid() or c.visibility = 'public' or public.is_admin())
    )
  );
drop policy if exists "owner or admin replaces lessons" on public.lessons;
create policy "owner or admin replaces lessons" on public.lessons for update to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and (c.owner_id = auth.uid() or public.is_admin())));
drop policy if exists "owner or admin deletes lessons" on public.lessons;
create policy "owner or admin deletes lessons" on public.lessons for delete to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and (c.owner_id = auth.uid() or public.is_admin())));
revoke insert, update, delete on public.lessons from anon;

-- PROGRESS: strictly your own rows, and only for courses you can see.
drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.courses c where c.id = course_id));
revoke all on public.progress from anon;

-- ============================== permissions ==============================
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

-- ============================== daily allowance (also in quota.sql) ==============================
create table if not exists public.usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default ((now() at time zone 'utc')::date),
  uploads int not null default 0,
  lessons int not null default 0,
  primary key (user_id, day)
);

alter table public.usage enable row level security;
drop policy if exists "read own usage" on public.usage;
create policy "read own usage" on public.usage for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- Nobody writes this table directly: only consume_quota() below can change it.
revoke all on public.usage from anon, authenticated;
grant select on public.usage to authenticated;

-- Today's usage and limits for the person asking.
create or replace function public.my_quota()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  used_uploads int := 0;
  used_lessons int := 0;
begin
  if uid is null then
    raise exception 'Not logged in';
  end if;
  select coalesce(u.uploads, 0), coalesce(u.lessons, 0) into used_uploads, used_lessons
    from public.usage u where u.user_id = uid and u.day = today;
  return json_build_object(
    'unlimited', public.is_admin(),
    'uploads_used', coalesce(used_uploads, 0), 'uploads_limit', 3,
    'lessons_used', coalesce(used_lessons, 0), 'lessons_limit', 10,
    'resets_at', ((today + 1)::timestamp at time zone 'utc')
  );
end $$;

-- Count one successful upload or lesson. Only ever adds, so calling it can't raise anyone's
-- allowance. The server calls it AFTER the AI succeeds, so failed attempts don't count.
create or replace function public.consume_quota(kind text)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
begin
  if uid is null then
    raise exception 'Not logged in';
  end if;
  if kind not in ('upload', 'lesson') then
    raise exception 'Invalid kind';
  end if;
  insert into public.usage (user_id, day, uploads, lessons)
  values (uid, today, case when kind = 'upload' then 1 else 0 end, case when kind = 'lesson' then 1 else 0 end)
  on conflict (user_id, day) do update set
    uploads = public.usage.uploads + case when kind = 'upload' then 1 else 0 end,
    lessons = public.usage.lessons + case when kind = 'lesson' then 1 else 0 end;
end $$;

revoke execute on function public.my_quota() from public, anon;
revoke execute on function public.consume_quota(text) from public, anon;
grant execute on function public.my_quota() to authenticated;
grant execute on function public.consume_quota(text) to authenticated;

-- ============================== hardening (also in hardening.sql) ==============================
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

-- ============================== study tools (also in study.sql) ==============================
create table if not exists public.study_packs (
  course_id uuid not null references public.courses (id) on delete cascade,
  topic_title text not null check (char_length(topic_title) between 1 and 150),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 150000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (course_id, topic_title)
);

-- Each student's own progress per topic: best quiz score, flashcard boxes, streak.
create table if not exists public.study_progress (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  topic_title text not null check (char_length(topic_title) between 1 and 150),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id, topic_title)
);

drop trigger if exists study_packs_updated_at on public.study_packs;
create trigger study_packs_updated_at before update on public.study_packs
  for each row execute function public.set_updated_at();

alter table public.study_packs enable row level security;
alter table public.study_progress enable row level security;

-- Study packs: readable whenever the course is; only the owner/admin writes, for real topics.
drop policy if exists "read study packs of visible courses" on public.study_packs;
create policy "read study packs of visible courses" on public.study_packs for select
  using (exists (select 1 from public.courses c where c.id = course_id));
drop policy if exists "owner or admin adds study packs" on public.study_packs;
create policy "owner or admin adds study packs" on public.study_packs for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.courses c
      where c.id = course_id and (c.owner_id = auth.uid() or public.is_admin())
        and exists (select 1 from jsonb_array_elements(c.topics) t where t ->> 'title' = topic_title)
    )
  );
drop policy if exists "owner or admin updates study packs" on public.study_packs;
create policy "owner or admin updates study packs" on public.study_packs for update to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and (c.owner_id = auth.uid() or public.is_admin())));
drop policy if exists "owner or admin deletes study packs" on public.study_packs;
create policy "owner or admin deletes study packs" on public.study_packs for delete to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and (c.owner_id = auth.uid() or public.is_admin())));

-- Progress: strictly your own rows, for courses you can see.
drop policy if exists "own study progress" on public.study_progress;
create policy "own study progress" on public.study_progress for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.courses c where c.id = course_id));

grant select on public.study_packs to anon, authenticated;
grant insert, update, delete on public.study_packs to authenticated;
grant select, insert, update, delete on public.study_progress to authenticated;
revoke insert, update, delete on public.study_packs from anon;
revoke all on public.study_progress from anon;

-- Daily write caps also cover study packs (60 per non-admin user per day).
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
  elsif tg_table_name = 'study_packs' then
    select count(*) into n from public.study_packs where created_by = uid and created_at >= since;
    if n >= 60 then raise exception 'Daily study pack limit reached'; end if;
  end if;
  return new;
end $$;

drop trigger if exists study_packs_daily_limit on public.study_packs;
create trigger study_packs_daily_limit before insert on public.study_packs
  for each row execute function public.enforce_daily_write_limits();

-- ============================== my resources (also in resources.sql) ==============================
-- 1) Courses can now come from a syllabus or from uploaded resources, and carry a mind map.
alter table public.courses add column if not exists kind text not null default 'syllabus';
alter table public.courses drop constraint if exists courses_kind_check;
alter table public.courses add constraint courses_kind_check check (kind in ('syllabus', 'resources'));
alter table public.courses add column if not exists mindmap jsonb;
alter table public.courses drop constraint if exists courses_mindmap_size;
alter table public.courses add constraint courses_mindmap_size
  check (mindmap is null or (jsonb_typeof(mindmap) = 'object' and octet_length(mindmap::text) <= 40000));

-- 2) The text extracted from your files, kept with the course so lessons can be written from
--    YOUR material. Private: only the course owner (and admins) can read it, even if the course
--    itself is shared publicly.
create table if not exists public.course_sources (
  course_id uuid primary key references public.courses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) <= 250000),
  files jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array' and octet_length(files::text) <= 8000),
  created_at timestamptz not null default now()
);
alter table public.course_sources enable row level security;
drop policy if exists "owner reads sources" on public.course_sources;
create policy "owner reads sources" on public.course_sources for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());
drop policy if exists "owner adds sources" on public.course_sources;
create policy "owner adds sources" on public.course_sources for insert to authenticated
  with check (owner_id = auth.uid() and exists (select 1 from public.courses c where c.id = course_id and c.owner_id = auth.uid()));
drop policy if exists "owner deletes sources" on public.course_sources;
create policy "owner deletes sources" on public.course_sources for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());
revoke all on public.course_sources from anon;
grant select, insert, delete on public.course_sources to authenticated;

-- 3) A PRIVATE storage bucket for uploads on their way to processing. Each user may only touch
--    files inside a folder named after their own user id. Files are deleted after processing.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resources', 'resources', false, 20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'text/markdown'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "resources: upload own" on storage.objects;
create policy "resources: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'resources' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "resources: read own" on storage.objects;
create policy "resources: read own" on storage.objects for select to authenticated
  using (bucket_id = 'resources' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "resources: delete own" on storage.objects;
create policy "resources: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'resources' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================== detailed mind maps (also in mindmap.sql) ==============================
alter table public.courses add column if not exists mindmap jsonb;
alter table public.courses drop constraint if exists courses_mindmap_size;
alter table public.courses add constraint courses_mindmap_size
  check (mindmap is null or (jsonb_typeof(mindmap) = 'object' and octet_length(mindmap::text) <= 120000));
-- Column-level: owners may now update the mind map too (still never the owner or kind).
grant update (course, visibility, mindmap) on public.courses to authenticated;

-- ============================== video courses (also in video.sql) ==============================
-- 1) A third kind of course, and the YouTube link it came from.
alter table public.courses drop constraint if exists courses_kind_check;
alter table public.courses add constraint courses_kind_check check (kind in ('syllabus', 'resources', 'video'));
alter table public.courses add column if not exists source_url text;
alter table public.courses drop constraint if exists courses_source_url_check;
alter table public.courses add constraint courses_source_url_check
  check (source_url is null or source_url ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$');

-- 2) The private uploads bucket now also accepts video and audio, up to 50 MB (the free plan's
--    per-file maximum). Documents are still limited to 20 MB by the server.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain', 'text/markdown',
      'video/mp4', 'video/webm', 'video/quicktime',
      'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/webm'
    ]
where id = 'resources';
