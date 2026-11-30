# R57-T040: Verify keyboard use

- Entry point: `25 - Event Capture, Propagation, Bubbling and Once/index-START.html`
- Run: `npm install`, `npx playwright install chromium`, then `node tests/course/r57-t040.mjs`
- Baseline: the starter is a static three-level nested event diagram with no keyboard controls.
- Changed behavior: a skip link is the single keyboard control. Tab focuses it visibly; Enter moves focus to the diagram without changing its nested structure. No positive `tabindex` is used.
- Inputs: `Tab`, then `Enter`, at 390px and 1280px widths.
- Expected and actual values, tool versions, uncaught browser errors, and screenshots are recorded in `results.json` and the adjacent PNG files.
