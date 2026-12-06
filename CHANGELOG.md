# Changelog

All notable changes to Pegasus. Newest first.

## 2026-12-06 — Frontend redesign
### Changed
- **New information architecture:** ten screens are grouped into five destinations — **Today**, **My work**, **Fleet** (Overview, Trips, Areas), **Work** (Work, Findings) and **More** (Week, SOPs, Crew & Settings). Desktop gets a persistent sidebar; phones get a bottom navigation bar and section tabs. Existing hash links keep working.
- **Modern marine visual system:** self-hosted Manrope + Inter replace the serif display face, with cool neutral surfaces, a deep marine primary, teal accent, tighter spacing and one component vocabulary. Task cards, lists, forms, SOP cards, dialogs and the sign-in screen were rebuilt on it.
- **Less clutter in the daily loop:** task-card secondary actions moved behind a **More** menu; the overdue section shows the planned date in the card metadata instead of repeating a red banner on every card; week-board row actions appear on hover/focus on desktop.
- **Dialogs:** proper `role="dialog"`, `aria-modal`, focus trap, Escape to close, background `inert`, and focus restored to the trigger.
- **Accessibility:** pinch-zoom re-enabled; 16px mobile form controls (no iOS zoom); 44px touch targets; visible focus rings; `aria-current` on active navigation; skip-to-content link; higher-contrast text and semantic colours.
- **Resilience:** app-shell skeleton loader, compact empty states in My tasks, a clear error state, and a live sync-status indicator in the sidebar.
- New app icon and manifest colours to match the refreshed identity.

### Notes
- No data-model, API or backend changes. Permissions and all existing workflows are unchanged.

## 2026-12-06 — Real fleet loaded
### Changed
- The live database now holds the real fleet — **YTL Princess**, **The Journey**, **Alexa** and **Moonraker** — with the actual area and cabin lists from the original app (13, 17 and 11 areas; Moonraker areas still to be supplied). The fictional Aurora / Sea Breeze / Wanderer / Blue Horizon demo fleet is gone.
- Starter SOP library re-mapped onto the real yachts (24 shared routines + Owner Suite Detail, Spa / Sauna Area Clean, Staircase & Brass Rail Polish); 14 days of routine tasks planned (218 tasks).
- Six demo logins deleted; `thijs.v.dooren@gmail.com` is the only account (manager). Weekly report recipient set to that address.
- New `npm run db:fleet -- --yes` loads the fleet, wipes app data and plans the next 14 days; `--dry-run` rehearses inside a rolled-back transaction and `--remove-demo-users` also deletes the demo logins.

## 2026-12-06 — Step 10b: push notifications
### Added
- **Web Push on each device**: Settings → Notifications → Enable sends the browser subscription to the team database; Test shows a local notification; Turn off removes it. iPhone requires the app on the Home Screen.
- **Notifications** queued by the database:
  - task assigned to you,
  - task flagged (to every manager, with the reason),
  - task reminder (set in the task editor's “Remind me” field),
  - one daily overdue summary per manager from 06:00 UTC.
- **`send-push` Edge Function** (deployed) delivers the queue through VAPID Web Push and removes dead subscriptions.
- **Migration 0012**: notifications table + row-level security, triggers for assignment/flagging, `push_scan`, and a `pg_cron` job `pegasus-push` every minute.
- **Migration 0013**: clients can no longer read `app_settings` (it holds the internal push token).
- **Reminder UI**: “Remind me” on manual tasks and in the task editor; changing it resets the sent marker.
- **`npm run push:keys`** generates the VAPID pair into `.env.local` (public key in `src/constants.js`); `supabase:configure` sets the function secrets and push endpoint; `supabase:deploy` deploys the function.
- Tests: 192 unit/smoke (VAPID decoding, reminder mapping) and 79 database (assignment/flag triggers, one reminder per task, one overdue summary per day, manager-only scan, push settings).

### Changed
- The task editor now saves reminder times; reminder notifications are sent once and are not repeated.
- Deployment script keeps the Supabase CLI's home/cache inside the project so it works without a writable user profile.

### Note
- Email notifications and report emails remain **deferred** until a verified sending domain exists.

## 2026-12-06 — Step 9: trips and turnovers
### Added
- **Turnover checklists from trips**: owner trips create an Owner arrival (due start) and Owner departure (due end); charters create a Charter turnover; rentals create a Rental changeover. Arrival/charter/rental checks appear 2 days before the start date; departure checks appear up to 14 days before the end date.
- **Nightly generation**: migration 0011 adds `public.generate_turnovers`, the `pegasus-generate-turnovers` job at 02:05 UTC, a backfill, and a trigger that keeps due dates in step when a trip's dates change.
- **Checklist sheet**: tick items (with who/when), add a per-item note, manager **sign off**; signed-off state is shown on the trip and in Work.
- **Work → Turnovers**: checklists due within the next 7 days, with progress and an Open button.
- **Turnover templates** in Crew & Settings: edit the shared templates or add a per-boat version (the generator prefers it), with items one per line.
- **Generate checklists** button on Trips for managers, plus on-device generation in local development.
- Tests: 187 unit/smoke (local generation, templates, ownership rules, checklist sign-off flow) and 73 database (generation rules, idempotency, per-boat template preference, crew tick vs manager sign-off).

### Changed
- Checklist templates and runs are now loaded and kept live; the guest-readiness checklist continues to work as before.
- Trip rows show their turnover checklists with progress; deleting a trip removes its checklists.

## 2026-12-06 — Decisions settled; crew can claim unassigned work
### Added
- **Crew can claim unassigned tasks** from My tasks ("Available to claim") or from the task sheet. The claim records who took it; the manager can reassign.
### Decisions
- Email notifications and report emails are **deferred** until a verified sending domain exists; **push** will be built first.
- Stay on `pegasus-interior.netlify.app` for now; custom domain optional later.
- Sign-off is per SOP, default on for turnovers, deep cleans and guest readiness.
- Weekly reports go to the owner + an external office email (address to come).
- Reuse the existing real area lists for YTL Princess, The Journey and Alexa; Moonraker areas to be supplied before go-live.
- Do not deploy yet: push/deploy after step 9.

## 2026-12-06 — Step 8: daily walkthrough and findings
### Added
- **Daily walkthrough** routine: one shared SOP, one task per boat per day at 09:00 with a "log any finding" step. Added by migration 0010 (only when missing) and in the local demo seed.
- **Quick log finding** buttons on Today and in the task sheet (pre-filled with the task's yacht), so a crew member can log a defect during the walkthrough.
- **Assign a finding to crew**: the manager picks a person, date and priority; this creates a linked task (`source = finding`) and marks the finding "Assigned to crew". The finding row can open that task.
- **Finding photos**: attach, view and remove photos on a finding from the Findings tab; stored in the private Supabase bucket like work-order photos.
- **Needs attention** section in Work: flagged tasks with the crew's reason and an Open button.
- Database tests for finding assignment, finding photos and the one-record-per-photo rule; unit tests for the finding→task mapping; a smoke test that logs a finding and assigns it to crew.

### Changed
- Findings now show their photos and links to the crew task or work order, and the status shows "Assigned to crew (name)" when a task exists.
- The Findings tab stays the place to resolve, reopen, delete, or escalate a finding to a work order.

## 2026-12-06 — Step 7: task experience
### Added
- **My tasks** tab: the mobile-first screen for crew, grouped into Overdue, Today, Next 7 days and Done today. Crew land there after signing in. Tapping a task opens its detail sheet.
- **Task detail sheet**: tick SOP steps, see progress and time taken, assign, add notes, and read or post **comments** (live for other devices). The sheet is available from Today and My tasks.
- **Flag a problem** with a reason, sending the task back to the manager; completed tasks that need approval show the **sign-off queue** actions (approve or reject with a note).
- **Priority and due time** on manual tasks and in the task editor; both show on task cards and in the sheet.
- **Leave and days off**: managers add/edit/remove leave in Crew & Settings. Assigning a task to someone who is off that day shows a warning. Leave updates arrive live.
- **Migration 0009** adds `leave` to realtime so changes reach other phones.
- Unit tests for leave, My tasks sections and step toggling; database tests for comments, leave and sign-off permissions; smoke tests for the task sheet (tick a step, post a comment).

### Changed
- **Rejecting sign-off now asks what needs redoing** and stores the reason on the task.
- Approving a task stamps who signed it off and when (the database does this too).
- Comments and the task sheet respect roles: crew can tick, comment and flag; viewers read only; only a manager signs off or skips.

## 2026-12-06 — Step 6b: scheduling engine
### Added
- **Server-side task planning.** `public.generate_tasks(from, days)` creates every routine task for the next 14 days, following the status on each date (trips included) and expanding per-cabin routines. It is idempotent: running it twice creates nothing new and never overwrites a task somebody has touched.
- **Nightly job.** Migration 0007 enables `pg_cron` and schedules `pegasus-generate-tasks` at 02:00 UTC; the migration also plans the first two weeks. 190 routine tasks were planned for the demo fleet.
- **Manager "Generate 14 days"** button in Crew & Settings → Data, for when a change should show without waiting for the night.
- **Overdue section** on Today: tasks from earlier days that are still open appear together, with the planned date on the card.
- **Skip with a reason**: open tasks (and overdue ones) can be skipped with a note, kept in history.
- **Carry to today**: copies an overdue task to today, closes the original as skipped, and keeps the original date in the record.
- Database tests for the generator (cabin expansion, no duplicates, touched tasks preserved, status/trip rules, weekly/monthly/biweekly dates, manager-only) and unit tests for overdue, carry and SOP resync.

### Changed
- **Phones no longer create routine tasks in the shared database.** The server plans them; the phone only does this in local development mode. This removes duplicate work and makes "missed work" visible.
- **Editing an SOP now updates future tasks in place** (only ones nobody has touched), drops tasks that are no longer planned, and asks the server to create new occurrences. History, assigned work and notes are left alone.
- **Migration 0008** fixes a permission hole found by the new tests: inside a `SECURITY DEFINER` function `current_user` is the owner, so the generator's manager check had to use `auth.uid()` instead.
- `npm run db:seed` now plans 14 days of routine tasks at the end, so a freshly seeded demo is complete straight away.

## 2026-12-06 — Plan review and Step 6a: status by date and trips
### Plan
- **Roadmap revised after review.** Status-by-date and trips now come before the task generator (generation depends on the status on the target date). Leave warnings folded into the task-experience step. Notifications split into email first, then push. Added a production-readiness step and a reports + viewer-dashboard step.
- **Fixed contradictions in the plan:** overdue tasks keep their planned date (the unique key and history stay intact); completed tasks and signed-off checklists are never hard-deleted (soft-delete); a trip wins over the base status; CI does not run the database or end-to-end tests today, so a separate job is planned.
- **Decisions recorded** (owner approved the review defaults): report recipients/time, timezone, digest time, email format, starter content, name/look, overdue behaviour, retention, notifications order, turnover timing, reminders, URL, offline. Open items listed in `docs/ROADMAP.md` §5.

### Added
- **Trips tab** (per boat): owner trips, charters, rental stays and day trips with dates, guests and notes. Manager can add, edit and delete; crew and viewers read. A 3-week strip shows which days are booked, and overlapping trips are flagged (same-day changeovers stay allowed).
- **Operational status on a date** (`yacht_status_on` in the database and `src/lib/trips.js` in the app): a trip covering the date means "guests aboard"; otherwise the boat's base status and manual switch apply. This is what decides which routines run.
- **Migration 0006** adds `public.yacht_status_on(yacht, date)`.
- Unit tests for trip mapping, status precedence, overlap and "SOP applies on a date" (13 tests), a smoke test that adds a trip and checks the boat switches to guests aboard, and a database test for `yacht_status_on` (all 54 database tests pass).

### Changed
- **Yacht status is now derived, not stored as one value.** The database keeps `base_status` + `guests_aboard`; the screen status for today is computed from those plus trips, so a change on a trip can't be written back into the stored fields by accident.
- **Task generation uses the status of the target day**, not the boat's status today. A charter next week now correctly creates guest routines for that week.
- **Settings:** the old "Next guests" date box is replaced by the Trips tab; the yacht status dropdown now means the base status, with a note when a trip is driving "guests aboard".

## 2026-12-04 — Step 5: shared data and live updates
### Changed
- **Everyone now works on the same data.** All screens read and save directly in the shared Supabase database instead of a private copy per login. Only the fields that actually changed are sent, so two people editing different things never overwrite each other.
- **Live updates:** a change on one phone appears on the others within about a second (tested: 0.8 s).
- **Screens follow your role:**
  - **Crew:** add, start, finish and assign tasks, add notes, log findings. Setup, sign-off, delete and resolve buttons are hidden.
  - **Viewer:** read-only.
  - The database enforces the same rules.
- **Photos** go to private cloud storage and are visible to the whole team. Previously they stayed on one device.
- **Watch tab → Findings tab.** The morning/afternoon rounds are gone, as agreed; the "Daily walkthrough" routine replaces them. Findings now pick an area from a list and can be turned into a work order, which stays linked.
- **Yacht status** now also has Yard / refit and Crossing / delivery. The next trip comes from the trip calendar.
- **Sign-offs** for work orders and readiness are stamped with the signed-in manager's name, instead of a name someone types in.
- **Add task** asks which yacht and date, and optionally who and what priority. It no longer silently uses the first yacht.
- **Editing an SOP** only re-plans future tasks that nobody has touched. Before, it deleted all unfinished tasks.
- **Removing a routine task** marks it "skipped" (kept in history) instead of deleting it.
- **Error handling:** if a save is refused or the connection drops, you get a message and the screen reloads from the database, so it never shows something that wasn't saved.
- The old one-JSON-per-user `app_state` table has been removed.

### Added
- Migration `0005`:
  - "guests aboard" switch
  - work-order contact field
  - live updates
  - a safe "create routine tasks" function that never makes duplicates, even when several phones run it at the same time
  - shared guest-readiness template
- `tests/e2e/live.e2e.cjs`: manager, crew and viewer signed in at once. It checks what each one sees, a task appearing live on the crew phone, completion appearing live for the manager, and a crew finding reaching the manager.
## 2026-12-04 — Step 4: logins and users
### Added
- **Sign-in is now required.** Nothing in the app is visible until you sign in. Public "Create account" and "Continue offline" are gone.
- **Invite people** (Crew & Settings → Users & access, manager only): enter a name, email and role (Manager / Crew / Viewer). You get a one-time link, valid for 24 hours, with **Copy / WhatsApp / Email** buttons. The person opens it, enters their name and chooses a password.
- **Users & access list:** everyone with their role and status (Active · last sign-in / Invited / Deactivated).
  - Change roles.
  - Deactivate or reactivate people. Deactivated people see "Account not active" and no data.
  - Create a **Login link** for anyone who forgot their password.
- **Your account:** edit your name, change your password, sign out. Your name now appears at the top right.
- **Clear messages** for a wrong password, a too-short password and expired or already-used links.
- The database never allows the **last active manager** to be demoted, deactivated or deleted.
- **Server function `admin-users`** on Supabase: checks the caller is a manager before creating invites or links. The secret key stays on the server.
- **Sign-in settings:** sign-up off, minimum password 8 characters, links valid 24 hours, the live address and local development addresses allowed.
- **Tests:**
  - 20 unit tests: links, messages, password rules, user status.
  - 5 sign-in screen tests.
  - 9 database and server-function tests.
  - A real-browser end-to-end test of the whole invite flow (`npm run test:e2e`).

### Changed
- **Cloud sync** now uses the official Supabase library, which refreshes sign-ins automatically.
- **Signing out** removes the app data from that device, so the next person on a shared phone doesn't see it.
- **The AI assistant is hidden** for now, as agreed in the requirements. Its code is kept.

### Known limitation (fixed in step 5)
- Each account still keeps its own copy of the task data, so crew don't yet see the manager's tasks. Roles are enforced in the database but not yet in the screens.
## 2026-12-04 — Step 3: database foundation
The app doesn't use the new database yet; that happens in step 5.

### Added
- **Database structure** (`supabase/migrations/`): 17 tables covering yachts, areas, SOPs, tasks, task comments, trips, checklist templates and runs, findings, work orders, contacts, photos, leave, push subscriptions, settings and an audit log.
- **Security rules in the database** for three roles: manager (everything), crew (do the work), viewer (read-only dashboard). New logins start inactive. Crew can't sign off, can't change roles and can't edit setup.
- **Built-in integrity rules:**
  - an area must be on the same yacht as the record using it
  - the generator can't create duplicate SOP tasks
  - trips can't end before they start
  - completing a sign-off task queues it for the manager automatically
- **Audit log:** every change records who made it, when, and what changed.
- **Private photo storage** bucket, 10 MB per file, images only.
- **`npm run db:migrate` / `db:status` / `db:seed`** (`scripts/db.mjs`). Migrations run in transactions and are tracked.
- **Demo fleet** (`scripts/seed-demo.mjs`): 4 fictional yachts (Aurora, Sea Breeze, Wanderer, Blue Horizon) with 39 areas, the 26 starter SOPs plus a daily walkthrough, 4 trips, 3 turnover checklists, tasks (including overdue, flagged and awaiting sign-off), comments, findings, work orders and leave. There are 6 demo logins covering every role.
- **42 database tests** (`npm run test:db`) that act as each role and prove what each can and can't do. I checked that the tests catch a deliberately broken rule.
- `docs/DATABASE.md`.
## 2026-12-04 — Step 2: restructure (no change in behaviour)
### Changed
- The 2,700-line `pwa/index.html` is split into an `index.html` page shell, a stylesheet and **23 small JavaScript modules** in `src/`, grouped by purpose (one file per tab, plus data, sync, tasks and helpers).
- **Vite** builds the app into `dist/`. Netlify now runs `npm run build`, which runs all the tests first, so a failing test blocks the deploy.
- The service worker version is stamped automatically on every build. No more manual cache bumps.
- Static files (service worker, manifest, icons) moved to `public/`. The old `interior-ops.html` redirect is removed: the app is now served at the site root.

### Tests
- The tests now run against the **real app modules** instead of a hand-copied `src/logic.js`, which has been deleted.
- Two tests that only passed against the copy were removed. They expected the assistant's search to find yachts and crew, which the real app's assistant search never did.
- The smoke test runs the real modules in a simulated browser, opens every tab and adds a task.

### Added
- `README.md` with setup, run and deploy instructions. `TESTING.md` rewritten.
## 2026-12-04 — Step 1: repair and clean-up
### Fixed
- **Live app was a blank page.** Merge-conflict text had been committed into the app's JavaScript. The merge is resolved and the app loads again.
- A misplaced `}` in the stylesheet made some phone-only layout rules apply on laptops and **disabled the print layout**. Both are fixed.
- Six colour names were removed in the redesign but still used, so some borders and colours disappeared (Settings, Watch). They work again.
- Photo delete buttons were invisible on phones but still responded to taps. They are now visible on touch screens and **ask for confirmation** before removing a photo.
- The tab bar slid under the header when scrolling on a laptop. Now only the tab bar sticks to the top.
- Text in input fields was 15px, which made iPhones zoom in on every tap. It is back to 16px.
- Hover "lift" effects no longer get stuck on touch screens, and buttons give feedback when tapped.
- The Overview says "All 4 yachts" (or however many there are) instead of always "All 3".
- The Settings note no longer claims the app can't sync.

### Changed
- Removed an accidental copy of the whole repository that had been committed inside itself, plus a stray empty file called `cd`.
- Local Python/conda folders are now ignored by git.
- Service worker cache bumped to `pegasus-v20`, so installed apps pick up the fix.

### Added
- `tests/app_smoke.test.js`: loads the real app in a simulated browser, checks for script and CSS errors, opens every tab, and fails if any file contains merge-conflict text. CI runs it on every push, so this kind of outage is caught before it reaches production.
- Planning documents in `docs/`: `CURRENT_STATE.md`, `REQUIREMENTS.md`, `RESEARCH.md`, `ROADMAP.md`.