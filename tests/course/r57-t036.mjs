import assert from 'node:assert/strict';
import { runBrowserCheck } from './browser-support.mjs';

await runBrowserCheck('R57-T036', async ({ page, baseUrl, screenshot }) => {
  await page.goto(`${baseUrl}/12%20-%20Key%20Sequence%20Detection/index-START.html`);
  const starter = await page.evaluate(() => ({
    title: document.title,
    bodyText: document.body.innerText,
    scripts: [...document.scripts]
      .filter((script) => script.src)
      .map((script) => new URL(script.src).pathname),
  }));
  assert.equal(starter.title, 'Key Detection');
  assert.equal(starter.bodyText, '');
  assert.ok(starter.scripts.some((script) => script.endsWith('/cornify.js')));
  const starterScreenshot = await screenshot('starter-page');

  await page.route('https://www.cornify.com/**', (route) => route.abort());
  await page.goto(`${baseUrl}/12%20-%20Key%20Sequence%20Detection/index-FINISHED.html`);
  await page.evaluate(() => {
    window.__cornifyEvents = 0;
    document.addEventListener('cornify', () => window.__cornifyEvents++);
  });
  await page.keyboard.type('wesbos');

  const interaction = await page.evaluate(() => ({
    keys: 'wesbos',
    eventCount: window.__cornifyEvents,
    unicornCount: document.querySelectorAll('.__cornify_unicorn').length,
  }));
  assert.equal(interaction.eventCount, 1, 'The full secret sequence dispatches one cornify event');
  assert.equal(interaction.unicornCount, 1, 'The full secret sequence adds one unicorn');
  const interactionScreenshot = await screenshot('secret-sequence-result');

  return {
    inputs: { secretSequence: 'wesbos' },
    expected: {
      starter: 'The START page has no rendered text and links cornify.js.',
      interaction: 'One cornify event and one unicorn are added after the complete sequence.',
    },
    actual: { starter, interaction, screenshots: [starterScreenshot, interactionScreenshot] },
  };
});
