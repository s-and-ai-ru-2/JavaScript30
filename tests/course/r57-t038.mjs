import assert from 'node:assert/strict';
import { saveEvidence, withBrowserTest } from './browser-harness.mjs';

await withBrowserTest(async ({ browser, openPage }) => {
  const widths = [320, 1280];
  const actual = [];

  for (const width of widths) {
    const page = await openPage('/21 - Geolocation/index-START.html', {
      viewport: { width, height: 800 },
      reducedMotion: 'reduce',
    });
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({
      latitude: 37.7749,
      longitude: -122.4194,
      accuracy: 10,
    });

    assert.match(await page.title(), /Geolocation/);
    assert.match(await page.locator('h1').innerText(), /Speed:/);

    const button = page.getByRole('button', { name: 'Update location' });
    assert.equal(await button.isEnabled(), true);
    await page.keyboard.press('Tab');
    assert.equal(await button.evaluate((element) => element === document.activeElement), true);

    const focusStyle = await button.evaluate((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      };
    });
    assert.equal(focusStyle.outlineStyle, 'solid');
    assert.equal(focusStyle.outlineWidth, '3px');
    assert.ok(focusStyle.rect.x >= 0 && focusStyle.rect.x + focusStyle.rect.width <= width);

    const staticLayout = await page.evaluate(() => ({
      animationName: getComputedStyle(document.querySelector('.arrow')).animationName,
      documentWidth: document.documentElement.scrollWidth,
      isReducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      speed: document.querySelector('.speed-value').textContent,
      transitionDuration: getComputedStyle(document.querySelector('.arrow')).transitionDuration,
      viewportWidth: document.documentElement.clientWidth,
    }));
    assert.equal(staticLayout.isReducedMotion, true);
    assert.equal(staticLayout.animationName, 'none');
    assert.equal(staticLayout.transitionDuration, '0s');
    assert.equal(staticLayout.documentWidth, staticLayout.viewportWidth);
    assert.equal(staticLayout.speed, '0');

    await button.click();
    await page.waitForFunction(
      () => document.querySelector('.location-status').textContent === 'Location updated.',
    );
    const speed = await page.locator('.speed-value').textContent();
    assert.equal(speed, 'Unavailable');

    actual.push({
      width,
      focusStyle,
      staticLayout,
      locationStatus: await page.locator('.location-status').textContent(),
      speed,
      buttonEnabled: await button.isEnabled(),
    });
  }

  assert.deepEqual(actual.map(({ width }) => width), widths);
  assert.ok(actual.every((result) => result.locationStatus === 'Location updated.'));
  assert.ok(actual.every((result) => result.buttonEnabled));

  await saveEvidence('R57-T038', {
    baseline: {
      behavior: 'The starter page displays a static compass and speed value of 0; it has no controls, transitions, or animations.',
      source: '21 - Geolocation/index-START.html before this change',
    },
    inputs: {
      viewportWidths: widths,
      prefersReducedMotion: 'reduce',
      geolocationStub: { latitude: 37.7749, longitude: -122.4194, accuracy: 10 },
    },
    expected: {
      reducedMotion: true,
      animationName: 'none',
      transitionDuration: '0s',
      visibleKeyboardFocus: true,
      informationAndControlUsable: true,
    },
    actual,
  }, browser.version());
});

console.log('R57-T038 passed: reduced-motion static layout and visible keyboard focus verified at 320px and 1280px.');
