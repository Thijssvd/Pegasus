# Database

Pegasus stores its data in **Supabase**, which provides a Postgres database, logins and file storage. This page explains how the database is organised and how to work with it.

## Projects
| Project | Purpose | Data |
|---|---|---|
| `dcqcmbxdygmzptacfdlu` (EU, Ireland) | **Demo / test** | Fictional fleet; wiped by `npm run db:seed` |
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
```

## Commands
| Command | What it does |
|---|---|
| `npm run db:status` | Lists which migrations have been applied |
| `npm run db:migrate` | Applies new files from `supabase/migrations/` in order. Each runs in a transaction, so a failing migration changes nothing |
| `npm run db:seed` | **Demo only.** Wipes the app data and loads the demo fleet (logins are kept) |
| `npm run test:db` | Permission and integrity tests against the demo project. Every test is rolled back, so the data is never changed |

**Rules for changes:** never edit a migration that has already been applied; add a new numbered file instead. Apply it to demo, run `npm run test:db`, and only then apply it to production.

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

**New logins:**
- A new login starts **inactive** and sees nothing until the manager activates it.
- When the manager invites someone through the app (roadmap step 4), the role is set by the server.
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

## Legacy
The table `app_state` holds the old one-JSON-per-user sync used by the current app. It is replaced in roadmap step 5 and then removed.