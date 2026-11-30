# JavaScript Drum Kit — responsive layout regression

Run from the repository root:

```sh
node tests/course/r57-t022.mjs
```

The Playwright check verifies responsive layout and pad usability at both 360×800 and 1280×800 viewports, ensuring zero unintended horizontal overflow, full visibility of all 9 drum pads in correct content order, visible focus styling, keyboard/click activation, and audio event triggering.
