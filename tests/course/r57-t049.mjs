import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T049');
const pagePath = '/15 - LocalStorage/index-START.html';
const host = '127.0.0.1';
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpeg': 'image/jpeg'
};

async function startServer() {
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://' + host).pathname;
    if (pathname === '/__health') {
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('ready');
      return;
    }
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      response.writeHead(400);
      response.end('invalid path');
      return;
    }
    const filePath = resolve(projectRoot, decodedPath.replace(/^\/+/, ''));
    if (filePath !== projectRoot && !filePath.startsWith(projectRoot + sep)) {
      response.writeHead(403);
      response.end('forbidden');
      return;
    }
    try {
      const contents = await readFile(filePath);
      response.writeHead(200, {
        'content-type': mimeTypes[extname(filePath)] || 'application/octet-stream'
      });
      response.end(contents);
    } catch {
      response.writeHead(404);
      response.end('not found');
    }
  });
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, host, resolveListen);
  });
  const baseUrl = 'http://' + host + ':' + server.address().port;
  const readiness = await fetch(baseUrl + '/__health');
  assert.equal(readiness.status, 200, 'local server readiness endpoint should respond');
  return {
    baseUrl,
    close: () => new Promise(resolveClose => server.close(resolveClose))
  };
}

async function openPage(context, baseUrl, pageErrors) {
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/*', route => {
    const requestUrl = new URL(route.request().url());
    return requestUrl.origin === baseUrl ? route.continue() : route.abort();
  });
  await page.goto(baseUrl + encodeURI(pagePath), { waitUntil: 'load' });
  return page;
}

const results = {
  task: 'R57-T049',
  baseline: 'The assigned LocalStorage START page is static and has no animation, but the form inputs suppress their outline without replacement.',
  expected: {
    reducedMotion: 'All form controls remain visible and usable; the page has no running animations.',
    keyboardFocus: 'Both form inputs show a solid 3px outline after keyboard navigation at both widths.',
    pageErrors: []
  },
  viewports: [
    { width: 1280, height: 900 },
    { width: 375, height: 812 }
  ]
};

let server;
let browser;
try {
  server = await startServer();
  browser = await chromium.launch({ headless: true });
  const playwrightVersion = require('playwright/package.json').version;
  results.toolVersions = {
    node: process.version,
    playwright: playwrightVersion,
    chromium: browser.version()
  };
  results.actual = [];

  for (const viewport of results.viewports) {
    const pageErrors = [];
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    try {
      const page = await openPage(context, server.baseUrl, pageErrors);
      assert.equal(await page.locator('.add-items').isVisible(), true);
      assert.equal(await page.locator('input[name="item"]').isVisible(), true);
      assert.equal(await page.locator('input[type="submit"]').isVisible(), true);
      await page.keyboard.press('Tab');
      const itemFocus = await page.locator('input[name="item"]').evaluate(element => ({
        focused: document.activeElement === element,
        outlineStyle: getComputedStyle(element).outlineStyle,
        outlineWidth: getComputedStyle(element).outlineWidth,
        outlineColor: getComputedStyle(element).outlineColor
      }));
      assert.equal(itemFocus.focused, true, 'keyboard tab should focus the item field first');
      assert.equal(itemFocus.outlineStyle, 'solid');
      assert.equal(itemFocus.outlineWidth, '3px');

      await page.keyboard.press('Tab');
      const submitFocus = await page.locator('input[type="submit"]').evaluate(element => ({
        focused: document.activeElement === element,
        outlineStyle: getComputedStyle(element).outlineStyle,
        outlineWidth: getComputedStyle(element).outlineWidth
      }));
      assert.equal(submitFocus.focused, true, 'second tab should focus the add button');
      assert.equal(submitFocus.outlineStyle, 'solid');
      assert.equal(submitFocus.outlineWidth, '3px');

      const layout = await page.evaluate(() => ({
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationCount: document.getAnimations().length,
        pageWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth
      }));
      assert.equal(layout.reducedMotion, true);
      assert.equal(layout.animationCount, 0, 'the static page should have no running motion');
      assert.ok(layout.pageWidth <= layout.viewportWidth, 'controls should not force horizontal scrolling');
      assert.deepEqual(pageErrors, [], 'page should not throw unexpected errors');
      results.actual.push({ viewport, itemFocus, submitFocus, layout });
    } finally {
      await context.close();
    }
  }

  results.outcome = 'passed';
} catch (error) {
  results.outcome = 'failed';
  results.error = error.message;
  throw error;
} finally {
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(resolve(evidenceDir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  if (browser) await browser.close();
  if (server) await server.close();
  console.log(JSON.stringify(results, null, 2));
}
