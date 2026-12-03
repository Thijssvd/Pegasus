# Testing

Pegasus is a single-file PWA (`pwa/index.html`) with inline JavaScript. Tests live in `tests/` and exercise the extracted logic in `src/logic.js`.

## Commands

```
npm test        # run the full test suite once (vitest run)
npm run test:watch  # run vitest in watch mode
```

## Where tests go

- `tests/*.test.js` — one file per concern (date, string, frequency, sop, matching, parsing, state, search_workorders, readiness_digest).
- `src/logic.js` — extracted pure functions that take all dependencies as parameters (no DOM, no globals). This is the testable surface.

## Adding new logic

1. Write the function in `src/logic.js` so it accepts `state`/`ui`/data as parameters rather than reading globals.
2. Add a test in `tests/` covering the happy path, edge cases, and invalid input.
3. Run `npm test` to confirm everything passes.
4. When porting the function into `pwa/index.html`, import from `./src/logic.js` (or copy the implementation) and keep the test as the source of truth.

## Keeping tests in sync with `pwa/index.html`

`src/logic.js` is a mirror of the logic inside `pwa/index.html`. When you change behavior in `index.html`:

1. Update the corresponding function in `src/logic.js` to match.
2. Update or add tests in `tests/` for the changed behavior.
3. Run `npm test` before considering the change complete.

## Test structure

Each test file uses `describe`/`it`/`expect` from vitest. Example:

```js
import { describe, it, expect } from "vitest";
import { isDue } from "../src/logic.js";

describe("isDue", () => {
  it("daily is always due", () => {
    expect(isDue({ freq: "daily" }, new Date())).toBe(true);
  });
});
```

## CI

Add `npm test` to your CI pipeline so any change that breaks logic fails the build.
