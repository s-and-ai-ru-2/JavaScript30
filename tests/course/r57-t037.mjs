import { assert, runCheck } from "./shared.mjs";

const injectionText = '<img src=x onerror="window.__injected = true">';

await runCheck({
  taskId: "R57-T037",
  pagePath: "/27%20-%20Click%20and%20Drag/index-START.html",
  baseline: "The START page displayed 25 horizontal cards and had no text field or text-rendering code.",
  inputs: {
    dragPage: "The lesson's 25-card horizontal strip.",
    companionText: injectionText,
  },
  expected: {
    dragPage: "The strip scrolls horizontally and contains 25 cards.",
    companionText: "The full input is rendered as text; no image or handler is created.",
  },
  test: async ({ context, serverUrl }) => {
    const page = await context.newPage();
    await page.goto(`${serverUrl}/27%20-%20Click%20and%20Drag/index-START.html`);
    const strip = page.locator(".items");
    const dragLayout = await strip.evaluate((element) => ({
      cards: element.querySelectorAll(".item").length,
      overflowX: getComputedStyle(element).overflowX,
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    assert.equal(dragLayout.cards, 25);
    assert.equal(dragLayout.overflowX, "scroll");
    assert.ok(dragLayout.scrollWidth > dragLayout.clientWidth);

    await page.goto(`${serverUrl}/tests/course/fixtures/text-rendering.html`);
    const input = page.locator("#fixture-text");
    await input.fill(injectionText);

    const rendered = await page.locator("#rendered-text").evaluate((element) => ({
      text: element.textContent,
      images: element.querySelectorAll("img").length,
      injected: window.__injected ?? false,
    }));
    assert.deepEqual(rendered, {
      text: injectionText,
      images: 0,
      injected: false,
    });
    return { dragLayout, rendered };
  },
});
