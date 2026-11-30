# Course regression checks

These focused Playwright checks run against the repository's real lesson pages.
Each script starts a temporary local HTTP server on an available loopback port,
uses a fresh browser context, and closes the browser and server when it exits.

Install dependencies and the Chromium browser once:

```sh
npm ci
npx playwright install chromium
```

Run an individual assignment check from the repository root:

```sh
node tests/course/r57-t037.mjs
```

Replace the final filename with the corresponding task ID for another check.
Each passing run saves its inputs, expected and actual results, and tool versions
in its task's `work/R57-T0xx/` directory.
