import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const html = await readFile(resolve(root, '14 - JavaScript References VS Copying/index-START.html'), 'utf8');
let server, browser;
const runs = [];
try {
  server = createServer((req, res) => {
    if (new URL(req.url, 'http://localhost').pathname !== '/index.html') { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  browser = await chromium.launch({ headless: true });
  const base = 'http://127.0.0.1:' + server.address().port;
  for (let index = 0; index < 2; index++) {
    const context = await browser.newContext({
      viewport: { width: 1024, height: 768 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      locale: 'en-US',
      timezoneId: 'UTC'
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.route('https://**/*', route => route.abort());
    await page.goto(base + '/index.html');
    await page.addStyleTag({ content: 'html, body { font-family: Arial, sans-serif !important; }' });
    const state = await page.evaluate(() => ({
      title: document.title,
      bodyText: document.body.innerText,
      players: players.slice(),
      person: { name: person.name, age: person.age },
      scriptCount: document.querySelectorAll('script').length,
      viewport: [innerWidth, innerHeight],
      font: getComputedStyle(document.body).fontFamily,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      locale: Intl.DateTimeFormat().resolvedOptions().locale
    }));
    assert.equal(state.title, 'JS Reference VS Copy');
    assert.equal(state.bodyText, '', 'starter is a console-based exercise with no visible lesson body');
    assert.deepEqual(state.players, ['Wes', 'Sarah', 'Ryan', 'Poppy']);
    assert.deepEqual(state.person, { name: 'Wes Bos', age: 80 });
    assert.equal(state.scriptCount, 1);
    assert.deepEqual(state.viewport, [1024, 768]);
    assert.match(state.font, /Arial/);
    assert.equal(state.timezone, 'UTC');
    assert.match(state.locale, /^en-US/);
    assert.deepEqual(pageErrors, []);
    runs.push(state);
    await context.close();
  }
  assert.deepEqual(runs[0], runs[1], 'two fresh contexts produce identical lesson and environment state');
  console.log(JSON.stringify({ task: 'R57-T045', result: 'PASS', runs }, null, 2));
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(ok => server.close(ok));
}
