# 22 - Follow Along Link Highlighter

Demonstrates tracking hovered and focused `<a>` elements with `Element.prototype.getBoundingClientRect()` and positioning a `.highlight` pill via CSS `transform: translate(...)`, with an explicit fallback banner when link geometry or transform support is unavailable.

## Run Locally

Start a static HTTP server from the repository root:

```sh
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080/22%20-%20Follow%20Along%20Link%20Highlighter/index-START.html` and hover or press `Tab` across the navigation and body links.

## Automated Check (R57-T046)

Install the locked test dependency and Chromium, then run the Playwright check from the repository root:

```sh
npm ci
npx playwright install chromium
node tests/course/r57-t046.mjs
```

The check tests both the supported path (hover and keyboard focus moving `.highlight` to match each link's rendered dimensions) and the unsupported path (stubbing `Element.prototype.getBoundingClientRect` to `undefined` renders `.feature-status` fallback text, creates zero `.highlight` elements, keeps all links usable, and emits zero page errors).
