# Pegasus — Roadmap (Phase 3)

_Status: **awaiting owner approval**. Nothing gets built until this is approved._
_Based on `docs/REQUIREMENTS.md` (confirmed 2026-12-04) and `docs/CURRENT_STATE.md`._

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
| Code layout | One 2,700-line `index.html` | Same screens, **split into small files** (`src/views/today.js`, `src/lib/schedule.js`, …) and bundled by **Vite** | Safer changes, no more merge disasters, and the tests check the real code instead of a copy |
| UI technique | Plain JavaScript building HTML strings | **Kept** (no React/Vue rewrite) | It works and is fast. A framework would mean rewriting every screen for no gain to you |
| Data | One JSON blob per user in the browser and Supabase | **Proper database tables** in Supabase (yachts, tasks, SOPs, …), each row saved separately | Several people can work at once without overwriting each other. Roles are enforced. Real history |
| Who sees what | Nothing enforced | **Row-level security in the database** (manager / crew / viewer) | The rules hold even if someone tampers with the app |
| Photos | On one device only | **Supabase Storage** (private, compressed to ~200 KB) | Shared with everyone, backed up |
| Task creation | Created only when someone opens a day | **Server job creates tasks 14 days ahead every night**; missed tasks become **overdue** | Nothing is skipped silently, reports are complete, and crew see upcoming work |
| Live updates | Re-downloads everything every 8 s | **Supabase realtime**: changes appear within a second | Faster and lighter on phone data |
| Notifications | None | **Web Push** (free, no app store) + **email** via Resend (free up to 3,000 per month) | Requirement |
| Offline | Full offline (local blob) | **Online-first** with a cached app shell and a clear "you're offline" banner | You said users are online. Real offline sync is complex and was a source of data loss |
| AI assistant | Visible | **Hidden** (code kept for later) | Requirement |
| Deploy | Netlify serves files as they are | Netlify **runs the tests and the build first**; a failed check means no deploy | Today's outage could not happen again |

**Environments:** two Supabase projects (both free while building).
- **pegasus-demo**: fictional fleet, used for testing and for trying things out.
- **pegasus-prod**: your real fleet. Upgrade it to Pro (~$25/month) when crew start using it.

**Running costs at go-live:** Supabase Pro ~$25/month; Netlify, Resend and Web Push $0 at this size.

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
| `yachts` | name, colour, **base_status** (off_season, in_season, yard, crossing), archived | "Guests aboard" comes from trips |
| `areas` | yacht, name, group (guest/crew/common), is_cabin, details, notes | As now, plus an explicit cabin flag |
| `sops` | title, category, yacht (empty = all), area, **schedule** (freq, weekday/day-of-month, days, time), **applies_in** (list of statuses), per-cabin scope, duration, **steps** (list), materials, safety, requires_signoff, active | Replaces "when" with a status list |
| `tasks` | yacht, area, sop, **date**, due_time, title, **priority**, assignee, **status** (todo / doing / done / skipped / flagged), flag_reason, skip_reason, **steps** (copy with ticks), requires_signoff, signoff (pending/approved/rejected, by, at), started/completed at & by, reminder_at, created_by, source | Unique key per (sop, yacht, area, date) so the generator never creates duplicates |
| `task_comments` | task, author, body, created_at | Back-and-forth thread |
| `trips` | yacht, **type** (owner / charter / rental / day), start, end, guests_count, notes | Drives "guests aboard" and turnovers |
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

Size: **S** ≈ under a day · **M** ≈ 1–3 days · **L** ≈ 3–5 days of build plus testing. After each item I run the app and the tests, fix what breaks, commit, and tell you how to try it.

### Must-have: needed before the crew use it for real (MVP)

| # | Item | Size | Result you can see |
|---|---|---|---|
| 1 | **Repair and clean up**: finish the broken merge, remove the conflict text, the nested repo copy and stray files; fix the CSS regressions; add a conflict-marker check to the tests | S | Live app works again; Print works; phones no longer zoom in |
| 2 | **Restructure**: Vite build, split `index.html` into modules with no behaviour change; tests import the real code; README + CHANGELOG; Netlify builds and tests before deploying | M | Same app, safer to change; failing tests block deploys |
| 3 | **Database**: Supabase migrations (tables above + security rules) kept in the repo; demo project; **seed script with 4 fictional yachts**, crew, SOPs and trips; tests that check crew/viewer cannot do manager things | L | Demo fleet in the database; permission tests pass |
| 4 | **Logins and users**: sign-in, password reset, **manager invites crew by email** and picks a role; user list; deactivate a user | M | You invite a test stew; she sees the crew view |
| 5 | **Move screens to the database**: yachts, areas, SOPs, tasks read and write tables; live updates; local blob storage removed | L | Two phones show the same thing within seconds; no overwriting |
| 6 | **Scheduling engine**: nightly generation 14 days ahead; overdue roll-over; "skip with reason"; editing an SOP changes only future tasks; new statuses (yard, crossing); trips set "guests aboard" | L | Overdue section on Today; tested rules (dates, every 2 weeks, monthly, per cabin, statuses) |
| 7 | **Task experience**: mobile-first **My tasks** for crew; tick SOP steps; priority and due time; comments; **flag a problem**; assign (with leave warning); manager **sign-off queue** | L | A stew can do her day in a few taps; flagged tasks come back to you |
| 8 | **Daily walkthrough + findings**: Watch tab replaced by a daily walkthrough SOP per boat with a quick "log finding" button; finding → **assign to crew** or **work order**; photos stored in Supabase | M | Defects flow from the walkthrough to a fix |
| 9 | **Trips and turnovers**: trip calendar per boat; checklist templates (owner arrival/departure, charter turnover, rental changeover); runs created automatically; tick, note, **sign off** | L | Add a trip → turnover checklists appear on the right dates |
| 10 | **Leave and days off**: per person; warnings when assigning | S | Assigning to someone on leave shows a warning |
| 11 | **Notifications**: push setup per device; task assigned, task flagged, reminders, overdue (morning), **daily digest email** | L | Phones buzz; you get a morning email |
| 12 | **Reports**: weekly fleet summary, turnover record per trip, open defects and work orders; on screen, **print/save as PDF**, **weekly email** to chosen recipients | M | A PDF you can send to an owner |
| 13 | **Go-live**: create the production project, load the real yachts (YTL Princess, The Journey, Alexa, Moonraker) and their areas, upgrade to Pro, monthly export backup, error alerts, short crew guide | M | Real use starts |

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
| Logic (unit) | Vitest on the real modules | Schedule rules, overdue, status changes, leave conflicts, checklist generation from trips, report numbers |
| Database rules | SQL tests run against the local/demo database in CI | **Separation by role**: crew can't edit SOPs or sign off, viewer can't see guests, nobody unauthenticated can read anything |
| Server functions | Vitest with a mocked database | Task generator is idempotent (running twice creates no duplicates); notification targeting |
| End-to-end | Playwright on the built app with the demo data, phone- and laptop-sized screens | Log in as manager / crew / viewer; assign → complete → sign off; trip → turnover; finding → task |
| Release gate | GitHub Actions + Netlify: tests + build must pass | No broken code reaches the live app again |
| Manual check | After every roadmap item I run the app on the demo project and describe how you can try it | — |

**Data safety:** every database change is a migration file in the repo, applied first to demo and then to prod. Daily backups (Pro). A monthly full export (data + photos list) as a second copy. Nothing ever deletes completed tasks or signed-off checklists; they are archived instead.

---

## 5. Open questions (answer whenever; sensible defaults in brackets)
1. Weekly report recipients and day (default: you, Monday 07:00).
2. Do all boats run on one timezone? (default: Europe/Amsterdam for everyone).
3. Daily digest time (default: 07:00).
4. Automatic emails: a PDF attachment, or the report in the email with a link? (default: report in the email, with a "Save as PDF" link; real attachments can be added later).
5. Do the starter SOPs and turnover checklist items match your standards? (default: I seed sensible ones and you edit them in the app).
6. App name and look: keep "Pegasus" and the navy/brass style? (default: yes).
---

## Progress (updated 2026-12-04)
| # | Item | Status |
|---|---|---|
| 1 | Repair and clean-up | Done |
| 2 | Restructure (Vite, modules) | Done |
| 3 | Database + security rules + demo fleet | Done |
| 4 | Logins and users | Done |
| 5 | Screens on the shared database, live updates, role-aware UI | Done; follow-ups below |
| 6–13 | | Not started |

**Step 5 follow-ups (small):**
- Unit tests for `src/lib/mappers.js` and `src/lib/ids.js`, and for the cloud save logic (only changed columns are sent; a refused save triggers a reload).
- Search, Week and Overview still assume the loaded task window (±6 weeks around today, extended when browsing). Reports (step 12) need server-side queries instead.
- Viewers don't see guest-sensitive data yet because none exists. Recheck when guest profiles are added.
- The AI assistant code still writes to the old in-memory shapes. Review it before re-enabling.
- Remove the legacy local "development mode" data paths once the demo project covers every test need.