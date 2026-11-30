# 10 - Hold Shift and Check Checkboxes

Demonstrates multi-item range selection in an inbox checklist when holding `Shift` while clicking checkboxes.

## Run & Test

Start any static server from the repository root and open `10 - Hold Shift and Check Checkboxes/index-START.html`, or run the automated deterministic Playwright check:

```bash
node tests/course/r57-t034.mjs
```

The check locks viewport, locale, timezone, reduced motion, and intercepts external requests (`fav.farm`) across two fresh browser contexts, verifying that both contexts produce identical DOM state for single clicks and upward/downward `Shift`+click range selections.
