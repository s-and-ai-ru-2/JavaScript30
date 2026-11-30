# 11 - Custom Video Player

Custom HTML5 video player demonstrating play/pause toggling, progress scrubbing, skip buttons, and volume/playback-rate controls with responsive layout support.

## Run Locally

Start a static HTTP server from the repository root:

```bash
python3 -m http.server 8080
```

Then open `http://127.0.0.1:8080/11%20-%20Custom%20Video%20Player/index.html`.

## Automated Verification (R57-T031)

Run the Playwright layout and usability regression test from the repository root:

```bash
node tests/course/r57-t031.mjs
```

The test verifies both `360 × 800` (mobile) and `1280 × 800` (desktop) viewports for:
- No unintended horizontal overflow (`scrollWidth <= innerWidth`)
- Responsive viewport meta tag and `.player` scaling
- Visible, unclipped video controls within `.player` bounds
- Correct content order (video above controls)
- Interactive play/pause toggle usability and zero unexpected page/console errors
