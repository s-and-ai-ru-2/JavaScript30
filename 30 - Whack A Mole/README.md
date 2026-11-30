# 30 - Whack A Mole

## Behavior
- **Page:** `30 - Whack A Mole/index-START.html`
- **Controls & UI:** Clicking `button` (`Start!`) resets `.score` to `0` and pops moles via `.hole.up` (`.hole.up .mole { top: 0 }`); clicking an active `.hole.up .mole` increments `.score` and lowers that mole.

## Run & Test

Prerequisites: Node.js and Playwright with Chromium (`npm install` and `npx playwright install chromium` at the repository root).

Run the automated UI regression test:

```bash
node tests/course/r57-t030.mjs
```

The test verifies both that the real page passes end-to-end (`Start!` -> `.hole.up` -> click mole -> `.score` increments) and that a temporary in-memory fixture with a broken `button` binding fails the behavioral assertion, exiting non-zero on any unexpected failure or page error.
