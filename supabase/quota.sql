-- supabase/quota.sql — daily allowance per account, so one person can't use up the shared
-- free AI quota. Run once in Supabase → SQL Editor (safe to re-run).
--
-- Students: 3 syllabus uploads and 10 new lessons per day (UTC). Admins: unlimited.
-- Watching saved, shared or reused lessons never counts.
-- To change the numbers, edit them in my_quota() below and run this file again.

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
