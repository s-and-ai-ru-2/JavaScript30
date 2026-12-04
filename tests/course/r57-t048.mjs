import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T048');
const pagePath = '/tests/fixtures/r57-t048-text-rendering.html';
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

const results = {
  task: 'R57-T048',
  baseline: 'The assigned Video Speed Controller START page has no text input, so the isolated companion fixture avoids changing unrelated video markup.',
  input: '<img src=x onerror="window.fixtureHandlerRan=true"> See https://github.com/s-and-ai-ru-2/JavaScript30/issues/x',
  expected: {
    renderedText: 'The exact input string appears as text.',
    injectedImageCount: 0,
    handlerRan: false,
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
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  try {
    await context.addInitScript(() => {
      window.fixtureHandlerRan = false;
    });
    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.route('**/*', route => {
      const requestUrl = new URL(route.request().url());
      return requestUrl.origin === server.baseUrl ? route.continue() : route.abort();
    });
    await page.goto(server.baseUrl + encodeURI(pagePath), { waitUntil: 'load' });
    await page.locator('#fixture-text').fill(results.input);

    const actual = await page.evaluate(() => ({
      inputValue: document.querySelector('#fixture-text').value,
      outputText: document.querySelector('#fixture-output').textContent,
      injectedImageCount: document.querySelectorAll('#fixture-output img').length,
      handlerRan: window.fixtureHandlerRan,
      outputVisible: getComputedStyle(document.querySelector('#fixture-output')).display !== 'none'
    }));
    assert.equal(actual.outputText, results.input, 'fixture string should render byte-for-byte as text');
    assert.equal(actual.injectedImageCount, 0, 'text markup should not create an image node');
    assert.equal(actual.handlerRan, false, 'text markup must not execute an event handler');
    assert.equal(actual.outputVisible, true, 'rendered fixture text should be visible');
    results.actual = actual;
  } finally {
    await context.close();
  }
  assert.deepEqual(pageErrors, [], 'fixture page should not throw unexpected errors');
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
