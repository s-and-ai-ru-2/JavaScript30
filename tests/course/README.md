# R57 course regression checks

Run each check from the repository root with `node tests/course/<task-file>.mjs`.
Requires Node.js and the repository's Playwright dev dependency. Each test starts a local HTTP server, uses a fresh Chromium context, and closes browser/server resources in a finally block.

