-- Pegasus core schema: tables, roles, security rules (RLS), integrity and audit triggers.
-- Applied by `npm run db:migrate`. Never edit a migration that has been applied; add a new one.

create schema if not exists private;
grant usage on schema private to authenticated, anon, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role       as enum ('manager','crew','viewer');
create type public.yacht_status   as enum ('off_season','in_season','yard','crossing');
create type public.op_status      as enum ('off_season','in_season_no_guests','in_season_guests','yard','crossing');
create type public.area_group     as enum ('guest','crew','common');
create type public.sop_freq       as enum ('daily','weekly','biweekly','monthly','days','once');
create type public.sop_scope      as enum ('yacht','guest_cabin','crew_cabin','cabin');
create type public.task_status    as enum ('todo','doing','done','skipped','flagged');
create type public.signoff_status as enum ('none','pending','approved','rejected');
create type public.priority       as enum ('low','normal','high');
create type public.trip_type      as enum ('owner','charter','rental','day');
create type public.checklist_kind as enum ('owner_arrival','owner_departure','charter_turnover','rental_changeover','custom');
create type public.finding_status as enum ('open','assigned','work_order','resolved');
create type public.severity       as enum ('low','medium','high');
create type public.wo_status      as enum ('scheduled','in_progress','done','signed_off');
create type public.contact_kind   as enum ('supplier','contractor','other');
create type public.leave_kind     as enum ('leave','day_off');
create type public.photo_kind     as enum ('before','after','reference','evidence');

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  role        public.app_role not null default 'crew',
  active      boolean not null default false,
  color       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'One row per login. Inactive users can sign in but see nothing.';

-- Role helpers used by every security rule. SECURITY DEFINER so they can read
-- profiles without recursing into profiles' own rules.
create function private.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.active
$$;
create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$ select private.my_role() is not null $$;
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(private.my_role() in ('manager','crew'), false) $$;
create function private.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(private.my_role() = 'manager', false) $$;
grant execute on all functions in schema private to authenticated, anon, service_role;

-- True when the statement comes from an app user (through the API) rather than
-- from an admin script/server function, which are trusted.
create function private.is_app_user() returns boolean
language sql stable set search_path = '' as $$ select current_user in ('authenticated','anon') $$;

-- New logins get a profile automatically. The role comes from app_metadata,
-- which only the server (secret key) can set; anyone else starts inactive.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r text := new.raw_app_meta_data->>'role';
begin
  insert into public.profiles (id, full_name, role, active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1)),
    case when r in ('manager','crew','viewer') then r::public.app_role else 'crew' end,
    r in ('manager','crew','viewer')
  )
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Fleet
-- ---------------------------------------------------------------------------
create table public.yachts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  short_code  text check (char_length(short_code) <= 8),
  color       text not null default '#2a6f97',
  base_status public.yacht_status not null default 'in_season',
  archived    boolean not null default false,
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.areas (
  id          uuid primary key default gen_random_uuid(),
  yacht_id    uuid not null references public.yachts(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  grp         public.area_group not null default 'common',
  is_cabin    boolean not null default false,
  details     text not null default '',
  notes       text not null default '',
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.areas (yacht_id);

create table public.contacts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  company     text not null default '',
  kind        public.contact_kind not null default 'contractor',
  phone       text not null default '',
  email       text not null default '',
  notes       text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- SOPs (routines) and tasks
-- ---------------------------------------------------------------------------
create table public.sops (
  id               uuid primary key default gen_random_uuid(),
  yacht_id         uuid references public.yachts(id) on delete cascade,      -- null = all yachts
  area_id          uuid references public.areas(id) on delete set null,
  title            text not null check (char_length(title) between 1 and 120),
  category         text not null default 'Other',
  freq             public.sop_freq not null default 'weekly',
  anchor           int check (anchor between 1 and 28),                       -- weekday 1-7 (Mon-Sun) or day of month 1-28
  days             int[] not null default '{}',                               -- weekdays for freq = 'days'
  starts_on        date,                                                      -- first occurrence (biweekly) / the date (once)
  due_time         time,
  scope            public.sop_scope not null default 'yacht',
  applies_in       public.op_status[] not null default '{off_season,in_season_no_guests,in_season_guests,yard,crossing}',
  duration_min     int not null default 30 check (duration_min between 0 and 1440),
  steps            text[] not null default '{}',
  materials        text not null default '',
  safety           text not null default '',
  requires_signoff boolean not null default false,
  active           boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (area_id is null or yacht_id is not null),
  check (days <@ array[1,2,3,4,5,6,7])
);
create index on public.sops (yacht_id);

create table public.trips (
  id           uuid primary key default gen_random_uuid(),
  yacht_id     uuid not null references public.yachts(id) on delete cascade,
  type         public.trip_type not null,
  title        text not null default '',
  starts_on    date not null,
  ends_on      date not null,
  guests_count int check (guests_count between 0 and 100),
  notes        text not null default '',
  created_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index on public.trips (yacht_id, starts_on);

create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  yacht_id         uuid not null references public.yachts(id) on delete cascade,
  area_id          uuid references public.areas(id) on delete set null,
  sop_id           uuid references public.sops(id) on delete set null,
  trip_id          uuid references public.trips(id) on delete set null,
  date             date not null,
  due_time         time,
  title            text not null check (char_length(title) between 1 and 200),
  category         text not null default 'Other',
  priority         public.priority not null default 'normal',
  duration_min     int not null default 0 check (duration_min between 0 and 1440),
  assignee_id      uuid references public.profiles(id) on delete set null,
  status           public.task_status not null default 'todo',
  flag_reason      text not null default '',
  skip_reason      text not null default '',
  steps            jsonb not null default '[]' check (jsonb_typeof(steps) = 'array'),
  note             text not null default '',
  requires_signoff boolean not null default false,
  signoff_status   public.signoff_status not null default 'none',
  signed_off_by    uuid references public.profiles(id) on delete set null,
  signed_off_at    timestamptz,
  signoff_note     text not null default '',
  started_at       timestamptz,
  completed_at     timestamptz,
  completed_by     uuid references public.profiles(id) on delete set null,
  reminder_at      timestamptz,
  source           text not null default 'manual' check (source in ('manual','sop','finding','checklist','assistant')),
  created_by       uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index on public.tasks (date, yacht_id);
create index on public.tasks (assignee_id, date);
create index on public.tasks (status) where status in ('todo','doing','flagged');
-- The task generator can safely run repeatedly: one task per SOP, yacht, area and day.
create unique index tasks_one_per_sop_day on public.tasks
  (sop_id, yacht_id, coalesce(area_id, '00000000-0000-0000-0000-000000000000'::uuid), date)
  where sop_id is not null;

create table public.task_comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks(id) on delete cascade,
  author_id  uuid references public.profiles(id) on delete set null default auth.uid(),
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on public.task_comments (task_id, created_at);

-- ---------------------------------------------------------------------------
-- Checklists (turnovers)
-- ---------------------------------------------------------------------------
create table public.checklist_templates (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  kind       public.checklist_kind not null default 'custom',
  yacht_id   uuid references public.yachts(id) on delete cascade,   -- null = shared
  items      text[] not null default '{}',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.checklist_runs (
  id             uuid primary key default gen_random_uuid(),
  yacht_id       uuid not null references public.yachts(id) on delete cascade,
  trip_id        uuid references public.trips(id) on delete cascade,
  template_id    uuid references public.checklist_templates(id) on delete set null,
  kind           public.checklist_kind not null default 'custom',
  title          text not null,
  due_date       date not null,
  items          jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),  -- [{text, done, ok, note, done_by, done_at}]
  signed_off_by  uuid references public.profiles(id) on delete set null,
  signed_off_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on public.checklist_runs (yacht_id, due_date);
create unique index checklist_runs_one_per_trip_kind on public.checklist_runs (trip_id, kind) where trip_id is not null;

-- ---------------------------------------------------------------------------
-- Findings and work orders
-- ---------------------------------------------------------------------------
create table public.work_orders (
  id            uuid primary key default gen_random_uuid(),
  yacht_id      uuid not null references public.yachts(id) on delete cascade,
  area_id       uuid references public.areas(id) on delete set null,
  contact_id    uuid references public.contacts(id) on delete set null,
  title         text not null check (char_length(title) between 1 and 200),
  contractor    text not null default '',
  scope         text not null default '',
  start_date    date,
  due_date      date,
  due_time      time,
  invoice_ref   text not null default '',
  status        public.wo_status not null default 'scheduled',
  signed_off_by uuid references public.profiles(id) on delete set null,
  signed_off_at timestamptz,
  created_by    uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on public.work_orders (yacht_id, status);

create table public.findings (
  id            uuid primary key default gen_random_uuid(),
  yacht_id      uuid not null references public.yachts(id) on delete cascade,
  area_id       uuid references public.areas(id) on delete set null,
  type          text not null default 'Other',
  severity      public.severity not null default 'medium',
  note          text not null default '' check (char_length(note) <= 4000),
  status        public.finding_status not null default 'open',
  task_id       uuid references public.tasks(id) on delete set null,
  work_order_id uuid references public.work_orders(id) on delete set null,
  reported_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  resolved_by   uuid references public.profiles(id) on delete set null,
  resolved_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on public.findings (yacht_id, status);

-- ---------------------------------------------------------------------------
-- Photos, leave, notifications, settings, audit
-- ---------------------------------------------------------------------------
create table public.photos (
  id               uuid primary key default gen_random_uuid(),
  storage_path     text not null unique,
  kind             public.photo_kind not null default 'evidence',
  caption          text not null default '',
  task_id          uuid references public.tasks(id) on delete cascade,
  finding_id       uuid references public.findings(id) on delete cascade,
  work_order_id    uuid references public.work_orders(id) on delete cascade,
  area_id          uuid references public.areas(id) on delete cascade,
  sop_id           uuid references public.sops(id) on delete cascade,
  checklist_run_id uuid references public.checklist_runs(id) on delete cascade,
  uploaded_by      uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  check (num_nonnulls(task_id, finding_id, work_order_id, area_id, sop_id, checklist_run_id) = 1)
);

create table public.leave (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  starts_on  date not null,
  ends_on    date not null,
  kind       public.leave_kind not null default 'leave',
  note       text not null default '',
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index on public.leave (profile_id, starts_on);

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  endpoint   text not null unique,
  p256dh     text not null,
  auth_key   text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now()
);

create table public.app_settings (
  id                        boolean primary key default true check (id),
  timezone                  text not null default 'Europe/Amsterdam',
  digest_time               time not null default '07:00',
  weekly_report_day         int  not null default 1 check (weekly_report_day between 1 and 7),
  weekly_report_time        time not null default '07:00',
  weekly_report_recipients  text[] not null default '{}',
  updated_at                timestamptz not null default now()
);
insert into public.app_settings (id) values (true);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  row_id     uuid,
  action     text not null,
  actor      uuid,
  at         timestamptz not null default now(),
  changes    jsonb
);
create index on public.audit_log (table_name, row_id);
create index on public.audit_log (at desc);

-- ---------------------------------------------------------------------------
-- Triggers: updated_at, same-yacht integrity, crew restrictions, audit
-- ---------------------------------------------------------------------------
create function private.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- An area must belong to the same yacht as the record that points at it.
create function private.check_area_yacht() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.area_id is not null and not exists (
    select 1 from public.areas a where a.id = new.area_id and a.yacht_id = new.yacht_id) then
    raise exception 'Area does not belong to this yacht' using errcode = '23514';
  end if;
  return new;
end $$;

-- Profiles: only a manager may change roles or activate/deactivate people.
create function private.guard_profile() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_app_user() and not private.is_manager()
     and (new.role is distinct from old.role or new.active is distinct from old.active or new.id is distinct from old.id) then
    raise exception 'Only a manager can change roles or activate users' using errcode = '42501';
  end if;
  return new;
end $$;

-- Tasks: status bookkeeping for everyone; crew cannot sign off or re-home tasks.
create function private.guard_task() returns trigger language plpgsql set search_path = '' as $$
declare mgr boolean := private.is_manager();
begin
  if tg_op = 'INSERT' then
    if private.is_app_user() and not mgr then
      if new.created_by is distinct from auth.uid() then
        raise exception 'Tasks must be created as yourself' using errcode = '42501'; end if;
      if new.signoff_status <> 'none' or new.signed_off_by is not null or new.signed_off_at is not null then
        raise exception 'Only a manager can sign off tasks' using errcode = '42501'; end if;
    end if;
  else
    if private.is_app_user() and not mgr and (
         new.signoff_status is distinct from old.signoff_status
      or new.signed_off_by  is distinct from old.signed_off_by
      or new.signed_off_at  is distinct from old.signed_off_at
      or new.signoff_note   is distinct from old.signoff_note
      or new.requires_signoff is distinct from old.requires_signoff
      or new.yacht_id is distinct from old.yacht_id
      or new.sop_id   is distinct from old.sop_id
      or new.created_by is distinct from old.created_by) then
      raise exception 'Only a manager can change sign-off, yacht or origin of a task' using errcode = '42501';
    end if;
  end if;

  if new.status = 'doing' and new.started_at is null then new.started_at := now(); end if;
  if new.status = 'done' then
    if new.completed_at is null then new.completed_at := now(); end if;
    if new.completed_by is null then new.completed_by := auth.uid(); end if;
    if new.requires_signoff and new.signoff_status in ('none','rejected')
       and (tg_op = 'INSERT' or old.status is distinct from 'done') then
      new.signoff_status := 'pending';
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'done' then
    new.completed_at := null; new.completed_by := null;
    if new.signoff_status = 'pending' then new.signoff_status := 'none'; end if;
  end if;
  if new.signoff_status in ('approved','rejected') and new.signed_off_at is null then
    new.signed_off_at := now(); new.signed_off_by := coalesce(new.signed_off_by, auth.uid());
  end if;
  return new;
end $$;

-- Checklist runs: crew may tick items; only a manager signs off or re-targets.
create function private.guard_checklist_run() returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_app_user() and not private.is_manager() and (
       new.signed_off_by is distinct from old.signed_off_by or new.signed_off_at is distinct from old.signed_off_at
    or new.yacht_id is distinct from old.yacht_id or new.trip_id is distinct from old.trip_id
    or new.template_id is distinct from old.template_id or new.due_date is distinct from old.due_date
    or new.kind is distinct from old.kind) then
    raise exception 'Only a manager can sign off or change a checklist' using errcode = '42501';
  end if;
  return new;
end $$;

-- Audit trail: who changed what, when. Stores only the fields that changed.
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  diff jsonb := '{}';
  k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k <> 'updated_at' and (o->k) is distinct from (n->k) then
        diff := diff || jsonb_build_object(k, jsonb_build_array(o->k, n->k));
      end if;
    end loop;
    if diff = '{}' then return null; end if;
  elsif tg_op = 'INSERT' then diff := n;
  else diff := o;
  end if;
  insert into public.audit_log (table_name, row_id, action, actor, changes)
  values (tg_table_name, coalesce((n->>'id')::uuid, (o->>'id')::uuid), lower(tg_op), auth.uid(), diff);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','yachts','areas','contacts','sops','trips','tasks','checklist_templates','checklist_runs','work_orders','findings','app_settings'] loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t);
  end loop;
  foreach t in array array['profiles','yachts','areas','contacts','sops','trips','tasks','task_comments','checklist_templates','checklist_runs','work_orders','findings','photos','leave','app_settings'] loop
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
  foreach t in array array['sops','tasks','work_orders','findings'] loop
    execute format('create trigger check_area_yacht before insert or update of area_id, yacht_id on public.%I for each row execute function private.check_area_yacht()', t);
  end loop;
end $$;
create trigger guard_profile before update on public.profiles for each row execute function private.guard_profile();
create trigger guard_task before insert or update on public.tasks for each row execute function private.guard_task();
create trigger guard_checklist_run before update on public.checklist_runs for each row execute function private.guard_checklist_run();

-- ---------------------------------------------------------------------------
-- Security rules (row level security)
--   manager: everything · crew: do the work · viewer: read-only dashboard
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','yachts','areas','contacts','sops','trips','tasks','task_comments','checklist_templates','checklist_runs','work_orders','findings','photos','leave','push_subscriptions','app_settings','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;

  -- Fleet setup: everyone signed in reads, only the manager writes.
  foreach t in array array['yachts','areas','sops','checklist_templates','trips','work_orders'] loop
    execute format('create policy "members read" on public.%I for select to authenticated using ((select private.is_member()))', t);
    execute format('create policy "manager writes" on public.%I for all to authenticated using ((select private.is_manager())) with check ((select private.is_manager()))', t);
  end loop;

  -- Staff-only data (hidden from the read-only viewer role).
  foreach t in array array['contacts','leave'] loop
    execute format('create policy "staff read" on public.%I for select to authenticated using ((select private.is_staff()))', t);
    execute format('create policy "manager writes" on public.%I for all to authenticated using ((select private.is_manager())) with check ((select private.is_manager()))', t);
  end loop;
end $$;

create policy "members read, self always" on public.profiles for select to authenticated
  using ((select private.is_member()) or id = (select auth.uid()));
create policy "manager or self updates" on public.profiles for update to authenticated
  using ((select private.is_manager()) or id = (select auth.uid()))
  with check ((select private.is_manager()) or id = (select auth.uid()));
create policy "manager inserts" on public.profiles for insert to authenticated with check ((select private.is_manager()));
create policy "manager deletes" on public.profiles for delete to authenticated using ((select private.is_manager()));

create policy "members read" on public.tasks for select to authenticated using ((select private.is_member()));
create policy "staff create" on public.tasks for insert to authenticated with check ((select private.is_staff()));
create policy "staff update" on public.tasks for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "manager deletes" on public.tasks for delete to authenticated using ((select private.is_manager()));

create policy "members read" on public.task_comments for select to authenticated using ((select private.is_member()));
create policy "staff comment as self" on public.task_comments for insert to authenticated
  with check ((select private.is_staff()) and author_id = (select auth.uid()));
create policy "author or manager edits" on public.task_comments for update to authenticated
  using (author_id = (select auth.uid()) or (select private.is_manager()))
  with check (author_id = (select auth.uid()) or (select private.is_manager()));
create policy "author or manager deletes" on public.task_comments for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_manager()));

create policy "members read" on public.checklist_runs for select to authenticated using ((select private.is_member()));
create policy "manager creates" on public.checklist_runs for insert to authenticated with check ((select private.is_manager()));
create policy "staff tick items" on public.checklist_runs for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "manager deletes" on public.checklist_runs for delete to authenticated using ((select private.is_manager()));

create policy "members read" on public.findings for select to authenticated using ((select private.is_member()));
create policy "staff report as self" on public.findings for insert to authenticated
  with check ((select private.is_manager()) or ((select private.is_staff()) and reported_by = (select auth.uid()) and status = 'open'));
create policy "manager updates" on public.findings for update to authenticated
  using ((select private.is_manager())) with check ((select private.is_manager()));
create policy "manager deletes" on public.findings for delete to authenticated using ((select private.is_manager()));

create policy "members read" on public.photos for select to authenticated using ((select private.is_member()));
create policy "staff upload as self" on public.photos for insert to authenticated
  with check ((select private.is_staff()) and uploaded_by = (select auth.uid()));
create policy "uploader or manager deletes" on public.photos for delete to authenticated
  using ((select private.is_manager()) or ((select private.is_staff()) and uploaded_by = (select auth.uid())));

create policy "own subscriptions" on public.push_subscriptions for all to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

create policy "members read" on public.app_settings for select to authenticated using ((select private.is_member()));
create policy "manager updates" on public.app_settings for update to authenticated
  using ((select private.is_manager())) with check ((select private.is_manager()));

create policy "manager reads" on public.audit_log for select to authenticated using ((select private.is_manager()));

-- ---------------------------------------------------------------------------
-- Photo storage (private bucket)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "pegasus members read photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select private.is_member()));
create policy "pegasus staff upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select private.is_staff()));
create policy "pegasus uploader or manager deletes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((select private.is_manager()) or owner_id = (select auth.uid())::text));