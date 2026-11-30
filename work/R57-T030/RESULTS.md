# R57-T030 Verification Results (`30 - Whack A Mole`)

## Environment & Tool Versions
- **OS:** macOS (`arm64`)
- **Node.js:** `v26.13.0`
- **Playwright:** `^1.65.1` (Chromium `159.0.8154.6` / `chromium_headless_shell-1255`)
- **Command:** `node tests/course/r57-t030.mjs`

## Baseline vs. Changed Behavior
- **Baseline:** `30 - Whack A Mole/index-START.html` had `<button onClick="startGame()">Start!</button>` with no `startGame`, `peep`, or `bonk` implementation in `<script>`, causing a `ReferenceError` on click and no mole/score behavior.
- **Changed:** Implemented `randomTime`, `randomHole`, `peep`, `startGame`, and `bonk` in `30 - Whack A Mole/index-START.html` so clicking `Start!` pops a mole (`.hole.up`) and clicking `.hole.up .mole` increments `.score`.

## Regression Results
- **Real page:** Clicking `button` popped `.hole.up`, clicking `.hole.up .mole` incremented `.score` to `"1"`, `0` page errors.
- **Deliberate fixture mutation (broken `onClick` on `button`):** `assertGameStartsAndScores` failed as expected (`TimeoutError` waiting for `.hole.up`), confirming the test distinguishes broken and working states without leaving any mutation in the app.
