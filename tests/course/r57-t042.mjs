import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const source = await readFile(resolve(root, '04 - Array Cardio Day 1/index-START.html'), 'utf8');
const files = new Map([['/index.html', source]]);
let server, browser;
const errors = [];
try {
  server = createServer((req, res) => {
    const body = files.get(new URL(req.url, 'http://localhost').pathname);
    if (body === undefined) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body);
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  const base = 'http://127.0.0.1:' + server.address().port;
  const results = [];
  for (const viewport of [{ width: 360, height: 800 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    await page.goto(base + '/index.html');
    const measurement = await page.evaluate(() => ({
      viewport: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      contentText: document.body.innerText.trim(),
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth
    }));
    assert.equal(measurement.horizontalOverflow, false, 'static content does not overflow horizontally at ' + viewport.width);
    assert.match(measurement.contentText, /Psst: have a look at the JavaScript Console/);
    assert.equal(await page.locator('script').count(), 1, 'single original lesson script remains');
    results.push({ viewport: viewport.width, ...measurement });
  }
  assert.deepEqual(errors, [], 'no unexpected page errors');
  console.log(JSON.stringify({ task: 'R57-T042', result: 'PASS', viewports: results }, null, 2));
  await context.close();
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(ok => server.close(ok));
}
