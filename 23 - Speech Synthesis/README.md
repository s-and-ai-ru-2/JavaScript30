# 23 – Speech Synthesis

A text-to-speech demo that uses the Web Speech API (`SpeechSynthesis`) to speak text in different voices with adjustable rate and pitch. Voice list is populated from the browser and updates on the `voiceschanged` event.

## Running the page

Open `index-START.html` in a browser from a local server.

## Running the automated check

The test stubs the browser's Speech Synthesis API so the check runs headlessly without real audio output.

From the repository root:

```sh
npm ci
npx playwright install chromium
node tests/course/r57-t050.mjs
```

The test:

1. Stubs `speechSynthesis` and captures `speak` / `cancel` calls
2. Verifies the English voice option appears after `voiceschanged`
3. Clicks **Speak** and asserts one `speak()` call occurred
4. Clicks **Stop** and asserts `cancel()` was called
5. Runs a mutation check on an in-memory copy with the Speak binding removed — asserts zero speak calls (proving the original correctly wires the button)

Evidence is written to `work/R57-T050/results.json`.
