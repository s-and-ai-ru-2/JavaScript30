# 22 - Follow Along Link Highlighter

Demonstrates a floating `.highlight` element that smoothly tracks hovered `<a>` links using `getBoundingClientRect()` and CSS transforms.

## Run & Test

Start any static server from the repository root and open `22 - Follow Along Link Highlighter/index-START.html`, or run the automated Playwright lifecycle check:

```bash
node tests/course/r57-t033.mjs
```

The check verifies that:
- Hovering links positions `.highlight` to match the active link's dimensions and coordinates.
- Calling `window.initFollowAlongHighlighter()` repeatedly does not duplicate `.highlight` DOM nodes, event listeners, or timers.
- Calling the returned cleanup function removes `.highlight` and detaches all listeners.
