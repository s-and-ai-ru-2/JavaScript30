# 01 - JavaScript Drum Kit

Interactive keyboard drum kit demonstrating `keydown` events, `transitionend` cleanup, and HTML5 `<audio>` playback with graceful error handling and recovery.

## Run Locally

Start a static HTTP server from the repository root:

```bash
python3 -m http.server 8080
```

Then open `http://127.0.0.1:8080/01%20-%20JavaScript%20Drum%20Kit/index-START.html` and press keys `A`, `S`, `D`, `F`, `G`, `H`, `J`, `K`, `L`.

## Automated Verification (R57-T032)

Run the Playwright regression test suite from the repository root:

```bash
node tests/course/r57-t032.mjs
```

The test verifies:
- Normal keyboard playback (`KeyA` adds `.playing`, plays `sounds/clap.wav`, and cleans up on `transitionend`).
- Failed audio asset handling (HTTP 404 on `sounds/clap.wav` triggers `.key--error` and a visible `[data-drum-fallback]` status banner without uncaught page errors).
- Recovery when the valid audio asset is restored and the key is pressed again.
