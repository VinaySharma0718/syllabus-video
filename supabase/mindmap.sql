-- supabase/mindmap.sql — detailed mind maps: course owners (and admins) can save a larger,
-- detailed map on any course. Run once in Supabase → SQL Editor (safe to re-run).
alter table public.courses add column if not exists mindmap jsonb;
alter table public.courses drop constraint if exists courses_mindmap_size;
alter table public.courses add constraint courses_mindmap_size
  check (mindmap is null or (jsonb_typeof(mindmap) = 'object' and octet_length(mindmap::text) <= 120000));
-- Column-level: owners may now update the mind map too (still never the owner or kind).
grant update (course, visibility, mindmap) on public.courses to authenticated;
