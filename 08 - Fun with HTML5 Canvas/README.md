# 08 - Fun with HTML5 Canvas

## Motion & Focus Behavior
- **Page:** `08 - Fun with HTML5 Canvas/index-START.html` (`#draw`)
- **Motion:** No autonomous CSS animations or JavaScript motion loops are present on this page. A `@media (prefers-reduced-motion: reduce)` rule is included so any future transitions or animations respect reduced-motion preferences without hiding `#draw`.
- **Keyboard Focus:** `#draw` has `tabindex="0"`, `aria-label="Drawing canvas"`, `max-width: 100%`, and a `:focus-visible` outline (`3px solid #005fcc`, `outline-offset: -3px`) so keyboard focus remains visible at both desktop (`1280px`) and mobile (`390px`) widths.

## Run & Test

Prerequisites: Node.js and Playwright with Chromium (`npm install` and `npx playwright install chromium` at the repository root).

Run the automated browser regression test:

```bash
node tests/course/r57-t028.mjs
```

The test verifies `prefers-reduced-motion: no-preference` and `prefers-reduced-motion: reduce` at both `1280x800` and `390x844` viewports, confirms keyboard `Tab` focus on `#draw` with a visible outline, and exits non-zero on any assertion or page error.
