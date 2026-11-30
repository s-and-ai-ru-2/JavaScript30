# R57-T026 Verification Results (`24 - Sticky Nav`)

## Environment & Tool Versions
- **OS:** macOS (`arm64`)
- **Node.js:** `v26.13.0`
- **Playwright:** `^1.65.1` (Chromium `159.0.8154.6` / `chromium_headless_shell-1255`)
- **Command:** `node tests/course/r57-t026.mjs` (also wired to `npm test`)

## Baseline Behavior (Before Edits)
Tested `24 - Sticky Nav/index-START.html` in Chromium (`1280x800`):
- **Initial (`scrollY = 0`):** `nav#main` `position: relative`, `top: 500`, `body.className: ""`, `li.logo` `max-width: 0px`
- **After `window.scrollTo(0, 600)`:** `nav#main` `position: relative`, `top: -100` (scrolled off-screen), `body.className: ""`, `li.logo` `max-width: 0px`, `pageErrors: []`

## Changed Behavior & Regression Results
Implemented `@supports (position: sticky)` in `24 - Sticky Nav/style-START.css` and explicit `CSS.supports('position', 'sticky')` + `IntersectionObserver` feature detection with a visible fallback status (`#sticky-fallback-note`) in `24 - Sticky Nav/index-START.html`.

### 1. Feature-Present Path
- **Input:** Unmodified Chromium context, `viewport: 1280x800`, scroll `0 -> 600 -> 0`.
- **Expected:** `data-sticky-mode="supported"`, `position: sticky`, `#sticky-fallback-note` hidden; at `scrollY = 600`, `body.fixed-nav` added, `navTop === 0`, `li.logo` `max-width === 500px`, `.site-wrap` `transform === matrix(1, 0, 0, 1, 0, 0)`; at `scrollY = 0`, `body.fixed-nav` removed and `li.logo` `max-width === 0px`.
- **Actual:** Passed with `0` page errors (`navTop: 500 -> 0 -> 500`, `logoMaxWidth: 0px -> 500px -> 0px`).

### 2. Feature-Absent Path (Stubbed)
- **Input:** Fresh Chromium context with `addInitScript` stubbing `CSS.supports('position', 'sticky') => false` and `window.IntersectionObserver = undefined`, scroll `0 -> 600`.
- **Expected:** `data-sticky-mode="unsupported"`, `#sticky-fallback-note` visible (`hidden === false`) with explicit fallback text, `body.fixed-nav` never added, `#main` remains in normal flow (`navTop < 0` at `scrollY = 600`), `0` page errors.
- **Actual:** Passed with `0` page errors (`stickyMode: "unsupported"`, `noteHidden: false`, `navTop: -100` at `scrollY = 600`, `hasFixedNav: false`).
