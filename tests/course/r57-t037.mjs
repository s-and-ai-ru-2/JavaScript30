import assert from 'node:assert/strict';
import { saveEvidence, withBrowserTest } from './browser-harness.mjs';

const payload = '<img src=x onerror="window.__fixtureExecuted = true">';

await withBrowserTest(async ({ browser, openPage }) => {
  const page = await openPage('/27 - Click and Drag/index-START.html', {
    viewport: { width: 1280, height: 900 },
  });

  const items = page.locator('.items .item');
  assert.equal(await items.count(), 25);
  assert.equal(await items.first().textContent(), '01');
  assert.equal(await items.last().textContent(), '25');

  const initialLayout = await page.locator('.items').evaluate((element) => ({
    clientWidth: element.clientWidth,
    overflowX: getComputedStyle(element).overflowX,
    scrollWidth: element.scrollWidth,
  }));
  assert.equal(initialLayout.overflowX, 'scroll');
  assert.ok(initialLayout.scrollWidth > initialLayout.clientWidth);

  await page.locator('#fixture-text').fill(payload);
  await page.getByRole('button', { name: 'Render as text' }).click();

  const output = page.locator('.text-output');
  const actual = {
    cardCount: await items.count(),
    handlerExecuted: await page.evaluate(() => Boolean(window.__fixtureExecuted)),
    injectedImageCount: await output.locator('img').count(),
    outputText: await output.textContent(),
    horizontalOverflow: initialLayout.scrollWidth > initialLayout.clientWidth,
  };

  assert.equal(actual.outputText, payload);
  assert.equal(actual.injectedImageCount, 0);
  assert.equal(actual.handlerExecuted, false);
  assert.equal(actual.cardCount, 25);
  assert.equal(actual.horizontalOverflow, true);

  await saveEvidence('R57-T037', {
    baseline: {
      behavior: 'The starter page renders 25 numbered cards in a horizontally scrollable region. It has no text input or text-rendering control.',
      source: '27 - Click and Drag/index-START.html before this change',
    },
    inputs: { text: payload },
    expected: {
      renderedText: payload,
      injectedImageCount: 0,
      handlerExecuted: false,
      cardCount: 25,
      horizontalOverflow: true,
    },
    actual,
  }, browser.version());
});

console.log('R57-T037 passed: fixture text remained text; the carousel layout stayed intact.');
