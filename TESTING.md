# Testing

The tests run against the **real app code** in `src/`. There is no copy of the logic to keep in sync.

## Commands

```
npm test             # run all tests once
npm run test:watch   # re-run tests as you edit
npm run build        # run the tests, then build dist/. Deploys use this, so failing tests block a deploy.
npm run test:db      # database security tests against the demo Supabase project (needs .env.local)
npm run test:e2e     # real-browser test of sign-in, invites and access (needs .env.local and `npm run dev` running)
```

## What is tested

| File | Covers |
|---|---|
| `tests/app_smoke.test.js` | Loads `index.html` plus `src/main.js` in a simulated browser (jsdom), opens every tab, adds a task, and checks that photo removal asks for confirmation. Also fails if any tracked file contains merge-conflict markers. |
| `tests/date.test.js`, `string.test.js` | `src/lib/util.js` (dates, escaping, ids) |
| `tests/frequency.test.js`, `tests/sop.test.js`, `tests/trips.test.js` | `src/lib/schedule.js` and `src/lib/trips.js` (when an SOP is due, which season/status applies on a date, trips and overlap) |
| `tests/scheduler.test.js` | Overdue detection, "carry to today", and editing an SOP only changing future untouched tasks |
| `tests/mytasks.test.js`, `tests/leave.test.js` | My tasks sections, step toggling, progress, and leave overlaps/day-off labels |
| `tests/findings.test.js` | Finding → crew task mapping and severity/priority rules |
| `tests/checklists.test.js` | Turnover kinds per trip type, template preference, progress, and on-device checklist generation |
| `tests/push.test.js`, `tests/reminder.test.js` | VAPID key decoding, push support detection, and task reminder mapping |
| `tests/state.test.js` | `src/data/seed.js` (repairing and upgrading saved data) |
| `tests/readiness_digest.test.js` | `src/readiness.js` (guest readiness, daily digest) |
| `tests/matching.test.js`, `parsing.test.js`, `search_workorders.test.js` | Assistant helpers and work orders |

## Testing functions that use the shared app state

Many app functions read the current `state`/`ui` from `src/store.js`. To test them with explicit data, use the adapters in `tests/helpers/app.js`. `withState(testState, () => fn())` installs the test data, calls the real function, and restores the previous state afterwards.

## Adding a test

1. Put pure logic (no DOM) in `src/lib/` where possible.
2. Add `tests/<topic>.test.js` covering the normal case, edge cases and bad input.
3. Run `npm test`.
## Database tests (`tests/db/`)

These tests connect to the **demo** Supabase project:
- **`permissions.test.js`** acts as each role (not signed in, inactive, viewer, crew, manager) and checks what each can read and change. It also covers integrity rules: same-yacht areas, no duplicate SOP tasks, valid trip dates, private photo storage.
- **Every check runs in a transaction that is rolled back,** so the demo data never changes.
- **`api.test.js`** signs in through the real Supabase API with the app's public key.
- **`status.test.js`** checks `yacht_status_on`: base status, the manual guests switch, a trip winning over the base status, and that crew can call it read-only.
- **`generator.test.js`** checks `generate_tasks`: one task per cabin, no duplicates on a second run, touched tasks never overwritten, status/trip rules, weekly/monthly/biweekly dates, the manager-only guard, and that the nightly `pg_cron` job is scheduled when available.
- **`comments_leave.test.js`** checks task comments (crew as self, viewer blocked), leave (staff-only read, manager-only write), flag/sign-off permissions and that a crew member can claim an unassigned task.
- **`findings.test.js`** checks that a manager can link a finding to a task while crew cannot change findings, that staff can attach a photo to a finding (viewer cannot), and that one photo belongs to exactly one record.
- **`turnovers.test.js`** checks `generate_turnovers`: owner/charter/rental mappings, no duplicates, per-boat template preference, manager-only generation, and that crew can tick items but only a manager signs off.
- **`notifications.test.js`** checks the push queue: assignment and flag triggers, one reminder per task, one overdue summary per manager per day, the manager-only scan, and the push settings columns.

They are not part of `npm test`, because Netlify and CI don't have the database password. Run `npm run test:db` after every database change.
## Browser end-to-end test (`tests/e2e/auth.e2e.cjs`)

This test uses Playwright to drive real Chromium windows (phone- and laptop-sized) against the dev server and the demo project. It goes through:
1. The sign-in screen, including a wrong password.
2. The manager signing in and creating an invite.
3. The invitee opening the link, choosing a password (a too-short one is rejected), seeing the crew view without Users & access, signing out and back in.
4. The manager deactivating them, after which they see "Account not active".
5. Reusing the invite link, which shows a clear "expired" message.

The test deletes the test account it created, and saves screenshots to `tests/e2e/output/`.