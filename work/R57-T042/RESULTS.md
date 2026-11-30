# R57-T042 — Responsive layout

- Lesson: 04 - Array Cardio Day 1
- Baseline: static console-based exercise; no interactive controls and one main inline script.
- Expected vs actual: at 360x800 and 1280x800, document width equals viewport width; no unintended horizontal overflow; original visible console instruction and single script remain unchanged.
- Automated check: node tests/course/r57-t042.mjs
- Result: PASS (both required viewports)
- Runtime: Node.js v24.22.1; Playwright 1.65.1; Chromium headless.
- Cleanup: browser context, browser and local HTTP server close in finally.
