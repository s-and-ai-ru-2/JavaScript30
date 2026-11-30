# 14 - JavaScript References VS Copying

## Safe Text Rendering Companion
- **Page:** `14 - JavaScript References VS Copying/index-START.html`
- **Companion region:** `#safe-text-companion` (`#fixture-input`, `#render-fixture-btn`, `#fixture-output`)
- **Behavior:** Inserts user/fixture input into `#fixture-output` via `textContent` rather than `innerHTML`, so HTML/script strings (for example `<img src=x onerror="window.__xss=true"><strong>hello</strong>`) render literally as text without creating child DOM elements or executing event handlers.

## Run & Test

Prerequisites: Node.js and Playwright with Chromium (`npm install` and `npx playwright install chromium` at the repository root).

Run the automated browser regression test:

```bash
node tests/course/r57-t029.mjs
```

The test starts a local HTTP server, submits an HTML/event-handler payload in `#safe-text-companion`, asserts literal text rendering with zero injected elements and zero handler execution, and exits non-zero on any assertion or page error.
