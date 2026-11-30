# R57-T037: Keep fixture text as text

- Entry point: `27 - Click and Drag/index-START.html`
- Run: `npm install`, `npx playwright install chromium`, then `node tests/course/r57-t037.mjs`
- Baseline: the START page has 25 horizontally scrollable items and no text input or drag handler. The FINISHED page implements drag scrolling.
- Companion: `27 - Click and Drag/text-rendering-example.html` is isolated from the drag lesson and renders input using `textContent`.
- Input: `<img src=x onerror="window.__fixtureExecuted=true">`; expect the exact string as text, no image element, and no handler execution.
- Expected and actual values, tool versions, uncaught browser errors, and screenshots are recorded in `results.json` and the adjacent PNG files.
