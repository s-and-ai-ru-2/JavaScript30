# R57-T047 evidence

## Page and setup

Entry point: 03 - CSS Variables/index-START.html.

From the repository root, install Playwright and Chromium, then run:

~~~sh
npm ci
npx playwright install chromium
node tests/course/r57-t047.mjs
~~~

## Baseline and walkthrough

Before the change, Playwright measured an empty --spacing variable and 0px image padding after changing the spacing control; the script was empty. The regression check moves spacing to 40px, changes blur to 4px, and sets the base color to #336699. The changed page produces 40px image padding, a 4px blur, and rgb(51, 102, 153) on the highlighted “JS” text. See baseline.json and results.json.

The test runs the page in a fresh browser context, blocks external requests, checks rendered CSS values, and rejects uncaught page errors. results.json records the actual values and Node, Playwright, and Chromium versions.
