# R57-T049 evidence

## Baseline

The assigned 15 - LocalStorage/index-START.html page is static: it has no running animation. At 375px width, Playwright measured focus outline style “none” and width 0px on the item field; the page had no horizontal overflow. The added focus-visible rule produces a solid 3px outline at 375px and 1280px. See baseline.json and results.json.

## Check

From the repository root, install Playwright and Chromium, then run:

~~~sh
npm ci
npx playwright install chromium
node tests/course/r57-t049.mjs
~~~

The test emulates prefers-reduced-motion at 1280×900 and 375×812. It confirms the form stays visible, no animation is running, both controls receive visible 3px keyboard focus outlines, the page fits the viewport, and no unexpected page errors occur. results.json records each viewport's actual layout and focus values plus tool versions.
