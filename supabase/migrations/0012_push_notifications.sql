-- Step 10b: Web Push notifications.
-- Enqueues notifications on assignment, flagging, reminders and a daily overdue
-- summary; pg_cron asks the send-push Edge Function to deliver them every minute.

alter table public.tasks add column if not exists reminder_sent_at timestamptz;
alter table public.app_settings add column if not exists push_url text;
alter table public.app_settings add column if not exists push_token text;
alter table public.app_settings add column if not exists push_subject text not null default 'mailto:pegasus@example.com';

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text not null default '',
  url        text not null default '/',
  task_id    uuid references public.tasks(id) on delete cascade,
  dedupe_key text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index if not exists notifications_unsent on public.notifications (created_at) where sent_at is null;
create unique index if not exists notifications_dedupe on public.notifications (profile_id, kind, dedupe_key) where dedupe_key is not null;
alter table public.notifications enable row level security;
revoke all on public.notifications from anon;
drop policy if exists "own notifications" on public.notifications;
create policy "own notifications" on public.notifications for select to authenticated
  using (profile_id = (select auth.uid()));
grant select on public.notifications to authenticated;

-- Insert helper (triggers run as the function owner, so RLS does not block them).
create or replace function private.enqueue_notification(
  p_profile uuid, p_kind text, p_title text, p_body text, p_url text,
  p_task uuid default null, p_dedupe text default null
) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (profile_id, kind, title, body, url, task_id, dedupe_key)
  values (p_profile, p_kind, p_title, p_body, p_url, p_task, p_dedupe)
  on conflict do nothing;
$$;

-- Assignment and "flagged" notifications.
create or replace function private.notify_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mgr record;
  yname text;
begin
  select y.name into yname from public.yachts y where y.id = new.yacht_id;

  if tg_op = 'INSERT' then
    if new.assignee_id is not null and new.assignee_id is distinct from auth.uid() then
      perform private.enqueue_notification(
        new.assignee_id, 'task_assigned', 'New task: ' || new.title,
        coalesce(yname, '') || ' · ' || new.date::text, '/#mytasks', new.id);
    end if;
  else
    if new.assignee_id is not null and new.assignee_id is distinct from old.assignee_id
       and new.assignee_id is distinct from auth.uid() then
      perform private.enqueue_notification(
        new.assignee_id, 'task_assigned', 'New task: ' || new.title,
        coalesce(yname, '') || ' · ' || new.date::text, '/#mytasks', new.id);
    end if;

    if new.status = 'flagged' and old.status is distinct from 'flagged' then
      for mgr in select p.id from public.profiles p where p.role = 'manager' and p.active loop
        perform private.enqueue_notification(
          mgr.id, 'task_flagged', 'Task flagged: ' || new.title,
          coalesce(nullif(new.flag_reason, ''), 'A crew member needs help.') || coalesce(' · ' || yname, ''),
          '/#today', new.id);
      end loop;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists notify_task on public.tasks;
create trigger notify_task after insert or update of assignee_id, status, flag_reason on public.tasks
  for each row execute function private.notify_task();

-- Reminders and the daily overdue summary (called every minute by pg_cron).
create or replace function public.push_scan() returns int
language plpgsql security definer set search_path = '' as $$
declare
  t record;
  mgr record;
  n int;
  total int := 0;
begin
  if auth.uid() is not null and not private.is_manager() then
    raise exception 'Only a manager can run the push scan' using errcode = '42501';
  end if;

  for t in
    select * from public.tasks
    where reminder_at is not null and reminder_at <= now() and reminder_sent_at is null
      and assignee_id is not null and status in ('todo', 'doing', 'flagged')
  loop
    perform private.enqueue_notification(
      t.assignee_id, 'task_reminder', 'Reminder: ' || t.title,
      t.date::text || coalesce(' · ' || (select y.name from public.yachts y where y.id = t.yacht_id), ''),
      '/#mytasks', t.id);
    update public.tasks set reminder_sent_at = now() where id = t.id;
    total := total + 1;
  end loop;

  -- Manager overdue summary once per day, from 06:00 UTC (07:00/08:00 local).
  if extract(hour from (now() at time zone 'UTC')) >= 6 then
    for mgr in select p.id from public.profiles p where p.role = 'manager' and p.active loop
      select count(*)::int into n from public.tasks
      where status in ('todo', 'doing', 'flagged') and date < current_date;
      if n > 0 then
        perform private.enqueue_notification(
          mgr.id, 'overdue_digest', 'Overdue tasks',
          n || ' overdue task' || case when n = 1 then '' else 's' end || ' need attention.',
          '/#today', null, 'overdue-' || current_date::text);
      end if;
    end loop;
  end if;

  return total;
end $$;

revoke all on function public.push_scan() from public, anon;
grant execute on function public.push_scan() to authenticated, service_role;

-- One tick: scan for reminders/overdue, then ask the Edge Function to deliver.
create or replace function public.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  s record;
begin
  perform public.push_scan();
  select * into s from public.app_settings where id;
  if s.push_url is not null and s.push_token is not null then
    perform net.http_post(
      url := s.push_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-pegasus-token', s.push_token),
      body := '{}'::jsonb
    );
  end if;
end $$;
revoke all on function public.push_tick() from public, anon, authenticated;
grant execute on function public.push_tick() to service_role;

-- Every minute.
do $$
begin
  begin
    create extension if not exists pg_net;
  exception when others then
    raise notice 'pg_net is not available: %', sqlerrm;
  end;

  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net') then
    if exists (select 1 from cron.job where jobname = 'pegasus-push') then
      perform cron.unschedule('pegasus-push');
    end if;
    perform cron.schedule('pegasus-push', '* * * * *', 'select public.push_tick();');
    raise notice 'Scheduled pegasus-push every minute.';
  end if;
end $$;
