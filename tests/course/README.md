# Course regression checks

These focused Playwright checks exercise the actual lesson pages and the isolated
text-rendering companion for the Click and Drag lesson. Each check starts a local
static server on an available loopback port, waits for its page to respond, uses
a fresh browser context, and closes the browser and server when it finishes.

## Setup and run

From the repository root, install the check dependency and Chromium once:

```sh
cd tests/course
npm install
npx playwright install chromium
cd ../..
```

Run one task with the command listed in its walkthrough below. A failed
assertion exits non-zero. Each run records its inputs, expected and actual
results, and tool versions in that task's `work/R57-T0xx/` directory.

## Walkthroughs

| Task | Entry point and observation | Check |
| --- | --- | --- |
| R57-T036 | `12 - Key Sequence Detection/index-START.html` loads `cornify.js` and has no stylesheet. Type `wesbo`: no unicorn or counter appears. Type `s`: the page reports “You cornified!” and adds one unicorn. | `node tests/course/r57-t036.mjs` |
| R57-T037 | `27 - Click and Drag/index-START.html` links `style.css`, which lays out 25 horizontally overflowing cards. The lesson has no text field, so the isolated `tests/course/fixtures/text-rendering.html` companion demonstrates text-only rendering: entering `<img src=x onerror="window.__injected = true">` shows those characters without creating an image or running a handler. | `node tests/course/r57-t037.mjs` |
| R57-T038 | `21 - Geolocation/index-START.html` is a static compass/speed layout with no geolocation request or active animation. Under reduced-motion emulation, the arrow has no transition; at 1280px and 375px widths, the content remains visible and the focusable display retains a visible focus outline. | `node tests/course/r57-t038.mjs` |
| R57-T039 | `09 - Dev Tools Domination/index-START.html` displays “×BREAK×DOWN×”. Clicking it changes the text to green (`rgb(186, 218, 85)`) and 50px. The check also removes the event binding in an in-memory fixture and verifies that the mutation does not produce that behavior. | `node tests/course/r57-t039.mjs` |
| R57-T040 | `25 - Event Capture, Propagation, Bubbling and Once/index-START.html` is a static nested-color demo. Tab focuses the new “Skip to content” link; Enter moves focus to the nested demo without changing its three colored regions. | `node tests/course/r57-t040.mjs` |

The page 21 START file has no live location feature; the check deliberately
does not request device permissions. The reduced-motion assertion verifies its
static layout and disables the dormant arrow transition for users who request
reduced motion.
