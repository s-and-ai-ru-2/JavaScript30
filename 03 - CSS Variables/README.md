# 03 – CSS Variables

An interactive demo that lets you change CSS custom properties (`--spacing`, `--blur`, `--base`) live via range/color inputs, with all images and accents updating instantly.

## Running the page

Open `index-START.html` in a browser from a local server (or use the Playwright test below).

## Running the automated check

From the repository root:

```sh
npm ci
npx playwright install chromium
node tests/course/r57-t047.mjs
```

The test spins up a local HTTP server, loads the page in Chromium (headless), moves the spacing slider to 40 px, blur to 4 px, and sets the base colour to `#336699`. It then asserts:

- Image `padding` is `40px` (spacing variable applied)
- Image `filter` blur is `4px`
- Highlighted `.hl` element's `color` is `rgb(51, 102, 153)` (base colour applied)

Evidence is written to `work/R57-T047/results.json`.
