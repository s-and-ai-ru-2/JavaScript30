# R57-T029 Verification Results (`14 - JavaScript References VS Copying`)

## Environment & Tool Versions
- **OS:** macOS (`arm64`)
- **Node.js:** `v26.13.0`
- **Playwright:** `^1.65.1` (Chromium `159.0.8154.6` / `chromium_headless_shell-1255`)
- **Command:** `node tests/course/r57-t029.mjs`

## Baseline vs. Changed Behavior
- **Baseline:** `14 - JavaScript References VS Copying/index-START.html` had no text input or rendered DOM output region (only console-focused starter comments/variables).
- **Changed:** Added an isolated `#safe-text-companion` section (`#fixture-input`, `#render-fixture-btn`, `#fixture-output`) using `textContent` assignment so fixture/user text is never parsed as HTML.

## Regression Results
- **Input:** `<img src=x onerror="window.__xss=true"><strong>hello</strong>`
- **Expected:** `textContent` equals the literal payload, `childElementCount === 0`, `injectedElements === 0`, `xssExecuted === false`, `outputVisible === true`, `0` page errors.
- **Actual:** Passed (`childElementCount: 0`, `injectedElements: 0`, `xssExecuted: false`, `outputVisible: true`, `0` page errors).
