# R57-T045 — Deterministic fixtures

- Lesson: 14 - JavaScript References VS Copying
- Baseline: static console exercise with an empty rendered body and one inline script; only the favicon requests an external resource.
- Test setup: uses the real starter HTML; external requests are blocked; viewport, color scheme, reduced motion, locale, timezone and body font are fixed.
- Expected vs actual: both fresh contexts produce identical title, empty visible body, players array, person object, viewport, font, locale and timezone.
- Automated check: node tests/course/r57-t045.mjs
- Result: PASS (two identical fresh-context runs)
- Runtime: Node.js v24.22.1; Playwright 1.65.1; Chromium headless.
- Cleanup: both contexts, browser and local HTTP server close in finally.
