import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T046');
const pagePath = '/22 - Follow Along Link Highlighter/index-START.html';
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
  const address = server.address();
  const baseUrl = 'http://' + host + ':' + address.port;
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
  task: 'R57-T046',
  baseline: 'The base START page had an empty script: hovering a link did not create or move the highlight.',
  inputs: {
    supported: 'Hover and focus the first link in the page body.',
    unsupported: 'Remove Element.prototype.getBoundingClientRect before the page script runs.'
  },
  expected: {
    supported: 'A highlight is positioned to the hovered link using its rendered dimensions.',
    unsupported: 'A visible fallback explains that highlighting is unavailable while links stay usable.',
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

  const supportedErrors = [];
  const supportedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    const page = await openPage(supportedContext, server.baseUrl, supportedErrors);
    assert.equal(await page.locator('.feature-status').isVisible(), false, 'fallback status should stay hidden when supported');

    const anchor = page.locator('.wrapper a').first();
    const targetRect = await anchor.boundingBox();
    await anchor.hover();
    const actual = await page.locator('.highlight').evaluate(element => ({
      width: Number.parseFloat(element.style.width),
      height: Number.parseFloat(element.style.height),
      transform: element.style.transform,
      display: getComputedStyle(element).display
    }));
    assert.ok(targetRect, 'target link should have a rendered box');
    assert.ok(Math.abs(actual.width - targetRect.width) < 0.01, 'highlight width should match the hovered link');
    assert.ok(Math.abs(actual.height - targetRect.height) < 0.01, 'highlight height should match the hovered link');
    assert.match(actual.transform, /^translate\(/, 'highlight should use the measured page position');
    assert.equal(actual.display, 'block', 'highlight should render as a block');

    const secondAnchor = page.locator('.wrapper a').nth(1);
    const secondRect = await secondAnchor.boundingBox();
    await secondAnchor.focus();
    const actualAfterFocus = await page.locator('.highlight').evaluate(element => ({
      width: Number.parseFloat(element.style.width),
      height: Number.parseFloat(element.style.height),
      transform: element.style.transform
    }));
    assert.ok(secondRect, 'second link should have a rendered box');
    assert.ok(Math.abs(actualAfterFocus.width - secondRect.width) < 0.01, 'highlight width should match focused link');
    assert.ok(Math.abs(actualAfterFocus.height - secondRect.height) < 0.01, 'highlight height should match focused link');
    assert.notEqual(actualAfterFocus.transform, actual.transform, 'highlight should move when another link receives focus');

    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({ path: resolve(evidenceDir, 'supported.png') });
    results.actualSupported = {
      ...actual,
      focusedSecondLink: actualAfterFocus
    };
  } finally {
    await supportedContext.close();
  }
  assert.deepEqual(supportedErrors, [], 'supported page should not throw unexpected errors');

  const unsupportedErrors = [];
  const unsupportedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await unsupportedContext.addInitScript(() => {
      Object.defineProperty(Element.prototype, 'getBoundingClientRect', {
        configurable: true,
        value: undefined
      });
    });
    const page = await openPage(unsupportedContext, server.baseUrl, unsupportedErrors);
    await page.locator('.wrapper a').first().focus();
    const unsupportedState = await page.evaluate(() => ({
      hidden: document.querySelector('.feature-status').hidden,
      fallbackText: document.querySelector('.feature-status').textContent,
      highlightCount: document.querySelectorAll('.highlight').length,
      linkCount: document.querySelectorAll('.wrapper a').length,
      focusedText: document.activeElement?.textContent || ''
    }));
    const fallbackText = unsupportedState.fallbackText;
    assert.equal(await page.locator('.feature-status').isVisible(), true, 'fallback status should be visible');
    assert.equal(unsupportedState.hidden, false, 'fallback status should not be hidden');
    assert.match(fallbackText, /does not support link highlighting/i);
    assert.equal(unsupportedState.highlightCount, 0, 'unsupported path should not create a fake highlight');
    assert.ok(unsupportedState.linkCount > 0, 'content links should remain in the document');
    assert.equal(unsupportedState.focusedText, 'consectetur', 'links should stay keyboard-focusable when unsupported');

    await mkdir(evidenceDir, { recursive: true });
    await page.screenshot({ path: resolve(evidenceDir, 'unsupported.png') });
    results.actualUnsupported = {
      fallbackText,
      highlightCount: unsupportedState.highlightCount,
      linkCount: unsupportedState.linkCount,
      focusedText: unsupportedState.focusedText
    };
  } finally {
    await unsupportedContext.close();
  }
  assert.deepEqual(unsupportedErrors, [], 'unsupported page should not throw unexpected errors');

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
