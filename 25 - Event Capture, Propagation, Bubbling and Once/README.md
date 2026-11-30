# Event Capture, Propagation, Bubbling and Once — repeat initialization regression

Run from the repository root:

```sh
node tests/course/r57-t024.mjs
```

The Playwright check verifies:
1. Event bubbling from inner `.three` through `.two` to `.one`.
2. Idempotent initialization: invoking `initEventCapture()` multiple times guards against duplicate event listeners and duplicate DOM nodes.
3. The `{ once: true }` listener behavior: subsequent clicks do not produce duplicate event executions.
4. Keyboard Tab navigation, visible focus (`:focus-visible`), and Enter/Space activation on interactive elements.
