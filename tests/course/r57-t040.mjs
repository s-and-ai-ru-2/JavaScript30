import assert from 'node:assert/strict';
import { runBrowserCheck } from './browser-support.mjs';

await runBrowserCheck('R57-T040', async ({ page, baseUrl, screenshot }) => {
  const viewportResults = [];

  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto(
      `${baseUrl}/25%20-%20Event%20Capture,%20Propagation,%20Bubbling%20and%20Once/index-START.html`,
    );
    const focusableControls = await page.locator(
      'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ).count();
    const positiveTabStops = await page.locator('[tabindex]').evaluateAll((elements) =>
      elements.filter((element) => element.tabIndex > 0).length,
    );
    assert.equal(focusableControls, 1, 'Only the skip link is a keyboard control on this static starter');
    assert.equal(positiveTabStops, 0, 'The page introduces no positive tabindex');

    await page.keyboard.press('Tab');
    const focus = await page.locator('.skip-link').evaluate((link) => {
      const rect = link.getBoundingClientRect();
      const style = getComputedStyle(link);
      return {
        active: document.activeElement === link,
        text: link.textContent,
        inViewport: rect.top >= 0 && rect.bottom <= innerHeight,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
      };
    });
    assert.deepEqual(focus, {
      active: true,
      text: 'Skip to the nested event example',
      inViewport: true,
      outlineStyle: 'solid',
      outlineWidth: '3px',
    });
    const focusScreenshot = await screenshot(`keyboard-focus-${viewport.width}`);
    await page.keyboard.press('Enter');
    const activation = await page.evaluate(() => ({
      hash: location.hash,
      focusedTarget: document.activeElement.id,
      nestedLevels: document.querySelectorAll('#main-content > .one > .two > .three').length,
    }));
    assert.deepEqual(activation, {
      hash: '#main-content',
      focusedTarget: 'main-content',
      nestedLevels: 1,
    });
    viewportResults.push({ viewport, focus, activation, screenshot: focusScreenshot });
  }

  return {
    inputs: { keyboard: 'Tab, then Enter', viewports: viewportResults.map(({ viewport }) => viewport) },
    expected: {
      tab: 'Tab focuses the visible skip link with a 3px outline.',
      enter: 'Enter moves focus to the nested event example without changing its three-level structure.',
    },
    actual: { viewportResults },
  };
});
