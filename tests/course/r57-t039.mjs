import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runBrowserCheck, repositoryRoot } from './browser-support.mjs';

await runBrowserCheck('R57-T039', async ({ page, baseUrl, screenshot, newPage }) => {
  await page.goto(`${baseUrl}/09%20-%20Dev%20Tools%20Domination/index-START.html`);
  const paragraph = page.locator('p');
  const baseline = await paragraph.evaluate((element) => ({
    text: element.textContent,
    color: getComputedStyle(element).color,
    fontSize: getComputedStyle(element).fontSize,
  }));
  assert.equal(baseline.text, '×BREAK×DOWN×');
  await paragraph.click();
  const expectedStyle = await paragraph.evaluate((element) => ({
    color: getComputedStyle(element).color,
    fontSize: getComputedStyle(element).fontSize,
  }));
  assert.deepEqual(expectedStyle, { color: 'rgb(186, 218, 85)', fontSize: '50px' });
  const correctScreenshot = await screenshot('correct-click-behavior');

  const startFile = `${repositoryRoot}/09 - Dev Tools Domination/index-START.html`;
  const source = await readFile(startFile, 'utf8');
  const originalRule = "p.style.color = '#BADA55';";
  assert.equal(source.split(originalRule).length - 1, 1, 'The deliberate mutation has one precise target');
  const mutatedFixture = source.replace(originalRule, "p.style.color = 'red';");
  const mutatedPage = await newPage();
  await mutatedPage.setContent(mutatedFixture);
  await mutatedPage.locator('p').click();
  const mutatedStyle = await mutatedPage.locator('p').evaluate((element) => ({
    color: getComputedStyle(element).color,
    fontSize: getComputedStyle(element).fontSize,
  }));
  assert.deepEqual(mutatedStyle, { color: 'rgb(255, 0, 0)', fontSize: '50px' });
  assert.notDeepEqual(
    mutatedStyle,
    expectedStyle,
    'The regression assertion distinguishes the correct page from the deliberate style mutation',
  );
  const mutationScreenshot = await screenshot('deliberately-mutated-fixture', mutatedPage);

  return {
    inputs: { interaction: 'click ×BREAK×DOWN×', mutation: "change the green color rule to 'red'" },
    expected: {
      correct: { color: 'rgb(186, 218, 85)', fontSize: '50px' },
      mutatedFixture: 'The color differs from the correct state while the 50px font rule remains.',
    },
    actual: { baseline, correct: expectedStyle, mutatedFixture: mutatedStyle,
      screenshots: [correctScreenshot, mutationScreenshot] },
  };
});
