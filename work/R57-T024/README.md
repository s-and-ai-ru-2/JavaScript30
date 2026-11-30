# R57-T024 Evidence

## Baseline
`25 - Event Capture, Propagation, Bubbling and Once/index-START.html` initially contained an empty script block without event handlers or DOM feedback. Repeated initialization without an idempotency guard would duplicate event listeners and callbacks. Recorded in `baseline.json`.

## Check
Run from repository root:

```sh
node tests/course/r57-t024.mjs
```

The check verifies:
1. Repeat calls to `initEventCapture()` are safely guarded against duplicate listeners or DOM nodes.
2. Event bubbling occurs in proper sequence (`.three` -> `.two` -> `.one`) on click.
3. Event listeners with `{ once: true }` detach after their initial execution.
4. Keyboard navigation reaches all interactive elements with visible focus outlines.
5. Zero unexpected page errors.
