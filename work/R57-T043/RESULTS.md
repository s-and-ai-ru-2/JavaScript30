# R57-T043 — Empty/error display

- Lesson: 13 - Slide in on Scroll
- Baseline: all five source images had no alternative text.
- Change: added meaningful alt text to each slide image; test intercepts the actual Unsplash requests with a deterministic local 404 fixture.
- Expected vs actual: broken image has naturalWidth 0; its alternative text and lesson heading remain available; a valid local SVG data URI restores the first image (naturalWidth 20).
- Automated check: node tests/course/r57-t043.mjs
- Result: PASS (6 assertions including all-image alt coverage)
- Runtime: Node.js v24.22.1; Playwright 1.65.1; Chromium headless.
- Cleanup: browser context, browser and local HTTP server close in finally.
