# Pegasus — Interior Ops

Pegasus is a web app (installable on phones as a PWA) for running the interior department of a small yacht fleet. It covers SOPs, daily and weekly tasks, crew assignment, findings and work orders, trip calendars, turnover checklists, guest readiness, handovers and push notifications.

Planning documents are in [`docs/`](docs/):
- [Current state](docs/CURRENT_STATE.md)
- [Requirements](docs/REQUIREMENTS.md)
- [Research](docs/RESEARCH.md)
- [Roadmap](docs/ROADMAP.md)

Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Requirements
- [Node.js](https://nodejs.org) 22 or newer (includes `npm`)

## Run it locally

```
npm install      # first time only
npm run dev      # starts the app at http://localhost:5173 and reloads on save
```

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Runs all automated tests |
| `npm run build` | Runs the tests, then builds the production files into `dist/` |
| `npm run preview` | Serves the built `dist/` locally, the same way Netlify does |
| `npm run test:db` | Database permission tests against the demo project (needs `.env.local`) |
| `npm run test:e2e` | Real-browser test of sign-in and invites (needs `npm run dev` running) |
| `npm run supabase:deploy` | Deploy server functions (`supabase/functions/`), including `send-push` |
| `npm run push:keys` | Generate the Web Push (VAPID) key pair into `.env.local` (once) |
| `npm run db:migrate` / `db:seed` / `db:status` | Database changes and demo data; see [docs/DATABASE.md](docs/DATABASE.md) |
| `npm run db:fleet -- --yes` | Loads the real fleet (YTL Princess, The Journey, Alexa, Moonraker) and wipes app data; add `--dry-run` to rehearse |

## Project layout

```
index.html            page shell (header, tabs, dialogs)
src/main.js           start-up: loads data, renders, starts sync
src/nav.js            five-section navigation and shared page chrome
src/styles.css        design system and all styling
src/constants.js      settings and fixed lists
src/store.js          app data in memory (state)
src/auth.js           sign-in screens, invite / reset links
src/users.js          Users & access (manager): invite, roles, deactivate
src/cloud.js          shared database: load, save changes, live updates, photos
src/perms.js          what each role (manager / crew / viewer) may do on screen
src/lib/mappers.js    database rows <-> screen data
src/supabase.js       connection to Supabase
src/tasks.js          turns SOPs into tasks per day, task cards
src/readiness.js      guest readiness checklist + daily digest
src/turnovers.js      on-device turnover checklist generation (local development)
src/photos.js         photo storage on the device
src/assistant.js      AI assistant
src/events.js         button and keyboard handling
src/render.js         draws the current tab
src/views/*.js        one file per tab (today, mytasks, trips, week, watch, work, areas, sops, overview, settings)
src/ui/*.js           dialogs and search
src/lib/*.js          pure helpers (dates, schedule rules); no screen code
src/data/seed.js      demo data and data upgrades
public/               copied as-is: service worker, manifest, icons
supabase/migrations/  database structure and security rules (SQL)
scripts/              database tools (migrate, seed demo fleet)
tests/                automated tests (see TESTING.md); tests/db = database permission tests
docs/                 planning documents
```

## Deploying

Netlify deploys automatically from the `main` branch on GitHub (see `netlify.toml`). It runs `npm run build`, so **if a test fails, nothing is deployed**. Each build stamps a new version into the service worker, so installed apps update by themselves.

## Signing in

Everyone needs an account; there is no public sign-up. The manager invites people from **Crew & Settings → Users & access**, and gets a one-time link to send by WhatsApp or email. In development (`npm run dev`) the sign-in screen also has **Continue without account**, which runs the app with local demo data. That option doesn't exist in the live app.

## Notifications (Web Push)

One-time setup (already done for the demo project):

1. `npm run push:keys` generates the VAPID keys into `.env.local`; copy the printed public key into `src/constants.js` (done).
2. `npm run supabase:configure` stores the function secrets and the push endpoint/token.
3. `npm run supabase:deploy` deploys the `send-push` function.

Each person then opens **Crew & Settings → Notifications → Enable** on their phone. On iPhone the app must be added to the Home Screen first. Task assignment, flagging, reminders and the daily overdue summary arrive as phone notifications; email stays deferred until a sending domain exists.

## Secrets

- The Supabase **publishable** key in `src/constants.js` is meant to be public. Database security rules protect the data.
- **Never** put the Supabase *secret* key or the database password in the app or in git. Local scripts read them from `.env.local`, which git ignores.