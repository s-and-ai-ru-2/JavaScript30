# 09 - Dev Tools Domination

Interactive console tricks demo and deterministic profile data loader.

## Features & Improvements
- **Deterministic Fixtures**: Replaces flaky external GitHub API calls (`https://api.github.com/users/wesbos`) with a local fixture (`data/profile.json`), configurable via `window.__DATA_ENDPOINT__`.
- **Reproducible DOM Rendering**: The fetched profile data updates `#profile-output`, providing an asserted, reproducible DOM state across multiple browser contexts.
- **Accessibility & Keyboard Interaction**: Added `role="button"` and `tabindex="0"` to the interactive element, with keyboard event handlers (`Enter` and `Space`) and distinct `:focus-visible` styling (`outline: 3px solid #005fcc; outline-offset: 4px;`).

## Running the Automated Regression Test
Run the Playwright test using Node.js:

```bash
node tests/course/r57-t025.mjs
```

Or via npm:

```bash
npm test
```
