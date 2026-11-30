# R57-T039: Catch a plausible UI regression

- Entry point: `09 - Dev Tools Domination/index-START.html`
- Run: `npm install`, `npx playwright install chromium`, then `node tests/course/r57-t039.mjs`
- Baseline: the paragraph reads `×BREAK×DOWN×`; before activation it uses browser-default text styling.
- Interaction: click the paragraph; expect `rgb(186, 218, 85)` and `50px`.
- Mutation check: a temporary in-memory fixture changes the color rule to red. The assertion must distinguish that broken state; the repository page is not modified by the mutation.
- Expected and actual values, tool versions, uncaught browser errors, and screenshots are recorded in `results.json` and the adjacent PNG files.
