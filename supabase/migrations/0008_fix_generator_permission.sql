-- Fix for 0007: inside a SECURITY DEFINER function current_user is the function
-- owner (postgres), so private.is_app_user() was always false and any signed-in
-- user could call generate_tasks. auth.uid() is still the caller's id, so use
-- that instead: app users always have one, the nightly job and server scripts do not.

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
  if auth.uid() is not null and not private.is_manager() then
    raise exception 'Only a manager can generate tasks' using errcode = '42501';
  end if;
  if p_days < 1 or p_days > 60 then
    raise exception 'p_days must be between 1 and 60';
  end if;

  for i in 0 .. p_days - 1 loop
    d := p_from + i;

    for s in select * from public.sops where active loop
      continue when not public.sop_due_on(s, d);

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

revoke all on function public.generate_tasks(date, int) from public, anon;
grant execute on function public.generate_tasks(date, int) to authenticated, service_role;
