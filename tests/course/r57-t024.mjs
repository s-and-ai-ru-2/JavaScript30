import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = resolve(__dirname, '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T024');
const pagePath = '/25 - Event Capture, Propagation, Bubbling and Once/index-START.html';
const host = '127.0.0.1';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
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

const results = {
  task: 'R57-T024',
  baseline: 'The START page had an empty script with no button and no event handlers; ungarded repeated initialization would duplicate event listeners.',
  expected: {
    repeatInitialization: 'Re-evaluating or calling initEventCapture() a second time is guarded: listeners and DOM nodes are not duplicated.',
    eventBubbling: 'Clicking .three bubbles through .three, .two, .one in sequence exactly once.',
    onceBehavior: 'Subsequent clicks do not re-trigger { once: true } listeners.',
    keyboardInteraction: 'Interactive elements (.one, .two, .three, button) receive focus via Tab with visible outlines.',
    pageErrors: []
  }
};

let server;
let browser;

try {
  server = await startServer();
  browser = await chromium.launch({ headless: true });

  const pkgJson = JSON.parse(await readFile(resolve(projectRoot, 'node_modules/playwright/package.json'), 'utf8'));
  results.toolVersions = {
    node: process.version,
    playwright: pkgJson.version,
    chromium: browser.version()
  };

  const pageErrors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

  try {
    const page = await context.newPage();
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.route('**/*', route => {
      const reqUrl = new URL(route.request().url());
      return reqUrl.origin === server.baseUrl ? route.continue() : route.abort();
    });

    await page.goto(server.baseUrl + encodeURI(pagePath), { waitUntil: 'domcontentloaded' });

    // 1. Initial State Assertions
    const initialDOM = await page.evaluate(() => ({
      divsCount: document.querySelectorAll('.one, .two, .three').length,
      buttonCount: document.querySelectorAll('button').length,
      initialized: document.body.dataset.initialized
    }));
    assert.equal(initialDOM.divsCount, 3, 'Must have 3 nested divs');
    assert.equal(initialDOM.buttonCount, 1, 'Must have 1 button');
    assert.equal(initialDOM.initialized, 'true', 'Page body must be marked initialized');

    // 2. Keyboard Traversal & Visible Focus (before clicks, from document start)
    await page.keyboard.press('Tab');
    const activeOne = await page.evaluate(() => ({
      class: document.activeElement?.className,
      isFocusVisible: document.activeElement?.matches(':focus-visible'),
      outlineStyle: getComputedStyle(document.activeElement).outlineStyle
    }));
    assert.equal(activeOne.class, 'one', 'Tab focuses div.one');
    assert.equal(activeOne.isFocusVisible, true, 'div.one matches :focus-visible');
    assert.equal(activeOne.outlineStyle, 'solid', 'Outline style is solid');

    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'two', 'Tab reaches div.two');

    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'three', 'Tab reaches div.three');

    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'BUTTON', 'Tab reaches button');

    // 3. Repeat Initialization Idempotency Test
    // Call initEventCapture() a second time and verify it is safely guarded
    const repeatInitResult = await page.evaluate(() => {
      const secondInit = window.initEventCapture();
      return {
        secondInit,
        divsCount: document.querySelectorAll('.one, .two, .three').length,
        buttonCount: document.querySelectorAll('button').length
      };
    });
    assert.equal(repeatInitResult.secondInit, false, 'Second initialization call must be guarded and return false');
    assert.equal(repeatInitResult.divsCount, 3, 'Div count must not duplicate on repeat init');
    assert.equal(repeatInitResult.buttonCount, 1, 'Button count must not duplicate on repeat init');

    // 4. Event Bubbling Test (Click .three)
    // Even after repeat initialization, clicking .three should bubble exactly once through three -> two -> one
    await page.click('.three');
    const logsAfterFirstClick = await page.evaluate(() => {
      return {
        windowLogs: [...window.__eventLogs],
        domLogItems: Array.from(document.querySelectorAll('#event-log li')).map(li => li.textContent)
      };
    });
    assert.deepEqual(logsAfterFirstClick.windowLogs, ['three', 'two', 'one'], 'Events must bubble in order: three, two, one');
    assert.deepEqual(logsAfterFirstClick.domLogItems, ['three', 'two', 'one'], 'DOM log items must match bubbling order');

    // 5. Once Listener Test: Subsequent Click on .three
    // Because listeners were registered with { once: true }, a second click must NOT duplicate logs
    await page.click('.three');
    const logsAfterSecondClick = await page.evaluate(() => window.__eventLogs.length);
    assert.equal(logsAfterSecondClick, 3, 'Subsequent clicks on .three must not trigger { once: true } listeners');

    // 6. Button Once Listener & Repeat Init
    await page.evaluate(() => window.initEventCapture()); // third init attempt
    await page.click('button');
    const buttonLog = await page.evaluate(() => window.__eventLogs);
    assert.equal(buttonLog[buttonLog.length - 1], 'Click!!!', 'Button click must be recorded');

    await page.click('button');
    const buttonSecondClickLength = await page.evaluate(() => window.__eventLogs.length);
    assert.equal(buttonSecondClickLength, 4, 'Second button click must not fire because { once: true }');

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

    results.actual = {
      repeatInitializationGuarded: true,
      eventBubblingVerified: true,
      onceBehaviorVerified: true,
      domNodesStable: true,
      keyboardAccessible: true,
      pageErrors: []
    };
    results.outcome = 'passed';
  } finally {
    await context.close();
  }
} catch (error) {
  results.outcome = 'failed';
  results.error = error.message;
  process.exitCode = 1;
  throw error;
} finally {
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(resolve(evidenceDir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  if (browser) await browser.close();
  if (server) await server.close();
  console.log(JSON.stringify(results, null, 2));
}
