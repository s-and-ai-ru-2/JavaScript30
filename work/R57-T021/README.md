# R57-T021 Evidence

## Baseline
`26 - Stripe Follow Along Nav/index-START.html` initially provided empty script blocks with no keyboard interaction. The dropdowns only became accessible if custom CSS classes were toggled, but keyboard users could only focus the 3 top-level items while the 13 dropdown sublinks remained inaccessible. Focus indicators relied on browser defaults, and the bio image had no `alt` text. See `baseline.json` for recorded values.

## Check
Run from the repository root:

```sh
node tests/course/r57-t021.mjs
```

The Playwright test starts a local HTTP server, launches Chromium headless, and asserts:
1. All 16 interactive controls are reachable via natural Tab traversal without positive `tabindex`.
2. Each control displays a visible focus outline conforming to `:focus-visible`.
3. Dropdowns open on focus and close when focus leaves the parent list item or when Escape is pressed.
4. Dropdown background indicators track bounding coordinates.
5. Keyboard Enter key activates links.
6. Reverse Tab navigation (`Shift+Tab`) works correctly.
7. Zero unexpected page errors occur.
