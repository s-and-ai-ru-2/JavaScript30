import { assert, runCheck } from "./shared.mjs";

const viewportWidths = [1280, 375];

await runCheck({
  taskId: "R57-T040",
  pagePath: "/25%20-%20Event%20Capture,%20Propagation,%20Bubbling%20and%20Once/index-START.html",
  baseline: "The START page had three nested colored divs and no keyboard focus stops.",
  inputs: {
    keyboardSequence: ["Tab", "Enter"],
    viewportWidths,
  },
  expected: {
    firstTabStop: "Skip to content link with visible focus.",
    enter: "Moves focus to main content and updates the hash.",
    coloredRegions: ["rgb(216, 191, 216)", "rgb(255, 228, 225)", "rgb(255, 127, 80)"],
  },
  test: async ({ context, serverUrl }) => {
    const page = await context.newPage();
    const layouts = [];

    for (const width of viewportWidths) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${serverUrl}/25%20-%20Event%20Capture,%20Propagation,%20Bubbling%20and%20Once/index-START.html`);
      await page.keyboard.press("Tab");

      const skipLink = page.locator(".skip-link");
      const linkState = await skipLink.evaluate((element) => ({
        active: document.activeElement === element,
        outlineStyle: getComputedStyle(element).outlineStyle,
        outlineWidth: getComputedStyle(element).outlineWidth,
        top: element.getBoundingClientRect().top,
      }));
      assert.deepEqual(linkState, {
        active: true,
        outlineStyle: "solid",
        outlineWidth: "3px",
        top: 16,
      });

      await page.keyboard.press("Enter");
      const result = await page.evaluate(() => {
        const main = document.querySelector("#main-content");
        const regions = [...main.querySelectorAll("div")];
        return {
          activeElement: document.activeElement.id,
          colors: regions.map((element) => getComputedStyle(element).backgroundColor),
          hash: location.hash,
          mainOutlineWidth: getComputedStyle(main).outlineWidth,
          mainTabIndex: main.tabIndex,
          regionWidths: regions.map((element) => element.getBoundingClientRect().width),
        };
      });

      assert.equal(result.activeElement, "main-content");
      assert.equal(result.hash, "#main-content");
      assert.equal(result.mainOutlineWidth, "3px");
      assert.equal(result.mainTabIndex, -1);
      assert.deepEqual(result.colors, [
        "rgb(216, 191, 216)",
        "rgb(255, 228, 225)",
        "rgb(255, 127, 80)",
      ]);
      assert.ok(result.regionWidths.every((regionWidth) => regionWidth <= width));
      layouts.push({ width, linkState, ...result });
    }

    return { layouts };
  },
});
