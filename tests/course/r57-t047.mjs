import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T047');
const pagePath = '/03 - CSS Variables/index-START.html';
const host = '127.0.0.1';
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml'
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
  task: 'R57-T047',
  baseline: 'The base START page displayed the three controls but had no CSS variables or input/change handlers.',
  inputs: { spacing: '40', blur: '4', base: '#336699' },
  expected: {
    spacing: '--spacing is 40px and the image padding is 40px',
    blur: '--blur is 4px and the image filter is blur(4px)',
    base: '--base is #336699 and the highlighted JS text uses rgb(51, 102, 153)',
    pageErrors: []
  }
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
  const pageErrors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    const page = await openPage(context, server.baseUrl, pageErrors);
    await page.locator('#spacing').evaluate(element => {
      element.value = '40';
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.locator('#blur').evaluate(element => {
      element.value = '4';
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#base').evaluate(element => {
      element.value = '#336699';
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const actual = await page.evaluate(() => ({
      spacing: getComputedStyle(document.documentElement).getPropertyValue('--spacing').trim(),
      imagePadding: getComputedStyle(document.querySelector('img')).padding,
      blur: getComputedStyle(document.documentElement).getPropertyValue('--blur').trim(),
      imageFilter: getComputedStyle(document.querySelector('img')).filter,
      base: getComputedStyle(document.documentElement).getPropertyValue('--base').trim(),
      highlightedTextColor: getComputedStyle(document.querySelector('.hl')).color
    }));
    assert.equal(actual.spacing, '40px');
    assert.equal(actual.imagePadding, '40px');
    assert.equal(actual.blur, '4px');
    assert.equal(actual.imageFilter, 'blur(4px)');
    assert.equal(actual.base, '#336699');
    assert.equal(actual.highlightedTextColor, 'rgb(51, 102, 153)');
    results.actual = actual;
  } finally {
    await context.close();
  }
  assert.deepEqual(pageErrors, [], 'page should not throw unexpected errors');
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
