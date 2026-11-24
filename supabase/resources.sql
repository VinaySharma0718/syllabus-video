-- supabase/resources.sql — "My resources": build a course from your own files (PDF, Word,
-- PowerPoint, text). Run once in Supabase → SQL Editor (safe to re-run).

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
