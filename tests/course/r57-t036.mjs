import { assert, runCheck } from "./shared.mjs";

await runCheck({
  taskId: "R57-T036",
  pagePath: "/12%20-%20Key%20Sequence%20Detection/index-START.html",
  baseline: "The START page loaded cornify.js but had no keyup handler; typing wesbos did nothing.",
  inputs: {
    unsuccessfulPrefix: "wesbo",
    secretSequence: "wesbos",
  },
  expected: {
    unsuccessfulPrefix: "No counter or unicorn is created.",
    completeSequence: "One unicorn is created and the counter reads 'You cornified!'.",
  },
  test: async ({ context, serverUrl }) => {
    const page = await context.newPage();
    await page.goto(`${serverUrl}/12%20-%20Key%20Sequence%20Detection/index-START.html`);

    assert.equal(await page.locator(".__cornify_unicorn").count(), 0);
    await page.keyboard.type("wesbo");
    assert.equal(await page.locator("#__cornify_count").count(), 0);
    assert.equal(await page.locator(".__cornify_unicorn").count(), 0);

    await page.keyboard.press("s");
    await page.locator("#__cornify_count").waitFor();

    const actual = {
      counter: await page.locator("#__cornify_count").textContent(),
      unicorns: await page.locator(".__cornify_unicorn img[alt='A lovely unicorn or rainbow']").count(),
    };
    assert.deepEqual(actual, {
      counter: "You cornified!",
      unicorns: 1,
    });
    return actual;
  },
});
