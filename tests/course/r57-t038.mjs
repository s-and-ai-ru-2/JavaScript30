import { assert, runCheck } from "./shared.mjs";

const viewportWidths = [1280, 375];

await runCheck({
  taskId: "R57-T038",
  pagePath: "/21%20-%20Geolocation/index-START.html",
  baseline: "The START page was static with no focusable control; the compass declared a 0.2s transition.",
  inputs: {
    reducedMotion: "reduce",
    viewportWidths,
  },
  expected: {
    arrowTransitionDuration: "0s",
    focusOutline: "Visible on the static compass/speed region at both widths.",
    speed: "0 KM/H",
  },
  test: async ({ context, serverUrl }) => {
    const page = await context.newPage();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const layouts = [];

    for (const width of viewportWidths) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${serverUrl}/21%20-%20Geolocation/index-START.html`);
      await page.keyboard.press("Tab");

      const layout = await page.evaluate(() => {
        const main = document.querySelector("main");
        const arrow = document.querySelector(".arrow");
        const speed = document.querySelector(".speed");
        const outline = getComputedStyle(main);
        const arrowStyle = getComputedStyle(arrow);
        const arrowRect = arrow.getBoundingClientRect();
        const speedRect = speed.getBoundingClientRect();

        return {
          activeElement: document.activeElement.tagName.toLowerCase(),
          arrowTransitionDuration: arrowStyle.transitionDuration,
          arrowVisible: arrowRect.left >= 0 && arrowRect.right <= innerWidth,
          focusOutlineStyle: outline.outlineStyle,
          focusOutlineWidth: outline.outlineWidth,
          speed: speed.textContent.replace(/\s+/g, " ").trim(),
          speedVisible: speedRect.left >= 0 && speedRect.right <= innerWidth,
        };
      });

      assert.equal(layout.activeElement, "main");
      assert.equal(layout.arrowTransitionDuration, "0s");
      assert.equal(layout.focusOutlineStyle, "solid");
      assert.equal(layout.focusOutlineWidth, "3px");
      assert.equal(layout.arrowVisible, true);
      assert.equal(layout.speedVisible, true);
      assert.equal(layout.speed, "0 KM/H");
      layouts.push({ width, ...layout });
    }

    return { layouts };
  },
});
