# R57-T028 Verification Results (`08 - Fun with HTML5 Canvas`)

## Environment & Tool Versions
- **OS:** macOS (`arm64`)
- **Node.js:** `v26.13.0`
- **Playwright:** `^1.65.1` (Chromium `159.0.8154.6` / `chromium_headless_shell-1255`)
- **Command:** `node tests/course/r57-t028.mjs`

## Baseline vs. Changed Behavior
- **Baseline:** `<canvas id="draw" width="800" height="800">` had no `tabindex`, no `:focus-visible` outline, and no `max-width: 100%` constraint, so `Tab` did not focus `#draw` (`activeElement` remained `body`) and `#draw` overflowed a `390px` viewport. No autonomous motion was present.
- **Changed:** Added `tabindex="0"`, `aria-label="Drawing canvas"`, `max-width: 100%; height: auto;`, `#draw:focus-visible` (`outline: 3px solid #005fcc; outline-offset: -3px;`), and `@media (prefers-reduced-motion: reduce)` safeguards.

## Regression Matrix Results
- `1280x800`, `no-preference`: `activeId="draw"`, `outline="3px solid"`, `width=800`, `rightWithinViewport=true`, `animationName="none"`, `0` page errors.
- `1280x800`, `reduce`: `activeId="draw"`, `outline="3px solid"`, `width=800`, `rightWithinViewport=true`, `animationName="none"`, `0` page errors.
- `390x844`, `no-preference`: `activeId="draw"`, `outline="3px solid"`, `width=390`, `rightWithinViewport=true`, `animationName="none"`, `0` page errors.
- `390x844`, `reduce`: `activeId="draw"`, `outline="3px solid"`, `width=390`, `rightWithinViewport=true`, `animationName="none"`, `0` page errors.
