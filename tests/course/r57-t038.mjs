import assert from 'node:assert/strict';
import { runBrowserCheck } from './browser-support.mjs';

await runBrowserCheck('R57-T038', async ({ page, baseUrl, screenshot }) => {
  await page.goto(`${baseUrl}/21%20-%20Geolocation/index-START.html`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const baseline = await page.locator('.arrow').evaluate((arrow) => ({
    transitionDuration: getComputedStyle(arrow).transitionDuration,
  }));
  assert.equal(baseline.transitionDuration, '0.2s');
  assert.ok(await page.locator('.skip-link').count(), 'A keyboard skip link is present');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  assert.equal(
    await page.locator('.arrow').evaluate((arrow) => getComputedStyle(arrow).transitionDuration),
    '0s',
    'Reduced-motion preference disables the compass transition',
  );
  const visual = await page.evaluate(() => ({
    speed: document.querySelector('.speed-value').textContent,
    units: document.querySelector('.units').textContent,
    arrowVisible: document.querySelector('.arrow').getBoundingClientRect().width > 0,
  }));
  assert.deepEqual(visual, { speed: '0', units: 'KM/H', arrowVisible: true });

  const viewportResults = [];
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto(`${baseUrl}/21%20-%20Geolocation/index-START.html`);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('Tab');
    const focus = await page.locator('.skip-link').evaluate((link) => {
      const rect = link.getBoundingClientRect();
      const style = getComputedStyle(link);
      return {
        active: document.activeElement === link,
        inViewport: rect.top >= 0 && rect.bottom <= innerHeight,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        transform: style.transform,
      };
    });
    assert.equal(focus.active, true);
    assert.equal(focus.inViewport, true);
    assert.equal(focus.outlineStyle, 'solid');
    assert.equal(focus.outlineWidth, '3px');
    assert.equal(focus.transform, 'matrix(1, 0, 0, 1, 0, 0)');
    const focusScreenshot = await screenshot(`keyboard-focus-${viewport.width}`);
    await page.keyboard.press('Enter');
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      'geolocation-status',
      'The skip link moves focus to the geolocation status',
    );
    viewportResults.push({ viewport, focus, screenshot: focusScreenshot });
  }

  return {
    inputs: { reducedMotion: 'reduce', viewports: viewportResults.map(({ viewport }) => viewport) },
    expected: {
      baseline: 'The compass transitions in normal mode.',
      reducedMotion: 'The compass transition is disabled while speed and units remain visible.',
      keyboard: 'The skip link has a visible 3px focus indicator at mobile and desktop widths.',
    },
    actual: { baseline, visual, viewportResults },
  };
});
