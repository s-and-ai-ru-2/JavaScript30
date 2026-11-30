import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const html = await readFile(resolve(root, '13 - Slide in on Scroll/index-START.html'), 'utf8');
let server, browser;
const errors = [];
try {
  server = createServer((req, res) => {
    if (new URL(req.url, 'http://localhost').pathname !== '/index.html') { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.route('http://unsplash.it/**', route => route.fulfill({
    status: 404,
    contentType: 'text/plain',
    body: 'Deterministic missing-image fixture'
  }));
  await page.route('https://**/*', route => route.abort());
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  const images = page.locator('img.slide-in');
  assert.equal(await images.count(), 5, 'all lesson image examples are present');
  const first = images.first();
  await first.evaluate(img => new Promise(resolveEvent => {
    if (img.complete && img.naturalWidth === 0) return resolveEvent();
    img.addEventListener('error', resolveEvent, { once: true });
  }));
  const failed = await first.evaluate(img => ({
    complete: img.complete,
    naturalWidth: img.naturalWidth,
    alt: img.getAttribute('alt'),
    heading: document.querySelector('h1')?.textContent
  }));
  assert.equal(failed.naturalWidth, 0, 'missing asset fixture is detected by the browser');
  assert.equal(failed.alt, 'Photo illustrating the slide-in scroll effect', 'broken image has meaningful alternative text');
  assert.equal(failed.heading, 'Slide in on Scroll', 'lesson context remains readable');
  const allHaveAlt = await images.evaluateAll(items => items.every(img => Boolean(img.alt.trim())));
  assert.equal(allHaveAlt, true, 'every slide image has alternative text');
  const restoredWidth = await first.evaluate(img => new Promise(resolveEvent => {
    img.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="green"/></svg>');
    img.addEventListener('load', () => resolveEvent(img.naturalWidth), { once: true });
  }));
  assert.equal(restoredWidth, 20, 'valid local image fixture restores rendering');
  assert.deepEqual(errors, [], 'no uncaught page errors');
  console.log(JSON.stringify({ task: 'R57-T043', result: 'PASS', failed, restoredWidth, checks: 6 }, null, 2));
  await context.close();
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(ok => server.close(ok));
}
