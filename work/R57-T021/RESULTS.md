# R57-T021 Verification Results (`26 - Stripe Follow Along Nav`)

## Environment & Tool Versions
- **OS:** macOS (`arm64`)
- **Node.js:** `v26.10.0`
- **Playwright:** `1.65.1` (Chromium `159.0.8154.6` / `chromium_headless_shell-1255`)
- **Command:** `node tests/course/r57-t021.mjs`

## Baseline vs. Changed Behavior
- **Baseline:** `26 - Stripe Follow Along Nav/index-START.html` contained an empty `<script>` block. Dropdowns remained hidden (`display: none`), the background indicator never activated (`.dropdownBackground` had opacity `0` without `.open`), tabbing only visited the 3 top-level nav links while completely skipping all 13 dropdown sublinks, focus outlines relied on browser defaults, and the bio image lacked an `alt` attribute.
- **Changed:**
  - Added keyboard focus handlers (`focusin`, `focusout`, and `Escape` key listeners) on `.cool > li` alongside mouse handlers (`mouseenter`, `mouseleave`).
  - Added visible `:focus-visible` outline styling (`3px solid #ffc600; outline-offset: 2px`) for top-level anchors and dropdown links without adding positive `tabindex`.
  - Added `alt="Wes Bos"` to the bio image `<img src="https://logo.clearbit.com/wesbos.com">`.
  - Maintained full support for dynamic dropdown coordinate calculation and background repositioning on both mouse and keyboard navigation.

## Regression Checks Summary
- Tab traversal reaches all 16 navigation controls in natural DOM order.
- Each focused control matches `:focus-visible` with a solid 3px outline.
- Dropdown menus open on focus (`.trigger-enter`, `.open`) and follow-along background coordinates accurately match active dropdown bounds.
- Dropdown menus stay open while navigating through nested sublinks and cleanly dismiss when focus moves outside or when `Escape` is pressed.
- Keyboard `Enter` key activates both course links and action buttons.
- Reverse Tab traversal (`Shift+Tab`) cleanly navigates backwards and opens dropdowns.
- Zero unexpected page errors.
