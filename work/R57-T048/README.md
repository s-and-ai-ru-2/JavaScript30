# R57-T048 evidence

## Baseline

The assigned 28 - Video Speed Controller/index-START.html page contains a video and “1×” speed display but no text input (measured input/textarea count: 0). The task-specific companion fixture is isolated under tests/fixtures so the lesson markup remains focused on video playback. See baseline.json and results.json.

## Check

From the repository root, install Playwright and Chromium, then run:

~~~sh
npm ci
npx playwright install chromium
node tests/course/r57-t048.mjs
~~~

The check enters an HTML-looking string with the assigned issue URL into the companion input. It asserts the exact string is visible as text, no image element is created, no event handler runs, and no unexpected page error occurs. results.json stores the input, expected and actual values, and tool versions.
