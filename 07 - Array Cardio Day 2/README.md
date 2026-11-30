# Array Cardio Day 2 — empty & error state regression

Run from the repository root:

```sh
node tests/course/r57-t023.mjs
```

The Playwright check verifies:
1. Default populated dataset rendering (`isAdult`, `allAdults`, comment search result, remaining comments).
2. Proper empty-state rendering when empty datasets are loaded without uncaught exceptions.
3. Fallback display when querying non-existent comment IDs.
4. Seamless recovery when valid datasets/fixtures are restored.
5. Tab traversal, visible focus, and Enter activation on control buttons.
