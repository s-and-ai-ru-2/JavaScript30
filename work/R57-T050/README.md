# R57-T050 evidence

## Baseline

The assigned 23 - Speech Synthesis/index-START.html page displayed the voice selector, text, rate, pitch, Speak, and Stop controls, but its script only declared variables. With a speech stub, Playwright measured one option (the placeholder) after voiceschanged and zero speak calls after clicking Speak. The completed page populates voices and handles controls. See baseline.json and results.json.

## Check

From the repository root, install Playwright and Chromium, then run:

~~~sh
npm ci
npx playwright install chromium
node tests/course/r57-t050.mjs
~~~

The check stubs Speech Synthesis, verifies the English voice option and the Speak/Stop effects, then serves an in-memory copy with the Speak event binding removed. The normal assertion expects one utterance and fails on the mutated fixture with zero calls, while the fixture produces no page error. The final application file is not mutated. results.json stores actual outcomes and tool versions.
