import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.cwd());
const html = await readFile(resolve(root, '11 - Custom Video Player/index.html'), 'utf8');
const css = await readFile(resolve(root, '11 - Custom Video Player/style.css'), 'utf8');
const script = await readFile(resolve(root, '11 - Custom Video Player/scripts.js'), 'utf8');
const files = new Map([['/index.html', html], ['/style.css', css], ['/scripts.js', script]]);
let server, browser;
const errors = [];
try {
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    const body = files.get(path);
    if (body === undefined) { res.writeHead(404); res.end('Not found'); return; }
    res.setHeader('content-type', path.endsWith('.css') ? 'text/css' : path.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8');
    res.end(body);
  });
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  const video = page.locator('video');
  await video.evaluate(element => {
    let paused = true;
    Object.defineProperty(element, 'paused', { configurable: true, get: () => paused });
    element.play = () => { paused = false; element.dispatchEvent(new Event('play')); return Promise.resolve(); };
    element.pause = () => { paused = true; element.dispatchEvent(new Event('pause')); };
    Object.defineProperty(element, 'duration', { configurable: true, value: 120 });
    Object.defineProperty(element, 'currentTime', { configurable: true, writable: true, value: 0 });
  });
  await page.addScriptTag({ content: script });
  await page.addScriptTag({ content: script });
  const toggle = page.locator('.toggle');
  const skip = page.locator('[data-skip="25"]');
  const volume = page.locator('input[name="volume"]');
  const initial = await page.evaluate(() => ({
    scripts: document.querySelectorAll('script[src="scripts.js"]').length,
    buttons: document.querySelectorAll('button').length,
    sliders: document.querySelectorAll('input[type="range"]').length
  }));
  assert.deepEqual(initial, { scripts: 1, buttons: 3, sliders: 2 }, 'one page initialization creates the original controls');
  await toggle.click();
  assert.equal(await toggle.textContent(), '❚ ❚', 'play event updates the visible control label');
  await toggle.click();
  assert.equal(await toggle.textContent(), '►', 'pause event restores the visible control label');
  await skip.click();
  assert.equal(await video.evaluate(element => element.currentTime), 25, 'one skip click advances exactly 25 seconds even after a second initialization attempt');
  await volume.evaluate(element => {
    element.value = '0.4';
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.equal(await video.evaluate(element => element.volume), 0.4, 'range interaction updates volume');
  const final = await page.evaluate(() => ({
    scripts: document.querySelectorAll('script[src="scripts.js"]').length,
    buttons: document.querySelectorAll('button').length,
    sliders: document.querySelectorAll('input[type="range"]').length
  }));
  assert.deepEqual(final, initial, 'repeated initialization does not create duplicate script tags or DOM nodes');
  assert.deepEqual(errors, [], 'no unexpected page errors');
  console.log(JSON.stringify({ task: 'R57-T044', result: 'PASS', before: initial, after: final, checks: 7 }, null, 2));
  await context.close();
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(ok => server.close(ok));
}
