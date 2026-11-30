# R57-T038: Reduced motion and keyboard focus

- Entry point: `21 - Geolocation/index-START.html`
- Run: `npm install`, `npx playwright install chromium`, then `node tests/course/r57-t038.mjs`
- Baseline: the compass has a 0.2-second transition; the starter has no keyboard-focusable control.
- Changed behavior: reduced-motion preference disables the compass transition. A visible skip link makes the static status keyboard reachable without changing its content.
- Inputs: emulate `prefers-reduced-motion: reduce`; test 390px and 1280px widths. Expect speed, units, and compass to remain visible, with a visible 3px focus outline at both widths.
- Expected and actual values, tool versions, uncaught browser errors, and screenshots are recorded in `results.json` and the adjacent PNG files.
