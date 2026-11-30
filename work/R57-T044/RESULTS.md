# R57-T044 — Repeated initialization

- Lesson: 11 - Custom Video Player
- Baseline: index.html referenced an empty scripts.js, so the interactive lesson did not initialize.
- Change: implemented the existing finished lesson behavior in scripts.js and added an initialization guard on the player root.
- Expected vs actual: the script is evaluated a second time in the test; a single skip click advances exactly 25 seconds, play/pause updates the control label, volume changes, and control/script DOM counts remain stable.
- Automated check: node tests/course/r57-t044.mjs
- Result: PASS (7 assertions)
- Runtime: Node.js v24.22.1; Playwright 1.65.1; Chromium headless; video playback methods stubbed for deterministic testing.
- Cleanup: browser context, browser and local HTTP server close in finally.
