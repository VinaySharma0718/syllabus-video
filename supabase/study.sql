-- supabase/study.sql — study tools (quiz, flashcards, summary, notes) and each student's progress.
-- Run once in Supabase → SQL Editor (safe to re-run).

-- One "study pack" per topic of a course: { quiz, flashcards, summary, notes } as JSON.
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
