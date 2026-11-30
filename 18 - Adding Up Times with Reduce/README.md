# 18 - Adding Up Times with Reduce

## Entry Point
- **Page:** `18 - Adding Up Times with Reduce/index-START.html`
- **Main rendered region:** `ul.videos` containing 58 `<li data-time="MM:SS">` items (`Video 1` through `Video 58`).

## Walkthrough & Expected Results
1. Start a local static HTTP server from the repository root (for example, `python3 -m http.server 8000` or via the Playwright test server) and open `/18%20-%20Adding%20Up%20Times%20with%20Reduce/index-START.html`.
2. **Expected DOM & layout observation:**
   - Document title is `Videos`.
   - `ul.videos` is visible with non-zero bounding box dimensions and renders `58` `<li data-time>` items.
   - First item is `Video 1` (`data-time="5:43"`); last item is `Video 58` (`data-time="4:04"`).
   - Reducing all `[data-time]` attributes into seconds yields `17938` seconds (`4:58:58`).

## Run & Test

Prerequisites: Node.js and Playwright with Chromium (`npm install` and `npx playwright install chromium` at the repository root).

Run the automated walkthrough verification:

```bash
node tests/course/r57-t027.mjs
```

The script starts a local HTTP server, verifies the DOM structure, computed visibility, and `data-time` reduction in a fresh Chromium context, and exits non-zero on any assertion or page error.
