# Database

Pegasus stores its data in **Supabase**, which provides a Postgres database, logins and file storage. This page explains how the database is organised and how to work with it.

## Projects
| Project | Purpose | Data |
|---|---|---|
| `dcqcmbxdygmzptacfdlu` (EU, Ireland) | **Live app** (was demo/test) | Real fleet loaded 2026-12-06; `npm run db:seed` would replace it with the fictional demo fleet |
| _to be created at go-live_ | **Production** | Real fleet; never seeded |

Scripts read connection details from `.env.local`, which is never committed:

```
SUPABASE_URL=...
SUPABASE_PUBLISHABLE_KEY=...   # public key, the same one the app uses
SUPABASE_SECRET_KEY=...        # admin key: scripts only, never in the app
SUPABASE_DB_HOST=aws-1-eu-west-1.pooler.supabase.com
SUPABASE_DB_USER=postgres.<project-ref>
SUPABASE_DB_PASSWORD=...
PEGASUS_ENV=demo               # seeding refuses to run unless this says demo
DEMO_PASSWORD=...              # password for all demo logins
SUPABASE_ACCESS_TOKEN=sbp_...  # personal token: deploy functions, change auth settings
SUPABASE_PROJECT_REF=...
APP_URL=https://pegasus-interior.netlify.app
```

## Commands
| Command | What it does |
|---|---|
| `npm run db:status` | Lists which migrations have been applied |
| `npm run db:migrate` | Applies new files from `supabase/migrations/` in order. Each runs in a transaction, so a failing migration changes nothing |
| `npm run db:seed` | **Demo only.** Wipes the app data and loads the demo fleet (logins are kept) |
| `npm run db:fleet -- --yes` | Wipes the app data and loads the real fleet (YTL Princess, The Journey, Alexa, Moonraker) with its areas and SOPs. Add `--dry-run` to rehearse (rolled back) or `--remove-demo-users` to delete the demo logins |
| `npm run test:db` | Permission and integrity tests against the demo project. Every test is rolled back, so the data is never changed |
| `npm run supabase:deploy` | Deploys the server functions in `supabase/functions/` |
| `npm run supabase:configure` | Applies the sign-in settings (app address, allowed redirects, sign-up off, minimum 8-character passwords, 24-hour links) and function secrets |

**Rules for changes:** never edit a migration that has already been applied; add a new numbered file instead. Apply it to demo, run `npm run test:db`, and only then apply it to production.

## Scheduled jobs and date rules
- **`pegasus-generate-tasks`** (`pg_cron`, nightly 02:00 UTC) runs
  `select public.generate_tasks(current_date, 14)`. It creates every routine task for the
  next 14 days. It is idempotent and never overwrites a task somebody has touched.
- **`public.generate_tasks(from, days)`** can also be run by a manager from
  **Crew & Settings → Data → Generate 14 days** (managers only; the nightly job runs as the
  database owner). `npm run db:seed` calls it at the end so a fresh demo is complete.
- **`pegasus-generate-turnovers`** (`pg_cron`, nightly 02:05 UTC) runs
  `select public.generate_turnovers(current_date, 14)`. It creates turnover checklists from
  trips: owner arrival/departure, charter turnover, rental changeover. One run per
  trip/kind; a per-boat template is preferred over the shared one.
- **Trip dates stay in step:** a trigger on `trips` updates the due date of its checklists
  when the trip's start or end date changes.
- **`pegasus-push`** (`pg_cron`, every minute) runs `public.push_scan()` (reminders and the
  daily overdue summary) and calls the `send-push` Edge Function with the token stored in
  `app_settings`. Delivery is via Web Push; dead subscriptions are removed automatically.
- **`notifications`** holds the queue (one row per person/notification); RLS lets a person
  read only their own. `tasks.reminder_at` / `reminder_sent_at` drive reminders.
- **`app_settings`** is server-only: clients have no read access (it holds the push token).
- **`public.yacht_status_on(yacht, date)`** decides which routines run on a date: a trip
  covering the date means "guests aboard"; otherwise the boat's `base_status` and the manual
  `guests_aboard` switch apply. It mirrors `src/lib/trips.js`.
- **`public.sop_due_on(sop, date)`** is the date rule: daily, weekly, every two weeks
  (using `starts_on`, else a stable hash of the id), monthly, or selected weekdays.
- **"Once" SOPs** are not generated; they are added to a day by hand from the SOP library.
- **Permissions:** the generator is manager-only through the app and also callable by the
  nightly job/server functions. Migration 0008 fixed the check to use `auth.uid()` because
  inside a `SECURITY DEFINER` function `current_user` is the function owner.

## Tables
**Shared across the fleet:**
- `sops` (an empty yacht means "all yachts")
- `checklist_templates`
- `contacts`
- `profiles`
- `app_settings`

**Belong to a yacht:**
- `areas`
- `trips`
- `tasks`
- `checklist_runs`
- `findings`
- `work_orders`

**Other tables:**
- `task_comments`: comment thread on a task
- `photos`: points to files in the private `photos` storage bucket; each photo is attached to exactly one record
- `leave`: leave and days off per person
- `push_subscriptions`: one per device
- `audit_log`: who changed what and when, filled in automatically

**Key rules built into the database:**
- A record's area must be on the same yacht as the record.
- The generator can never create the same SOP task twice for one area and day.
- Trips can't end before they start.
- Completing a task that needs sign-off puts it in the manager's queue automatically.
- Start and finish times, and who finished the task, are recorded automatically.
- Live updates are published for yachts, areas, SOPs, tasks, task comments, trips, checklist runs, findings, work orders, photos, profiles and leave.
- A photo belongs to exactly one record (task, finding, work order, area, SOP or checklist run); finding photos use the same private `photos` bucket.

## Who can do what (enforced by the database)
| | Manager | Crew | Viewer (shore office) | Not signed in / inactive |
|---|---|---|---|---|
| Yachts, areas, SOPs, templates, trips, work orders | edit | read | read | nothing |
| Contacts, leave | edit | read | — | nothing |
| Tasks | everything | read; create as self; update status, steps, notes, assignee, flags | read | nothing |
| Sign-off (tasks, checklists, work orders) | yes | **no** | no | — |
| Checklist runs | everything | tick items | read | nothing |
| Findings | everything | report (as self) | read | nothing |
| Comments | everything | write as self | read | nothing |
| Profiles | edit anyone, change roles, activate | read; rename self only | read | own profile only |
| Audit log | read | — | — | — |

## Logins and invites
- **Public sign-up is off.** The only way in is an invite from a manager.
- **Inviting someone:** Crew & Settings → Users & access → Invite person. The server function `admin-users` creates the account with the chosen role and returns a **one-time link, valid for 24 hours**. The manager sends it by WhatsApp or email, and the person opens it and chooses a password.
- **No emails are sent by the app yet:** Supabase's built-in mail only reaches the project team. Proper email arrives with notifications (roadmap step 11).
- **Forgotten password:** the manager clicks **Login link** on that person's row and sends it the same way.
- **Last manager is protected:** the database never allows the last active manager to be demoted, deactivated or deleted.
- **Switched-off accounts:** a deactivated person can still sign in but sees an "Account not active" screen and no data.
- Users can't give themselves a role.

## Demo logins
All use the password `DEMO_PASSWORD` from `.env.local`.

| Role | Email |
|---|---|
| Manager | pegasus.manager@example.com |
| Crew | pegasus.sophie@example.com, pegasus.mia@example.com, pegasus.lena@example.com |
| Viewer | pegasus.office@example.com |
| Inactive crew | pegasus.inactive@example.com |

The owner's existing login (thijs.v.dooren@gmail.com) is a **manager** in the demo project and keeps its own password.

**Demo fleet:**
- **Aurora:** charter under way; overdue task; leak finding.
- **Sea Breeze:** owner arrival next week.
- **Wanderer:** rental changeovers; flagged task.
- **Blue Horizon:** in the yard; varnish work order.

**Real fleet (loaded 2026-12-06):**
- **YTL Princess:** 13 areas from the original app, Owner Suite Detail routine.
- **The Journey:** 17 areas, Spa / Sauna Area Clean routine.
- **Alexa:** 11 areas, Staircase & Brass Rail Polish routine.
- **Moonraker:** no areas yet; owner to supply. Only yacht-wide routines run for it.

The demo logins in the table above no longer exist in this project; they were deleted with the real-fleet load and are only recreated by `db:seed` (which also restores the demo fleet).

## Legacy
The table `app_state` holds the old one-JSON-per-user sync used by the current app. It is replaced in roadmap step 5 and then removed.