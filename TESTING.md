# Testing

The tests run against the **real app code** in `src/`. There is no copy of the logic to keep in sync.

## Commands

```
npm test             # run all tests once
npm run test:watch   # re-run tests as you edit
npm run build        # run the tests, then build dist/. Deploys use this, so failing tests block a deploy.
npm run test:db      # database security tests against the demo Supabase project (needs .env.local)
```

## What is tested

| File | Covers |
|---|---|
| `tests/app_smoke.test.js` | Loads `index.html` plus `src/main.js` in a simulated browser (jsdom), opens every tab, adds a task, and checks that photo removal asks for confirmation. Also fails if any tracked file contains merge-conflict markers. |
| `tests/date.test.js`, `string.test.js` | `src/lib/util.js` (dates, escaping, ids) |
| `tests/frequency.test.js`, `sop.test.js` | `src/lib/schedule.js` (when an SOP is due, and in which season/status) |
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

They are not part of `npm test`, because Netlify and CI don't have the database password. Run `npm run test:db` after every database change.