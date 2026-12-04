-- Users & access: email on profiles, a manager-only user list, and a guard so
-- the fleet can never be left without an active manager.

alter table public.profiles add column if not exists email text not null default '';
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email = '';

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r text := coalesce(new.raw_app_meta_data->>'pegasus_role', new.raw_app_meta_data->>'role');
begin
  insert into public.profiles (id, full_name, email, role, active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1)),
    coalesce(new.email, ''),
    case when r in ('manager','crew','viewer') then r::public.app_role else 'crew' end,
    coalesce(r in ('manager','crew','viewer'), false)
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

-- Keep profiles.email in step when an address changes.
create or replace function private.sync_user_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;
drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function private.sync_user_email();

-- Email is not something users edit themselves.
create or replace function private.guard_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_app_user() and not private.is_manager()
     and (new.role is distinct from old.role or new.active is distinct from old.active
          or new.id is distinct from old.id or new.email is distinct from old.email) then
    raise exception 'Only a manager can change roles or activate users' using errcode = '42501';
  end if;
  if private.is_app_user() and new.email is distinct from old.email then
    raise exception 'Email can only be changed through the account itself' using errcode = '42501';
  end if;
  -- Never leave the fleet without an active manager.
  if old.role = 'manager' and old.active and (new.role <> 'manager' or not new.active)
     and not exists (select 1 from public.profiles p where p.role = 'manager' and p.active and p.id <> old.id) then
    raise exception 'There must always be at least one active manager' using errcode = '23514';
  end if;
  return new;
end $$;

create or replace function private.guard_profile_delete() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.role = 'manager' and old.active
     and not exists (select 1 from public.profiles p where p.role = 'manager' and p.active and p.id <> old.id) then
    raise exception 'There must always be at least one active manager' using errcode = '23514';
  end if;
  return old;
end $$;
drop trigger if exists guard_profile_delete on public.profiles;
create trigger guard_profile_delete before delete on public.profiles
  for each row execute function private.guard_profile_delete();

-- Manager-only list of everyone with login status (joined / invited / last sign-in).
create or replace function public.admin_list_users()
returns table (id uuid, full_name text, email text, role public.app_role, active boolean,
               joined boolean, invited_at timestamptz, last_sign_in_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_manager() then
    raise exception 'Only a manager can list users' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, coalesce(nullif(p.email,''), u.email::text), p.role, p.active,
           (u.email_confirmed_at is not null and u.encrypted_password is not null and u.encrypted_password <> ''),
           u.invited_at, u.last_sign_in_at, p.created_at
    from public.profiles p join auth.users u on u.id = p.id
    order by p.active desc, p.role, p.full_name;
end $$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;