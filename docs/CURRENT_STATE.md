# Pegasus Interior Ops — Current State (Phase 0)

_Written 2026-12-04. Read-only assessment; no code was changed._

## 1. What the app is trying to do

Pegasus is an **interior operations tool for a small fleet of yachts** run by one person ("You", role Manager) with a handful of interior crew. Built-in data shows three real vessels — **YTL Princess, The Journey and Alexa** (previously "Alexa of London") — with their actual cabins and spaces.

Its main idea:

1. A **library of SOPs** (standard cleaning and care routines) with a frequency (daily, weekly, every 2 weeks, monthly, selected weekdays, one-off), plus a "season context" saying when each SOP applies (in season with or without guests, or off season).
2. SOPs automatically produce **daily tasks per yacht**, and optionally one task **per cabin**. Crew are assigned to tasks and move them through To do → Doing → Done.
3. An **interior watch** (morning and afternoon rounds across all yachts) where someone records **findings** such as leaks or damage.
4. Findings become **work orders** for contractors, which go through to a sign-off.
5. A **guest readiness checklist** and a **daily handover digest** for the manager.
6. An optional **AI assistant** (simple built-in rules, or Google Gemini) that turns plain-English requests into tasks, routines, findings and work orders.

## 2. Stack and structure

| Item | What it is |
|---|---|
| App | **One file**: `pwa/index.html` (~2,700 lines). HTML, CSS and JavaScript all inline. No framework and no build step. |
| Offline/PWA | `pwa/sw.js` service worker (cache version `pegasus-v19`), `manifest.webmanifest`, icons. It can be installed to the home screen. |
| Hosting | Netlify serves the `pwa/` folder as static files (`netlify.toml`). |
| Main storage | Browser `localStorage`, key `pegasus_interior_ops_v1`. The **entire database is one JSON blob** (~47 KB with demo data). |
| Photos | Browser **IndexedDB** (`pegasus_images`). **Stored on that device only.** |
| Cloud sync | Supabase (`dcqcmbxdygmzptacfdlu.supabase.co`). Email/password login. A single table `app_state(user_id, data, updated_at)` holds **one row per user containing the whole JSON blob**. The app pushes 0.9 s after each change and checks for remote changes every 8 s. |
| AI | Google Gemini called straight from the browser. The API key is kept in `localStorage` on the device. "OpenAI" appears as an option but is not connected. |
| Tests | Vitest, 9 files, **106 passing tests**. They test `src/logic.js`, which is a **hand-copied mirror** of functions from `index.html`. The UI is never loaded by the tests. |
| CI | GitHub Actions runs `npm test` on push. |
| Other files | `interior-ops.html` only redirects to `pwa/index.html`. `TESTING.md` explains the test approach. |

**How to run it locally:** serve the `pwa/` folder over HTTP, for example `npx serve pwa` or `python -m http.server -d pwa`, then open it in a browser. No install step is needed for the app. `npm install` is only required for the tests.

## 3. Data model (as stored today)

```
state = {
  yachts:      [{id, name, color, status: in-guests|in-empty|off, nextArrival}]
  crew:        [{id, name, role}]                 // just names; no logins or permissions
  areas:       [{id, yachtId, name, group: Guest|Crew|Common, spec, note, photos:[{id}]}]
  sops:        [{id, yachtId|"all", areaId?, title, category, freq, anchor, days[], time,
                 dur, scope: yacht|guestCabin|crewCabin|cabin, when, steps[], materials,
                 safety, requiresApproval}]
  tasks:       [{id, sopId?, yachtId, areaId?, date, title, category, dur, assignee, status,
                 note, startedAt, completedAt, actualMins, requiresApproval, approvalStatus,
                 dueAt, source}]
  findings:    [{id, date, round, yachtId, areaId?, area(text), type, severity, note, by,
                 resolved, resolvedAt}]
  workOrders:  [{id, yachtId, areaId, title, contractor, contact, scope, startDate, dueDate,
                 dueTime, invoiceRef, status, photos[{id,kind}], signedOffBy, signedOffAt}]
  watchRoster: {date: {AM: crewId, PM: crewId}}
  walks:       {"date|AM|yachtId": {crewId, at}}
  watchDuties, watchDutyDone, readiness{yachtId: run}, readinessTemplate[],
  deletedTaskIds{}, assistant{messages[], settings}, meta{lastExport}
}
```

## 4. Screens

| Tab | What works |
|---|---|
| **Today** | Tasks per yacht for a chosen date. Status cycles To do → Doing → Done, and actual minutes are recorded. Tasks can be assigned, noted, edited and removed. There are filters for yacht, crew member and frequency. |
| **Watch** | Morning and afternoon watch roster per day, "mark walked" for each yacht, extra watch duties, findings log (log, resolve, reopen, delete, or convert to a work order). |
| **Week** | Seven-day board showing up to 6 tasks per day, with previous/next week and "clear week tasks". |
| **Work** | Tasks awaiting approval (approve/reject) and contractor work orders (Scheduled → In progress → Done → Signed off), with before and after photos. |
| **Areas** | Rooms per yacht in Guest/Crew/Common groups. Each area has setup photos, notes and its own SOPs. |
| **SOPs** | The SOP library: create, edit and delete; one-off SOPs can be added to today. |
| **Overview** | Fleet statistics, guest readiness checklist with sign-off, handover digest (copy/print), progress per yacht, crew workload. |
| **Crew & Settings** | Crew list, yacht status and next guest arrival, cloud sign-in, AI settings, install-app prompt, JSON export/import, reset to demo data. |
| Global | Search (Ctrl+K), yacht chips, crew filter, AI chat panel (text, voice, attachments). |

## 5. What I verified by running it

I loaded each version in a headless browser (jsdom) and clicked through every tab:

| Version | Result |
|---|---|
| Local `HEAD` (`5f6b3d2`) | **Works.** All 8 tabs render, with 3 yachts, 26 SOPs, 41 areas and 78 tasks generated for the week. There is one CSS parse warning (see 6.2). |
| **`origin/main`** (what Netlify deploys) | **Broken.** `SyntaxError: Unexpected token '<<'` — leftover merge conflict markers were committed. **The live app is a blank page.** |

## 6. Half-done or broken

### 6.1 Repository and deploy (urgent)
- **Production is down.** Commit `7dc7c33` pushed merge conflict markers into the JavaScript.
- A merge is **unfinished on this machine** (`pwa/index.html` is in a conflicted state). The branch has diverged from `origin/main`.
- `Pegasus/` is a **copy of the repo nested inside itself**, committed as a broken submodule. There is also an empty file called `cd`.
- `b5bf2e54cb654f7b/` (a full Python install) and `environment.yml` are in the project folder and are not ignored by git.

### 6.2 The latest design overhaul introduced regressions
- A misplaced `}` ends the mobile CSS block early. Some mobile-only rules now apply on desktop, and the **print styles are dropped**.
- Six old colour variables were removed but are still used about 22 times, so some borders and colours disappear (Settings, Watch).
- Photo delete buttons are invisible on phones but still respond to taps, and **delete straight away without asking**.
- The tab bar slides underneath the sticky header when scrolling on desktop.
- Input text shrank to 15px, which makes iPhones zoom in whenever a field is tapped.

### 6.3 Features that are half-built or contradictory
- **Sync is per person, not per team.** Each login has its *own* copy of all the data. A stewardess who signs in with her own account sees an empty or separate fleet. The only way to share data today is for everyone to use **one shared login**.
- **No roles or permissions.** "Crew" are just names. Anyone can approve tasks, sign off work, delete SOPs or reset all data. Sign-off names are typed in freely.
- **Settings contradicts itself**: it says "Data is stored on this device only… does not sync", yet cloud sync exists.
- **Photos never leave the device.** They are not synced and not included in JSON exports. A new phone, a cleared browser or another crew member's device will show empty photos.
- The "storage register" (what is kept in each locker) is mentioned in the assistant's instructions but has not been built. OpenAI is a placeholder.
- The Overview always says "All 3 yachts", whatever the number of yachts.

## 7. Technical debt and risks

### Data loss (highest risk)
1. **Last write wins on the whole database.** When two devices edit around the same time, one device's entire state replaces the other's. A stewardess ticking tasks on her phone while the manager edits SOPs on a laptop will silently undo one of them.
2. **Signing in overwrites local data.** On startup or sign-in, the cloud copy replaces whatever is on the device. Changes made before signing in are lost.
3. **Editing an SOP deletes every unfinished task for it**, including past days, together with their assignments and notes.
4. **Import and Reset replace everything** and take no automatic backup first. Backups are manual JSON downloads with no photos.
5. `localStorage` holds roughly 5 MB. Task history and chat history grow forever (chat is capped at 100 messages). When it fills up, saving **fails silently** because the error is ignored.

### Correctness
- Tasks are **only created for days someone actually opens** (`ensureDay`). If nobody opens a day, its tasks never exist, so you can't see missed work, and reports undercount.
- Unfinished tasks never carry over or show as overdue.
- `render()` saves on every screen refresh, so simply browsing creates data and pushes it to the cloud.
- Every-2-weeks timing depends on a hard-coded start date (5 Jan 2026) and a hash of the SOP id, so you can't choose which week it falls on.
- A manual task added while viewing "All yachts" is silently assigned to the first yacht.
- Deleting a crew member leaves their name in the watch roster as "Unassigned".

### Security and privacy
- The Supabase key in the code is the *publishable* key. **Checked 2026-12-04:** row-level security is enabled on `app_state`, and the policies only let a user read or update their own row, so this is safe. The schema itself is still not in the repo (that is fixed in roadmap step 3).
- Login tokens and the Gemini key are kept in `localStorage`, which is readable by any script on the page. User text is escaped carefully everywhere (`esc()`), which reduces that risk.
- The Gemini key is sent as a URL parameter. Every assistant request sends fleet, crew and task details to Google.

### Structure and maintainability
- One 2,700-line file holds all the UI, logic, sync and AI code. It is hard to change safely, and merge conflicts keep happening (one has already broken production).
- `src/logic.js` is a **copy** of the app's logic, not the code the app actually runs. It has already drifted: it contains planning functions (`planSchedule`, `WORK_SCHEDULE`…) that the app doesn't have. Passing tests therefore don't prove the app works.
- The real fleet (yacht names, cabin layouts) is hard-coded in the seed data and in the assistant's yacht matching.
- The service worker version must be bumped by hand on every release.

## 8. Not present at all (compared with the stated goal)

Guest and owner preferences and allergies · charter/trip timelines · inventory and provisioning (consumables, linen, amenities, wine, par levels, shopping lists, orders, costs) · laundry tracking · supplier and warranty contacts · crew rotas, leave and rotation handovers · real reports and exports (PDF/Excel) · notifications · user roles and permissions · audit trail (who changed what) · multiple languages.

## 9. Early architectural view (to discuss in Phase 3)

The UI ideas and the SOP → task model are sound and worth keeping. The **storage model** is the weak point: one JSON blob per user can't support several crew logins, roles, sign-off you can trust, or safe simultaneous edits. Meeting the stated goal (multiple users, fleet plus vessel views, reliable data) will very probably mean:

- keeping Supabase, but storing data in **proper tables** (yachts, areas, SOPs, tasks, and so on) with **team membership and roles** enforced by the database;
- moving photos to **Supabase Storage** so they are shared and backed up;
- splitting the single file into small modules with a lightweight build tool (Vite), so the tests run against the real code.

This is an evolution, not a rewrite: the screens, wording, SOP library and scheduling rules carry over. Details and costs will go in `docs/ROADMAP.md`.