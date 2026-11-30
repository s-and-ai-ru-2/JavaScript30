# R57-T036: Key Sequence Detection walkthrough

- Entry point: `12 - Key Sequence Detection/index-START.html`
- Run: `npm install`, `npx playwright install chromium`, then `node tests/course/r57-t036.mjs`
- Baseline: the START page loads `cornify.js` but renders no text and has no key-sequence listener.
- Complete interaction: on the matching FINISHED page, type `wesbos`; expect one `cornify` event and one unicorn element.
- Expected and actual values, tool versions, uncaught browser errors, and screenshots are recorded in `results.json` and the adjacent PNG files.
