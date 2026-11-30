import assert from 'node:assert/strict';
import { saveEvidence, withBrowserTest } from './browser-harness.mjs';

const pagePath = '/09 - Dev Tools Domination/index-START.html';

function isGreenAndLarge(style) {
  return style.color === 'rgb(186, 218, 85)' && style.fontSize === '50px';
}

await withBrowserTest(async ({ browser, baseUrl, openPage, openHtml }) => {
  const response = await fetch(new URL(pagePath, baseUrl));
  assert.equal(response.status, 200);
  const source = await response.text();
  assert.equal(source.match(/onClick="makeGreen\(\)"/g)?.length, 1);

  const page = await openPage(pagePath, { viewport: { width: 1280, height: 800 } });
  const paragraph = page.locator('p');
  const baselineStyle = await paragraph.evaluate((element) => ({
    color: getComputedStyle(element).color,
    fontSize: getComputedStyle(element).fontSize,
  }));
  await paragraph.click();
  const correctStyle = await paragraph.evaluate((element) => ({
    color: getComputedStyle(element).color,
    fontSize: getComputedStyle(element).fontSize,
  }));
  assert.equal(isGreenAndLarge(correctStyle), true);

  const mutatedFixture = source.replace('onClick="makeGreen()"', '');
  assert.notEqual(mutatedFixture, source, 'The fixture mutation must remove the event binding');

  const fixturePage = await openHtml(mutatedFixture, { viewport: { width: 1280, height: 800 } });
  const fixtureParagraph = fixturePage.locator('p');
  await fixtureParagraph.click();
  const mutatedStyle = await fixtureParagraph.evaluate((element) => ({
    color: getComputedStyle(element).color,
    fontSize: getComputedStyle(element).fontSize,
  }));
  assert.equal(
    isGreenAndLarge(mutatedStyle),
    false,
    'Removing the click binding must fail the visible behavior check',
  );
  assert.deepEqual(mutatedStyle, baselineStyle);

  await saveEvidence('R57-T039', {
    baseline: {
      behavior: 'Clicking ×BREAK×DOWN× changes the paragraph color to #BADA55 and font size to 50px.',
      source: '09 - Dev Tools Domination/index-START.html before this change',
      initialStyle: baselineStyle,
    },
    inputs: {
      action: 'Click the visible paragraph once.',
      temporaryMutation: 'Remove onClick="makeGreen()" from an in-memory HTML fixture.',
    },
    expected: {
      correctPage: { color: 'rgb(186, 218, 85)', fontSize: '50px' },
      mutatedFixtureMustNotMatchCorrectStyle: true,
    },
    actual: {
      correctPageStyle: correctStyle,
      correctPagePassed: isGreenAndLarge(correctStyle),
      mutatedFixtureStyle: mutatedStyle,
      mutatedFixturePassed: isGreenAndLarge(mutatedStyle),
    },
  }, browser.version());
});

console.log('R57-T039 passed: the correct click behavior passed and the broken-binding fixture was detected.');
