-- Step 9: turnover checklists created from trips.
--  - owner trip:      Owner arrival (due start) + Owner departure (due end)
--  - charter trip:    Charter turnover (due start)
--  - rental trip:     Rental changeover (due start)
--  - day trip:        no turnover checklist
-- Arrival/charter/rental checks become visible 2 days before the start date;
-- departure checks 14 days before the end date. Idempotent: one run per trip/kind.

create or replace function public.generate_turnovers(p_from date default current_date, p_days int default 14)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.trips%rowtype;
  tpl public.checklist_templates%rowtype;
  kinds public.checklist_kind[];
  k public.checklist_kind;
  due date;
  run_title text;
  yacht_name text;
  total int := 0;
  n int;
begin
  if auth.uid() is not null and not private.is_manager() then
    raise exception 'Only a manager can generate checklists' using errcode = '42501';
  end if;
  if p_days < 1 or p_days > 60 then
    raise exception 'p_days must be between 1 and 60';
  end if;

  for t in select * from public.trips loop
    if t.type = 'owner' then
      kinds := array['owner_arrival','owner_departure']::public.checklist_kind[];
    elsif t.type = 'charter' then
      kinds := array['charter_turnover']::public.checklist_kind[];
    elsif t.type = 'rental' then
      kinds := array['rental_changeover']::public.checklist_kind[];
    else
      kinds := array[]::public.checklist_kind[];
    end if;

    select y.name into yacht_name from public.yachts y where y.id = t.yacht_id;

    foreach k in array kinds loop
      if k = 'owner_departure' then
        due := t.ends_on;
        continue when due < p_from or due > p_from + p_days;
      else
        due := t.starts_on;
        -- 2-day lead time; also catch an active trip whose run was missed.
        continue when not (
          (due >= p_from and due <= p_from + 2)
          or (due < p_from and t.ends_on >= p_from)
        );
      end if;

      select * into tpl
      from public.checklist_templates
      where active
        and checklist_templates.kind = k
        and (checklist_templates.yacht_id is null or checklist_templates.yacht_id = t.yacht_id)
      order by (checklist_templates.yacht_id is not null) desc
      limit 1;
      continue when tpl.id is null;

      run_title := case k
        when 'owner_arrival' then 'Owner arrival'
        when 'owner_departure' then 'Owner departure'
        when 'charter_turnover' then 'Charter turnover'
        when 'rental_changeover' then 'Rental changeover'
        else 'Checklist'
      end || coalesce(' — ' || yacht_name, '');

      insert into public.checklist_runs (yacht_id, trip_id, template_id, kind, title, due_date, items)
      values (
        t.yacht_id, t.id, tpl.id, k, run_title, due,
        (select coalesce(jsonb_agg(jsonb_build_object('text', it, 'done', false, 'ok', null, 'note', '')), '[]'::jsonb)
           from unnest(tpl.items) it)
      )
      on conflict do nothing;
      get diagnostics n = row_count;
      total := total + n;
    end loop;
  end loop;
  return total;
end $$;

comment on function public.generate_turnovers(date, int) is
  'Creates turnover checklist runs from trips. Idempotent.';

revoke all on function public.generate_turnovers(date, int) from public, anon;
grant execute on function public.generate_turnovers(date, int) to authenticated, service_role;

-- Template edits should reach other phones.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'checklist_templates'
  ) then
    alter publication supabase_realtime add table public.checklist_templates;
  end if;
end $$;

-- Editing a trip's dates keeps its checklist due dates in step.
create or replace function private.sync_trip_checklist_due() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.checklist_runs
  set due_date = case when kind = 'owner_departure' then new.ends_on else new.starts_on end
  where trip_id = new.id;
  return new;
end $$;
drop trigger if exists sync_trip_checklist_due on public.trips;
create trigger sync_trip_checklist_due after update of starts_on, ends_on on public.trips
  for each row execute function private.sync_trip_checklist_due();

-- Nightly job, five minutes after the task generator.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'pegasus-generate-turnovers') then
      perform cron.unschedule('pegasus-generate-turnovers');
    end if;
    perform cron.schedule(
      'pegasus-generate-turnovers',
      '5 2 * * *',
      'select public.generate_turnovers(current_date, 14);'
    );
    raise notice 'Scheduled pegasus-generate-turnovers nightly at 02:05 UTC.';
  end if;
end $$;

-- Backfill for existing trips.
select public.generate_turnovers(current_date, 14);
