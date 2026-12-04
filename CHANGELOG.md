# Changelog

All notable changes to Pegasus. Newest first.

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