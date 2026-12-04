# 28 – Video Speed Controller

A UI that lets you drag over a bar to change a video's playback rate from 0.4× to 4×, with a live speed display.

## Running the page

Open `index-START.html` in a browser from a local server.

## Running the automated check

The Video Speed Controller page contains a video and speed display but no text input. The Playwright test uses a companion fixture (`tests/fixtures/r57-t048-text-rendering.html`) that isolates the text-rendering assertion.

From the repository root:

```sh
npm ci
npx playwright install chromium
node tests/course/r57-t048.mjs
```

The test enters an HTML-looking string (including the assignment issue URL) into the fixture's input and asserts:

- The exact string is rendered as plain text (no HTML injection)
- No `<img>` element is created from the input
- No unexpected page errors occur

Evidence is written to `work/R57-T048/results.json`.
