# 15 – LocalStorage

A Tapas menu app that persists your checked items across page reloads using `localStorage`. Add items, check them off, and they survive a refresh.

## Running the page

Open `index-START.html` in a browser from a local server.

## Running the automated check

From the repository root:

```sh
npm ci
npx playwright install chromium
node tests/course/r57-t049.mjs
```

The test emulates `prefers-reduced-motion` at two viewport sizes (1280×900 and 375×812). It asserts:

- The form and item list are visible
- No animations are running (reduced-motion respected)
- Both text input and submit button receive visible `3px solid` keyboard focus outlines (`focus-visible` CSS rule added in `style.css`)
- No horizontal overflow at either viewport
- No unexpected page errors

Evidence is written to `work/R57-T049/results.json`.
