# Pegasus — Roadmap (Phase 3)

_Status: **approved**; steps 1–5 shipped. **Revised 2026-12-06** after a plan review: order changed, decisions recorded, a production-readiness phase added._
_Based on `docs/REQUIREMENTS.md` (confirmed 2026-12-04), `docs/CURRENT_STATE.md`, and the decisions in §5._

---

## 1. Target architecture

### In one picture

```mermaid
flowchart LR
  subgraph Phone/Laptop
    A[Pegasus web app<br/>installable PWA]
  end
  subgraph Netlify
    H[Static hosting<br/>builds from GitHub]
  end
  subgraph Supabase EU
    DB[(Postgres database<br/>tables + security rules)]
    AU[Logins<br/>email + invites]
    ST[Photo storage]
    RT[Live updates]
    EF[Server functions:<br/>task generator, push,<br/>emails, invites]
    CR[Timer: nightly + every 15 min]
  end
  A <--> H
  A <--> AU
  A <--> DB
  A <--> ST
  RT --> A
  CR --> EF --> DB
  EF -->|Web Push| A
  EF -->|Email via Resend| M[Inbox]
```

### What changes, and why

| Area | Today | Target | Why |
|---|---|---|---|
| Code layout | One 2,700-line `index.html` (removed in step 2) | **Small files** (`src/views/today.js`, `src/lib/schedule.js`, …) bundled by **Vite** | Safer changes, no more merge disasters, and the tests check the real code instead of a copy |
| UI technique | Plain JavaScript building HTML strings | **Kept** (no React/Vue rewrite) | It works and is fast. A framework would mean rewriting every screen for no gain to you |
| Data | Proper tables (step 5) | Same, plus **server-side generation and reporting queries** | Several people work at once without overwriting each other. Roles are enforced. Real history |
| Who sees what | Row-level security (step 3) | Kept; **viewer gets a dedicated dashboard** | The rules hold even if someone tampers with the app |
| Photos | Supabase Storage (step 5) | Kept, compressed to ~200 KB | Shared with everyone, backed up |
| Task creation | Created by a phone for the days it opens | **Server job creates tasks 14 days ahead every night**; missed tasks become **overdue** | Nothing is skipped silently, reports are complete, and crew see upcoming work |
| Live updates | Supabase realtime | Kept | Changes appear within a second |
| Notifications | None | **Email first**, then **Web Push** (free, no app store) | Requirement; email is lower risk and is reused by reports |
| Offline | Cached app shell, no offline writes | **Online-first** with a cached shell and a clear "you're offline" banner | You said users are online. Real offline sync is complex and was a source of data loss |
| AI assistant | Hidden | **Hidden** (code kept for later) | Requirement |
| Deploy | Netlify runs tests + build | Kept, plus a **separate CI job for database and end-to-end tests** | Today's outage could not happen again, and permissions are checked continuously |

**Environments:** two Supabase projects.
- **pegasus-demo**: fictional fleet, used for testing and trying things out. Free tier (can pause when idle — the nightly CI job also keeps it awake).
- **pegasus-prod**: your real fleet. Upgrade to **Pro (~$25/month) when crew start using it**; Pro includes daily backups and stops inactivity pausing.
- Add a **third, throwaway preview project** only if a risky migration needs testing; otherwise demo → prod is enough.

**Running costs at go-live:** Supabase Pro ~$25/month; Netlify, Resend (100/day, 3,000/month) and Web Push $0 at this size; optional domain ~€12/year. Confirmed against vendor pages on 2026-12-06.

---

## 2. Data model (version 1)

Shared across the fleet: **SOPs, checklist templates, contacts, guests** (later). Everything else belongs to a yacht.

```mermaid
erDiagram
  profiles ||--o{ tasks : "assigned / completes"
  profiles ||--o{ leave : has
  profiles ||--o{ push_subscriptions : has
  yachts ||--o{ areas : has
  yachts ||--o{ trips : has
  yachts ||--o{ tasks : has
  yachts ||--o{ findings : has
  yachts ||--o{ work_orders : has
  sops ||--o{ tasks : generates
  areas ||--o{ tasks : "per cabin"
  tasks ||--o{ task_comments : has
  trips ||--o{ checklist_runs : triggers
  checklist_templates ||--o{ checklist_runs : "copied into"
  findings ||--o| tasks : "assigned as"
  findings ||--o| work_orders : "escalated to"
  contacts ||--o{ work_orders : does
```

| Table | Key fields | Notes |
|---|---|---|
| `profiles` | id (= login), full_name, **role** (manager / crew / viewer), active | Created by invitation from the manager |
| `yachts` | name, colour, **base_status** (off_season, in_season, yard, crossing), guests_aboard, archived | **Status on a date** = a trip covering that date wins; otherwise base status + manual "guests aboard". Drives which routines run (`yacht_status_on(yacht, date)`) |
| `areas` | yacht, name, group (guest/crew/common), is_cabin, details, notes | As now, plus an explicit cabin flag |
| `sops` | title, category, yacht (empty = all), area, **schedule** (freq, weekday/day-of-month, days, time), **applies_in** (list of statuses), per-cabin scope, duration, **steps** (list), materials, safety, requires_signoff, active | Replaces "when" with a status list |
| `tasks` | yacht, area, sop, **date**, due_time, title, **priority**, assignee, **status** (todo / doing / done / skipped / flagged), flag_reason, skip_reason, **steps** (copy with ticks), requires_signoff, signoff (pending/approved/rejected, by, at), started/completed at & by, reminder_at, created_by, source | Unique key per (sop, yacht, area, date) so the generator never creates duplicates. **The date never changes**; overdue is derived |
| `task_comments` | task, author, body, created_at | Back-and-forth thread |
| `trips` | yacht, **type** (owner / charter / rental / day), start, end, guests_count, notes | Drives "guests aboard" and turnovers. Overlapping trips are allowed (same-day changeover) and the app warns |
| `checklist_templates` | name, **kind** (owner_arrival, owner_departure, charter_turnover, rental_changeover, custom), yacht (empty = shared), items | Shared, with optional per-boat version |
| `checklist_runs` | yacht, trip, template, due_date, items (ticked by/at, note), signed_off_by/at | Created automatically before arrival and after departure |
| `findings` | yacht, area, type, severity, note, reported_by, **status** (open / assigned / work order / resolved), task, work_order | "Assign to crew" creates a task |
| `work_orders` | yacht, area, title, contact, scope, dates, invoice_ref, status, signed_off_by/at | As now |
| `contacts` | name, company, kind (supplier / contractor), phone, email, notes | Shared list |
| `photos` | storage path, attached to (task / finding / work order / area / SOP step), kind (before / after / reference), uploaded_by | One table for all photos |
| `leave` | profile, from, to, kind (leave / day off) | Warns when assigning work |
| `push_subscriptions` | profile, endpoint, keys | One per device |
| `audit_log` | table, row, action, who, when, changes | Filled automatically: "who did what, when" |
| `app_settings` | digest time, weekly report recipients, timezone | One row |

**Permissions (enforced by the database):**

| | Manager | Crew | Viewer |
|---|---|---|---|
| Yachts, areas, SOPs, templates, contacts, settings, users | edit | read | read (no contacts) |
| Tasks | everything | read all; create; update status, steps, comments and flags; assign | read |
| Sign-off (tasks, checklists, work orders) | yes | no | no |
| Trips | edit | read | read (no guest details) |
| Findings | everything | create, read, add photos | read |
| Guest profiles (later) | edit | read | **no access** |

---

## 3. Task list

Size: **S** ≈ under a day · **M** ≈ 1–3 days · **L** ≈ 3–5 days of build plus testing. After each item: run the app and the tests, fix what breaks, commit, and say how the owner can try it.

### Must-have: needed before the crew use it for real (MVP)

**Sequence changed on 2026-12-06.** Status-by-date and trips come before the generator because generation decides which routines apply using the status *on the target date*. Leave warnings folded into the task-experience item. Notifications split into email (lower risk) and push.

| # | Item | Size | Result you can see |
|---|---|---|---|
| 6a | **Status by date + trip calendar**: `yacht_status_on(yacht, date)` (trips win; base status + manual switch otherwise); trips CRUD per boat; overlap warning; realtime | M | Trips per boat; "guests aboard" is derived per date; the routines that run follow the real status |
| 6b | **Scheduling engine**: nightly generation 14 days ahead; **overdue derived (date never changes)**; skip with reason; editing an SOP changes only future untouched tasks; per-cabin rules; statuses (yard, crossing) | L | Overdue section on Today; tested rules (dates, every 2 weeks, monthly, per cabin, statuses) |
| 7 | **Task experience** (incl. leave): mobile-first **My tasks**; tick SOP steps; priority and due time; comments; **flag a problem**; assign with leave warning; manager **sign-off queue** | L | A stew can do her day in a few taps; flagged tasks come back to you |
| 8 | **Daily walkthrough + findings**: walkthrough routine per boat with a quick "log finding" button; finding → **assign to crew** or **work order**; photos in Supabase | M | Defects flow from the walkthrough to a fix |
| 9 | **Trips and turnovers**: checklist templates (owner arrival/departure, charter turnover, rental changeover); runs created automatically (arrival: 2 days before, due on start date; departure/changeover: due on end date); tick, note, **sign off**; record per trip | L | Add a trip → turnover checklists appear on the right dates |
| 10a | **Notifications — email (deferred)**: reminders, assigned/flagged, overdue morning summary, **daily digest** and **weekly report** email (Resend). **Blocked on a verified domain; owner chose to defer.** | M | Your inbox tells you what needs attention (once a domain exists) |
| 10b | **Notifications — push (do first)**: per-device setup; task assigned, flagged, reminder, overdue (iOS: installed to home screen) | L | Phones buzz |
| 11 | **Reports + viewer dashboard**: weekly fleet summary (per boat and person), turnover record per trip, open defects/work orders; on screen and print/PDF; **weekly email once 10a is available**; **dedicated read-only viewer landing** | M | A PDF you can send to an owner; the office gets a clean dashboard |
| 12 | **Production readiness**: prod project + secrets, domain decision, **tested restore**, error alerts, separate CI job for database + end-to-end tests, offline banner | M | Confidence that production is safe, backed up and monitored |
| 13 | **Go-live**: create the real fleet (YTL Princess, The Journey, Alexa, **Moonraker**) and areas, review SOP/turnover content, **Supabase Pro**, monthly export routine, short crew guide | M | Real use starts |

### Should-have: right after go-live
- **Guest/owner profiles** (allergies on trips and turnovers; hidden from viewers).
- **Reference photos per SOP step** ("this is what good looks like").
- Shared **contacts** list linked to work orders; one-tap share of a finding with a contractor.
- Checklist item marked "not OK" creates a finding automatically.
- History view per task, finding or trip (from `audit_log`).
- Chief stew role (manager rights limited to one boat).

### Later
Inventory (counts, minimum levels, shopping list, spend per boat) · laundry · asset register and warranties · AI assistant (shared key) · Alexa day-trip workflow · QR codes in cabins/lockers · Airbnb calendar import.

---

## 4. Testing and verification

| Layer | How | What it covers |
|---|---|---|
| Logic (unit) | Vitest on the real modules (`npm test`) | Schedule rules, per-date status, overdue, status changes, leave conflicts, checklist generation from trips, report numbers |
| Database rules | `npm run test:db` against the demo database, **in a separate GitHub Actions job** (nightly and before a production migration) | **Separation by role**: crew can't edit SOPs or sign off, viewer can't see guests, nobody unauthenticated can read anything |
| Server functions | Vitest with a mocked database, plus direct calls on demo | Task generator is idempotent (running twice creates no duplicates); notification targeting |
| End-to-end | Playwright on the built app with demo data, phone- and laptop-sized screens, **same separate CI job** | Log in as manager / crew / viewer; trip → status → tasks; assign → complete → sign off; finding → task |
| Release gate | GitHub Actions + Netlify: tests + build must pass; database job must pass before a production migration | No broken code reaches the live app again |
| Manual check | After every roadmap item, run the app on the demo project and describe how to try it | — |

`npm run build` stays free of secrets (Netlify and the default CI job can run it). The database job needs `SUPABASE_*` secrets; the free demo project can pause after inactivity, so a nightly run doubles as a keep-alive (or move demo to Pro if that becomes unreliable).

**Data safety:** every database change is a migration file in the repo, applied first to demo and then to prod. Daily backups (Pro) **with a tested restore**. A monthly full export (data + photos list) as a second copy. Completed tasks and signed-off checklists are never hard-deleted: soft-delete (`archived_at`) keeps history and owner proof; the app has no hard-delete path for them.

---

## 5. Decisions and open questions

### Recorded 2026-12-06 (owner approved the review defaults)

| # | Decision |
|---|---|
| 1 | Weekly report: the owner, Monday 07:00 (Europe/Amsterdam), in-app + email. |
| 2 | One timezone: Europe/Amsterdam for everyone. |
| 3 | Daily digest: 07:00. |
| 4 | Email format: the report in the email plus an "Open in app / Save as PDF" link; real attachments later. |
| 5 | Starter SOPs and turnover items: seed sensible defaults; the owner edits them in the app. |
| 6 | Keep the name "Pegasus" and the navy/brass look. |
| 7 | Overdue: the task **keeps its planned date**. Overdue = `date < today` and still open, shown in an Overdue section. "Carry to today" copies the task. |
| 8 | Status precedence: a trip covering the date wins; otherwise base status + manual "guests aboard". Overlapping trips are allowed (same-day changeover) and the app warns. |
| 9 | Retention: completed tasks and signed-off checklists are kept forever; **soft-delete only** (no hard deletes in the app). |
| 10 | Push stays in the MVP and now comes **before** email: 10b push first, 10a email when a verified domain exists. |
| 11 | **Email deferred** (owner decision, 2026-12-06): no domain yet. Invite/login links stay manual; push can go ahead; email reminders, daily digest and weekly email unlock once a verified domain exists. |
| 12 | Turnovers: arrival checklists created 2 days before the start date, due on the start date; departure/changeover checklists due on the end date. |
| 13 | Reminders: only when the manager sets one. |
| 14 | App URL: stay on `pegasus-interior.netlify.app`; a custom domain is optional later. |
| 15 | Manager assigns; crew can create tasks and **claim unassigned tasks** on any boat; the manager can reassign. |
| 16 | Offline: online-first, cached app shell + clear "offline / not saved" state; no offline writes. |
| 17 | Report recipients: owner + an external office email (address to be supplied before email work). |
| 18 | Sign-off: per SOP; default on for turnovers, deep cleans and guest readiness. |
| 19 | Real fleet data: reuse the existing real area lists for **YTL Princess, The Journey and Alexa**; the owner supplies **Moonraker** areas before go-live. Starter SOP/turnover content is seeded and edited in the app. |
| 20 | Deployment: push/deploy after step 9. |

### Still open
- **External office email address** for weekly reports (needed before email work).
- **Moonraker cabin/area list** (owner to supply before go-live).
- **Verified email domain** whenever the owner has one; until then email stays deferred.
- **Custom domain** for the app — optional, revisit after go-live.
- **Starter SOP/turnover content review** — defaults seeded; owner edits in the app (not blocking).

### Revision log
| Date | Change |
|---|---|
| 2026-12-04 | Initial roadmap; steps 1–5 built. |
| 2026-12-06 | Plan review: status-by-date + trips before the generator; leave folded into task UX; notifications split email/push; reports + viewer dashboard; production-readiness phase added. Fixed overdue semantics, retention vs hard deletes, status precedence, and CI coverage. Decisions 1–16 recorded. |
| 2026-12-06 | Decisions settled after review: email deferred (no domain); stay on the Netlify URL; crew may claim unassigned tasks; per-SOP sign-off with turnovers/deep cleans/readiness on; reports to owner + external office email; real areas for three boats reused, Moonraker to come; deploy after step 9. |

---

## Progress (updated 2026-12-06)
| # | Item | Status |
|---|---|---|
| 1 | Repair and clean-up | Done |
| 2 | Restructure (Vite, modules) | Done |
| 3 | Database + security rules + demo fleet | Done |
| 4 | Logins and users | Done |
| 5 | Screens on the shared database, live updates, role-aware UI | Done; follow-ups below |
| 6a | Status by date + trip calendar | Done (migration 0006 applied to demo; 151 unit/smoke tests + 54 database tests pass) |
| 6b | Scheduling engine | Done (migration 0007/0008 applied to demo; `pg_cron` job `pegasus-generate-tasks` nightly 02:00 UTC; 159 unit/smoke + 59 database tests pass) |
| 7 | Task experience (incl. leave) | Done (migration 0009 applied to demo; 169 unit/smoke + 65 database tests pass) |
| 8 | Daily walkthrough + findings | Done (migration 0010 applied to demo; 175 unit/smoke + 68 database tests pass) |
| 9 | Trips and turnovers | Done (migration 0011 applied to demo; 187 unit/smoke + 73 database tests pass) |
| 10b | Notifications — push | Done (migrations 0012/0013 applied to demo; `send-push` deployed; 192 unit/smoke + 79 database tests pass) |
| 10a | Notifications — email | Deferred (no verified sending domain) |
| 11–13 | | Not started |

**Step 10b follow-ups:**
- VAPID keys were generated into `.env.local` (public key in `src/constants.js`); function secrets and the push endpoint/token were set with `npm run supabase:configure`; `send-push` was deployed with `npm run supabase:deploy`.
- Every minute `pegasus-push` runs `push_scan` (reminders + a daily overdue summary from 06:00 UTC) and asks the Edge Function to deliver the queue.
- Notifications: task assigned, task flagged, reminders (set in the task editor), daily overdue summary. No email yet — that stays deferred.
- Per-device **Enable / Test / Turn off** in Settings. iPhone requires the app installed to the Home Screen; the UI says so.
- A notification is marked sent even when that person has no devices; dead subscriptions (404/410) are removed automatically.
- Migration 0013 removes client read access to `app_settings`, which now holds the internal push token.
- **Real-device verification is still required** (the build environment cannot reach Apple/Google push endpoints). First check on a phone: Settings → Notifications → Enable → Test, then have a manager assign a task to that account.

**Step 9 follow-ups:**
- Migration 0011 adds `generate_turnovers` (manager-only from the app, nightly `pegasus-generate-turnovers` at 02:05 UTC), a trigger that keeps checklist due dates in step when a trip's dates change, and a backfill.
- Templates are editable in **Crew & Settings → Turnover checklists**; a per-boat version is simply a template with that boat selected (the generator prefers it over the shared one).
- Work tab lists turnovers due within 7 days; the checklist sheet ticks items, records notes, and the manager signs off.
- Local development generates checklists on-device (`src/turnovers.js`).
- Changing a trip's type after checklists exist leaves the old runs; revisit if it happens in practice.
- "Not OK" item auto-creating a finding remains a should-have after go-live.
- Push for a newly created turnover (step 10b) and the turnover record in reports (step 11) build on this.

**Decisions follow-up (2026-12-06):** crew claiming of unassigned tasks is implemented (Available to claim in My tasks + Claim in the task sheet). Current suites: 177 unit/smoke and 69 database tests pass.

**Step 8 follow-ups:**
- Migration 0010 adds the shared **Daily walkthrough** SOP (one task per boat per day, 09:00) if it is missing; the local demo seed also includes it. The owner should review the step wording at go-live.
- A finding can be **assigned to crew** (creates a task with `source = finding` and links it) or turned into a **work order**. Completing the task does not auto-resolve the finding; the manager resolves it.
- **Finding photos** use the same private `photos` bucket as areas and work orders; one photo belongs to exactly one record.
- The **Needs attention** list in Work shows flagged tasks with the crew's reason and an Open button.
- A checklist item marked "not OK" creating a finding automatically remains a should-have after go-live (step 9).
- Crew are notified of an assigned finding task by email/push when step 10 lands. |

**Step 7 follow-ups:**
- My tasks defaults for crew on sign-in; managers keep Today. Viewers don't see the tab.
- Comments load on demand for the open task and update live; add pagination if a task thread gets long.
- Flagged tasks show on Today and in the Overview count; a dedicated manager "needs attention" queue is worth adding with the walkthrough (step 8).
- Leave is a warning, not a block; a manager can still assign someone who is off.
- The task sheet is the single place for steps, comments, assign, flag, skip and sign-off; the Week board still toggles status directly.
- Crew can **claim unassigned tasks** from My tasks ("Available to claim") or the task sheet; the manager can reassign.
- Reminder fields exist in the database but the reminder UI belongs to notifications (step 10a).

**Step 6b follow-ups:**
- The "once" frequency is still scheduled by hand from the SOP tab; the generator deliberately ignores it.
- Go-live (13) must enable `pg_cron` on prod and run `select public.generate_tasks(current_date, 14)` once after loading the real SOPs and trips.
- A change to an SOP updates future untouched tasks in place and asks the server to fill in new occurrences. If that call fails, the nightly job catches up.
- The database tests cover the generator rules; add a long-run/performance check if the fleet grows well beyond 4 boats.
- The generator's manager-only guard uses `auth.uid()`, because inside a `SECURITY DEFINER` function `current_user` is the function owner (fixed in migration 0008).
- The Overdue section is on Today only for now; step 11 can add counts to the Overview and viewer dashboard.

**Step 6a follow-ups:**
- Turnover checklist creation from trips is step 9; 6a only adds the calendar and per-date status.
- Overlap is a warning today; revisit if real trips keep clashing.

**Step 5 follow-ups (small, still open):**
- Unit tests for `src/lib/mappers.js` and `src/lib/ids.js`, and for the cloud save logic (only changed columns are sent; a refused save triggers a reload).
- Search, Week and Overview still assume the loaded task window (±6 weeks around today, extended when browsing). Reports (11) need server-side queries instead.
- Viewers don't see guest-sensitive data yet because none exists. Recheck when guest profiles are added.
- The AI assistant code still writes to the old in-memory shapes. Review it before re-enabling.
- Remove the legacy local "development mode" data paths once the demo project covers every test need.
