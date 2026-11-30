import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assert, runCheck } from "./shared.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sourcePath = path.join(repositoryRoot, "09 - Dev Tools Domination/index-START.html");

await runCheck({
  taskId: "R57-T039",
  pagePath: "/09%20-%20Dev%20Tools%20Domination/index-START.html",
  baseline: "The START page's click binding changed the paragraph to green and 50px.",
  inputs: {
    correctAction: "Click the ×BREAK×DOWN× paragraph.",
    mutation: 'Remove onClick="makeGreen()" from an in-memory fixture.',
  },
  expected: {
    correctAction: "The paragraph becomes rgb(186, 218, 85) and 50px.",
    mutation: "The broken fixture stays at its baseline color and font size.",
  },
  test: async ({ context, serverUrl }) => {
    const page = await context.newPage();
    await page.goto(`${serverUrl}/09%20-%20Dev%20Tools%20Domination/index-START.html`);
    const paragraph = page.locator("p");
    const baseline = await paragraph.evaluate((element) => ({
      color: getComputedStyle(element).color,
      fontSize: getComputedStyle(element).fontSize,
    }));
    await paragraph.click();
    const correct = await paragraph.evaluate((element) => ({
      color: getComputedStyle(element).color,
      fontSize: getComputedStyle(element).fontSize,
    }));
    assert.deepEqual(baseline, {
      color: "rgb(0, 0, 0)",
      fontSize: "16px",
    });
    assert.deepEqual(correct, {
      color: "rgb(186, 218, 85)",
      fontSize: "50px",
    });

    const originalHtml = await readFile(sourcePath, "utf8");
    const eventBinding = 'onClick="makeGreen()"';
    assert.ok(originalHtml.includes(eventBinding), "Expected binding was not found for mutation");
    const mutatedHtml = originalHtml.replace(eventBinding, "");
    const mutationPage = await context.newPage();
    await mutationPage.setContent(mutatedHtml);
    const mutatedParagraph = mutationPage.locator("p");
    assert.equal(await mutatedParagraph.getAttribute("onClick"), null);
    await mutatedParagraph.click();
    const mutated = await mutatedParagraph.evaluate((element) => ({
      color: getComputedStyle(element).color,
      fontSize: getComputedStyle(element).fontSize,
    }));
    assert.deepEqual(mutated, baseline);

    return { baseline, correct, mutated };
  },
});
