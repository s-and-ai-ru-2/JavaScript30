# 24 - Sticky Nav

Demonstrates a sticky navigation bar (`#main`) using CSS `@supports (position: sticky)` and `IntersectionObserver`, with an explicit fallback notice when either API is unavailable.

## Run & Test

Prerequisites: Node.js and Playwright with Chromium (`npm install` and `npx playwright install chromium` at the repository root).

Run the automated browser regression test:

```bash
node tests/course/r57-t026.mjs
```

This starts a local HTTP server, verifies both the feature-present sticky navigation path and the stubbed feature-absent fallback path in fresh Chromium contexts, and exits non-zero on any assertion or page error.
