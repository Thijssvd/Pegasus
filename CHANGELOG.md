# Changelog

All notable changes to Pegasus. Newest first.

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