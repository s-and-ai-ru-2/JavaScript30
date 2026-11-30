# Stripe Follow Along Nav — keyboard interaction regression

Run from the repository root:

```sh
node tests/course/r57-t021.mjs
```

The Playwright check verifies keyboard Tab traversal, visible focus outlines (`:focus-visible`), dropdown opening on keyboard focus, background positioning and sizing, link keyboard activation, Escape key dismissal, and proper cleanup on blur/focusout.
