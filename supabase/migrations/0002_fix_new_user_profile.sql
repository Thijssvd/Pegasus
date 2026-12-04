-- Fix: new users without a role crashed the sign-up (active was NULL).
-- Also read the role from app_metadata.pegasus_role (avoids clashing with the
-- auth system's own "role" field).
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r text := coalesce(new.raw_app_meta_data->>'pegasus_role', new.raw_app_meta_data->>'role');
begin
  insert into public.profiles (id, full_name, role, active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1)),
    case when r in ('manager','crew','viewer') then r::public.app_role else 'crew' end,
    coalesce(r in ('manager','crew','viewer'), false)
  )
  on conflict (id) do nothing;
  return new;
end $$;