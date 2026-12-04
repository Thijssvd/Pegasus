-- Step 5: the app reads and writes these tables directly.

-- Manual "guests aboard" switch (trips also set it automatically; see app).
alter table public.yachts add column if not exists guests_aboard boolean not null default false;

-- Free-text contact (phone / email) on a work order, as in the app.
alter table public.work_orders add column if not exists contact_info text not null default '';

-- Live updates: send row changes to signed-in apps (security rules still apply).
do $$
declare t text;
begin
  foreach t in array array['yachts','areas','sops','tasks','task_comments','trips','checklist_runs','findings','work_orders','photos','profiles'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Create routine tasks without ever duplicating them. Returns the stored row for
-- every requested task: the new one, or the one that already existed.
-- Runs with the caller's rights, so the normal security rules apply.
create or replace function public.insert_generated_tasks(rows jsonb)
returns setof public.tasks
language plpgsql security invoker set search_path = '' as $$
begin
  if jsonb_typeof(rows) <> 'array' then raise exception 'rows must be an array'; end if;
  if jsonb_array_length(rows) > 2000 then raise exception 'too many rows'; end if;
  insert into public.tasks (id, sop_id, yacht_id, area_id, date, due_time, title, category, duration_min, steps, requires_signoff, source)
  select (r->>'id')::uuid, (r->>'sop_id')::uuid, (r->>'yacht_id')::uuid, nullif(r->>'area_id','')::uuid,
         (r->>'date')::date, nullif(r->>'due_time','')::time, r->>'title', coalesce(nullif(r->>'category',''),'Other'),
         coalesce((r->>'duration_min')::int, 0), coalesce(r->'steps','[]'::jsonb), coalesce((r->>'requires_signoff')::boolean, false), 'sop'
  from jsonb_array_elements(rows) r
  on conflict do nothing;

  return query
    select t.* from public.tasks t
    join jsonb_array_elements(rows) r
      on t.sop_id = (r->>'sop_id')::uuid
     and t.yacht_id = (r->>'yacht_id')::uuid
     and t.date = (r->>'date')::date
     and coalesce(t.area_id, '00000000-0000-0000-0000-000000000000'::uuid)
       = coalesce(nullif(r->>'area_id','')::uuid, '00000000-0000-0000-0000-000000000000'::uuid);
end $$;
revoke all on function public.insert_generated_tasks(jsonb) from public, anon;
grant execute on function public.insert_generated_tasks(jsonb) to authenticated;

-- Shared template for the guest readiness checklist on the Overview tab.
insert into public.checklist_templates (name, kind, items)
select 'Guest readiness', 'custom', array['Cabins set to standard','Welcome amenities & toiletries placed','Wine/champagne chilled, glassware set','Fresh flowers arranged','Lighting & cabin temperature set','Final walkthrough & sign-off']
where not exists (select 1 from public.checklist_templates where name = 'Guest readiness');

-- The old one-JSON-per-user sync is replaced by the tables above.
drop table if exists public.app_state;