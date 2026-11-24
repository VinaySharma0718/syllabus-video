-- supabase/fix-profiles.sql — repair: make sure every account has a profile.
-- 1) (Re)installs the sign-up trigger. 2) Creates profiles for accounts that don't have one.
-- If no admin exists yet, the EARLIEST account becomes the admin ("master").
-- Safe to run more than once.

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

insert into public.profiles (id, display_name, role)
select
  u.id,
  left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1)), 60),
  case
    when not exists (select 1 from public.profiles where role = 'admin')
     and u.created_at = (select min(created_at) from auth.users)
    then 'admin' else 'student'
  end
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- Show the result.
select p.display_name, p.role, u.email, u.created_at
from public.profiles p join auth.users u on u.id = p.id
order by u.created_at;
