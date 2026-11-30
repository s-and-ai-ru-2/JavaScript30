# R57-T022 Evidence

## Baseline
`01 - JavaScript Drum Kit/index-START.html` initially lacked JavaScript event handlers and caused horizontal overflow at 360px width (`scrollWidth=517px`), causing drum pads to clip and overflow outside the viewport. Recorded in `baseline.json`.

## Check
Run from repository root:

```sh
node tests/course/r57-t022.mjs
```

The check verifies:
1. Viewports 1280×800 and 360×800 maintain `scrollWidth <= viewportWidth` with zero horizontal overflow.
2. All 9 drum pads remain fully within the horizontal viewport boundaries in natural DOM sequence (`A`, `S`, `D`, `F`, `G`, `H`, `J`, `K`, `L`).
3. Audio elements and pads respond to keydown events, click events, and Tab+Enter activation.
4. `:focus-visible` outlines render with high visibility on keyboard navigation.
5. Zero unexpected page errors.
