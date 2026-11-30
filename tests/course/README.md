# Course Regression Checks

This directory contains automated end-to-end regression tests using Playwright.

## Running R57-T025 (Item 09 - Dev Tools Domination)

```bash
node tests/course/r57-t025.mjs
```

The script starts an ephemeral HTTP server on `127.0.0.1`, opens multiple fresh Chromium browser contexts with locked viewports, and asserts:
1. Keyboard accessibility (Tab navigation, `:focus-visible` styling, Enter/Space activation of `makeGreen()`).
2. Deterministic local fixture data loading and matching DOM state across separate browser contexts.
3. Zero unhandled page errors.
