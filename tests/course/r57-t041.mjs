import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const html = await readFile(resolve(root, '29 - Countdown Timer/index.html'), 'utf8');
const css = await readFile(resolve(root, '29 - Countdown Timer/style.css'), 'utf8');
const js = await readFile(resolve(root, '29 - Countdown Timer/scripts-START.js'), 'utf8');
const files = new Map([
  ['/29/index.html', html],
  ['/29/style.css', css],
  ['/29/scripts-START.js', js]
]);
let server, browser, context;
const errors = [];
try {
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const body = files.get(path);
    if (body === undefined) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'content-type': path.endsWith('.css') ? 'text/css' : path.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' });
    res.end(body);
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  browser = await chromium.launch({ headless: true });
  context = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://**/*', route => route.abort());
  await page.goto('http://127.0.0.1:' + server.address().port + '/29/index.html');
  const firstButton = page.getByRole('button', { name: '20 Secs' });
  const secondButton = page.getByRole('button', { name: 'Work 5' });
  const minutes = page.getByRole('spinbutton', { name: 'Minutes' });

  await page.keyboard.press('Tab');
  assert.equal(await firstButton.evaluate(el => el === document.activeElement), true, 'Tab reaches the first timer control');
  const focus = await firstButton.evaluate(el => ({
    visible: el.matches(':focus-visible'),
    outlineStyle: getComputedStyle(el).outlineStyle,
    outlineWidth: getComputedStyle(el).outlineWidth
  }));
  assert.equal(focus.visible, true, 'keyboard focus is exposed through :focus-visible');
  assert.equal(focus.outlineStyle, 'solid', 'keyboard focus has a visible outline');
  assert.equal(focus.outlineWidth, '3px', 'keyboard focus outline has sufficient thickness');

  await page.keyboard.press('Space');
  assert.equal(await page.locator('.display__time-left').textContent(), '0:20', 'Space activates the focused timer button');
  await page.keyboard.press('Tab');
  assert.equal(await secondButton.evaluate(el => el === document.activeElement), true, 'Tab continues in natural DOM order');

  await minutes.focus();
  await minutes.fill('1');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.display__time-left').textContent(), '1:00', 'Enter submits the custom timer form');
  assert.match(await page.locator('.display__end-time').textContent(), /^Be Back At \d{1,2}:\d{2}$/);
  await page.waitForTimeout(1100);
  assert.equal(await page.locator('.display__time-left').textContent(), '0:59', 'countdown updates after one second');
  assert.equal(await page.title(), '0:59', 'document title tracks remaining time');
  assert.deepEqual(errors, [], 'no unexpected page errors');
  console.log(JSON.stringify({ task: 'R57-T041', result: 'PASS', focus, checks: 8 }, null, 2));
} finally {
  if (context) await context.close();
  if (browser) await browser.close();
  if (server) await new Promise(ok => server.close(ok));
}
