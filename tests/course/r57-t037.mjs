import assert from 'node:assert/strict';
import { runBrowserCheck } from './browser-support.mjs';

await runBrowserCheck('R57-T037', async ({ page, baseUrl, screenshot }) => {
  await page.goto(`${baseUrl}/27%20-%20Click%20and%20Drag/index-START.html`);
  const originalLayout = await page.evaluate(() => ({
    itemCount: document.querySelectorAll('.items .item').length,
    firstItem: document.querySelector('.item')?.textContent,
    overflowX: getComputedStyle(document.querySelector('.items')).overflowX,
  }));
  assert.deepEqual(originalLayout, {
    itemCount: 25,
    firstItem: '01',
    overflowX: 'scroll',
  });

  await page.goto(`${baseUrl}/27%20-%20Click%20and%20Drag/index-FINISHED.html`);
  const strip = page.locator('.items');
  const box = await strip.boundingBox();
  assert.ok(box);
  const startX = box.x + box.width * 0.8;
  const dragY = box.y + box.height / 2;
  await page.mouse.move(startX, dragY);
  await page.mouse.down();
  await page.mouse.move(startX - 500, dragY);
  const dragEffect = await strip.evaluate((element) => ({
    activeWhileDragging: element.classList.contains('active'),
    scrollLeft: element.scrollLeft,
  }));
  await page.mouse.up();
  assert.equal(dragEffect.activeWhileDragging, true);
  assert.ok(dragEffect.scrollLeft > 0, 'Dragging left scrolls the item strip to the right');
  assert.equal(await strip.evaluate((element) => element.classList.contains('active')), false);

  await page.goto(`${baseUrl}/27%20-%20Click%20and%20Drag/text-rendering-example.html`);
  const payload = '<img src=x onerror="window.__fixtureExecuted=true">';
  await page.locator('#fixture-text').fill(payload);
  const rendered = await page.evaluate(() => ({
    value: document.querySelector('#fixture-text').value,
    text: document.querySelector('#rendered-text').textContent,
    injectedImages: document.querySelectorAll('#rendered-text img').length,
    handlerExecuted: window.__fixtureExecuted === true,
  }));
  const outputScreenshot = await screenshot('text-rendering-payload');
  assert.equal(rendered.value, payload);
  assert.equal(rendered.text, payload, 'Input is rendered literally as text');
  assert.equal(rendered.injectedImages, 0, 'The payload does not create an image element');
  assert.equal(rendered.handlerExecuted, false, 'The payload does not execute its error handler');

  return {
    inputs: { maliciousLookingText: payload },
    expected: {
      originalLayout: 'The START page has 25 horizontally scrollable items; the FINISHED page supports drag scrolling.',
      companion: 'The full input appears as text with no injected image or executed handler.',
    },
    actual: {
      originalLayout,
      dragEffect,
      companion: rendered,
      screenshots: [outputScreenshot],
    },
  };
});
