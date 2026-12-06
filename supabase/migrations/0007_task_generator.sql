-- Step 6b: server-side task generation, 14 days ahead.
--
-- The database now decides which routines run on each day (yacht_status_on from
-- 0006), and this function creates the tasks. It is safe to run repeatedly:
-- the unique index tasks_one_per_sop_day means a task is never duplicated.
-- A nightly pg_cron job runs it; a manager can also trigger it from Settings.

-- Is this SOP due on this date? Mirrors src/lib/schedule.js isDue().
create or replace function public.sop_due_on(s public.sops, p_date date)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when s.freq = 'daily' then true
    when s.freq = 'weekly' then extract(isodow from p_date)::int = s.anchor
    when s.freq = 'biweekly' then
      extract(isodow from p_date)::int = s.anchor
      and mod(mod(
        case
          when s.starts_on is not null
            then (date_trunc('week', p_date)::date - date_trunc('week', s.starts_on)::date) / 7
          else abs(hashtext(s.id::text)::bigint)
        end, 2) + 2, 2) = 0
    when s.freq = 'monthly' then extract(day from p_date)::int = s.anchor
    when s.freq = 'days' then extract(isodow from p_date)::int = any(s.days)
    else false
  end
$$;

comment on function public.sop_due_on(public.sops, date) is
  'True when the SOP is scheduled on that date. Biweekly uses starts_on, else a stable hash of the id.';

-- Create every routine task for [p_from, p_from + p_days). Returns how many rows
-- were actually created (0 when everything already existed).
create or replace function public.generate_tasks(p_from date default current_date, p_days int default 14)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  d date;
  s public.sops%rowtype;
  y public.yachts%rowtype;
  a public.areas%rowtype;
  total int := 0;
  n int;
begin
  -- The nightly job runs as the database owner (not an app user). Managers may
  -- trigger it from the app; nobody else.
  if private.is_app_user() and not private.is_manager() then
    raise exception 'Only a manager can generate tasks' using errcode = '42501';
  end if;
  if p_days < 1 or p_days > 60 then
    raise exception 'p_days must be between 1 and 60';
  end if;

  for i in 0 .. p_days - 1 loop
    d := p_from + i;

    for s in select * from public.sops where active loop
      continue when not public.sop_due_on(s, d);

      -- One SOP tied to one area (no per-cabin expansion).
      if s.area_id is not null then
        select * into a from public.areas where id = s.area_id;
        continue when a.id is null;
        select * into y from public.yachts where id = a.yacht_id and not archived;
        continue when y.id is null;
        continue when not (public.yacht_status_on(y.id, d) = any(s.applies_in));

        insert into public.tasks (sop_id, yacht_id, area_id, date, due_time, title, category,
                                  duration_min, steps, requires_signoff, source)
        values (s.id, y.id, a.id, d, s.due_time, left(s.title || ' — ' || a.name, 200), s.category,
                s.duration_min,
                (select coalesce(jsonb_agg(jsonb_build_object('text', st, 'done', false)), '[]'::jsonb)
                   from unnest(s.steps) st),
                s.requires_signoff, 'sop')
        on conflict do nothing;
        get diagnostics n = row_count;
        total := total + n;

      -- Whole-yacht routine: one task per matching yacht.
      elsif s.scope = 'yacht' then
        for y in select * from public.yachts
                 where not archived and (s.yacht_id is null or id = s.yacht_id) loop
          continue when not (public.yacht_status_on(y.id, d) = any(s.applies_in));

          insert into public.tasks (sop_id, yacht_id, area_id, date, due_time, title, category,
                                    duration_min, steps, requires_signoff, source)
          values (s.id, y.id, null, d, s.due_time, s.title, s.category, s.duration_min,
                  (select coalesce(jsonb_agg(jsonb_build_object('text', st, 'done', false)), '[]'::jsonb)
                     from unnest(s.steps) st),
                  s.requires_signoff, 'sop')
          on conflict do nothing;
          get diagnostics n = row_count;
          total := total + n;
        end loop;

      -- Per-cabin routine: one task per matching cabin.
      else
        for a in
          select ar.* from public.areas ar
          join public.yachts y2 on y2.id = ar.yacht_id
          where not y2.archived
            and (s.yacht_id is null or ar.yacht_id = s.yacht_id)
            and ar.is_cabin
            and (s.scope = 'cabin'
                 or (s.scope = 'guest_cabin' and ar.grp = 'guest')
                 or (s.scope = 'crew_cabin' and ar.grp = 'crew'))
        loop
          continue when not (public.yacht_status_on(a.yacht_id, d) = any(s.applies_in));

          insert into public.tasks (sop_id, yacht_id, area_id, date, due_time, title, category,
                                    duration_min, steps, requires_signoff, source)
          values (s.id, a.yacht_id, a.id, d, s.due_time, left(s.title || ' — ' || a.name, 200), s.category,
                  s.duration_min,
                  (select coalesce(jsonb_agg(jsonb_build_object('text', st, 'done', false)), '[]'::jsonb)
                     from unnest(s.steps) st),
                  s.requires_signoff, 'sop')
          on conflict do nothing;
          get diagnostics n = row_count;
          total := total + n;
        end loop;
      end if;
    end loop;
  end loop;

  return total;
end $$;

comment on function public.generate_tasks(date, int) is
  'Creates routine tasks for a date range. Idempotent: safe to run as often as wanted.';

revoke all on function public.sop_due_on(public.sops, date) from public, anon;
revoke all on function public.generate_tasks(date, int) from public, anon;
grant execute on function public.sop_due_on(public.sops, date) to authenticated, service_role;
grant execute on function public.generate_tasks(date, int) to authenticated, service_role;

-- Nightly job at 02:00 UTC (03:00/04:00 local, so the UTC date is the local date).
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron is not available here: %', sqlerrm;
  end;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'pegasus-generate-tasks') then
      perform cron.unschedule('pegasus-generate-tasks');
    end if;
    perform cron.schedule(
      'pegasus-generate-tasks',
      '0 2 * * *',
      'select public.generate_tasks(current_date, 14);'
    );
    raise notice 'Scheduled pegasus-generate-tasks nightly at 02:00 UTC.';
  else
    raise notice 'pg_cron unavailable - trigger generation from the app instead.';
  end if;
end $$;

-- Backfill so the app has the next two weeks straight away.
select public.generate_tasks(current_date, 14);
