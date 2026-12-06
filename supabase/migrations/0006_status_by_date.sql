-- Step 6a: operational status on a date, derived from trips + base status.
--
-- A trip covering the date means "guests aboard", whatever the boat's base status
-- says (a charter during the yard period still has guests). Outside trips the
-- stored base status applies, and inside the season the manual "guests aboard"
-- switch decides. This mirrors src/lib/trips.js, which the screens use offline.

create or replace function public.yacht_status_on(p_yacht uuid, p_date date)
returns public.op_status
language sql
stable
security definer
set search_path = ''
as $$
  select (
    case
      when exists (
        select 1 from public.trips t
        where t.yacht_id = p_yacht
          and p_date between t.starts_on and t.ends_on
      ) then 'in_season_guests'
      when y.base_status = 'off_season' then 'off_season'
      when y.base_status = 'yard' then 'yard'
      when y.base_status = 'crossing' then 'crossing'
      when y.guests_aboard then 'in_season_guests'
      else 'in_season_no_guests'
    end
  )::public.op_status
  from public.yachts y
  where y.id = p_yacht
$$;

comment on function public.yacht_status_on(uuid, date) is
  'Which routines run on a date: a trip wins, otherwise base status + guests_aboard.';

revoke all on function public.yacht_status_on(uuid, date) from public, anon;
grant execute on function public.yacht_status_on(uuid, date) to authenticated;
