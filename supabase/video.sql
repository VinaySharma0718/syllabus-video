-- supabase/video.sql — courses from a YouTube link or your own video/audio file.
-- Run once in Supabase → SQL Editor (safe to re-run).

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
