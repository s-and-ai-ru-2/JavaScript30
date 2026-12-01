# R57-T041 — Keyboard interaction

- Lesson: 29 - Countdown Timer
- Baseline: index.html linked to an empty scripts-START.js; the button focus rule removed outlines; the custom-minutes field was a plain text input with no accessible name.
- Change: populated the actual scripts-START.js from the existing lesson implementation; added explicit focus-visible outlines; changed custom minutes to a labelled numeric input.
- Expected vs actual: Tab reaches the first native timer button; :focus-visible exposes a 3px solid outline; Space starts the focused 20-second timer; Enter submits a one-minute custom timer; display and document title tick to 0:59.
- Automated check: node tests/course/r57-t041.mjs
- Result: PASS (8 behavioral/layout assertions)
- Runtime: Node.js v24.22.1; Playwright 1.65.1; Chromium headless.
- Verification note: assertions cover Tab traversal, visible focus, Space activation, Enter submission, countdown tick and title update. Cleanup closes context, browser and local HTTP server in finally.
