import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const WORK_DIR = path.join(REPO_ROOT, 'work', 'R57-T034');
const TARGET_RELATIVE_PATH = '10 - Hold Shift and Check Checkboxes/index-START.html';

const isBaselineMode = process.argv.includes('--baseline');

const LOCKED_FIXTURE = {
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  locale: 'en-US',
  timezoneId: 'UTC',
  reducedMotion: 'reduce',
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
        const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
        const filePath = path.join(rootDir, safePath === '/' ? 'index-START.html' : safePath);

        const stat = await fs.stat(filePath).catch(() => null);
        if (!stat || !stat.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const data = await fs.readFile(filePath);
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': data.length,
        });
        res.end(data);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(err.message);
      }
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

async function waitForServerReady(url, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Server did not become ready at ${url} within ${timeoutMs}ms`);
}

function getToolVersions(browser) {
  let playwrightVersion = 'unknown';
  let npmVersion = 'unknown';
  try {
    playwrightVersion = execSync('node -e "console.log(require(\'playwright/package.json\').version)"', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    }).trim();
  } catch {
    // ignore
  }
  try {
    npmVersion = execSync('npm -v', { encoding: 'utf8' }).trim();
  } catch {
    // ignore
  }
  return {
    node: process.version,
    npm: npmVersion,
    playwright: playwrightVersion,
    chromium: browser ? browser.version() : 'unknown',
    platform: `${process.platform} ${process.arch}`,
    recordedAt: new Date().toISOString(),
  };
}

async function runInFreshContext(browser, targetUrl, baseUrl, label) {
  const context = await browser.newContext(LOCKED_FIXTURE);
  const pageErrors = [];
  const consoleErrors = [];
  const stubbedExternalRequests = [];
  const unexpectedExternalRequests = [];

  try {
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    // Replace all external requests with deterministic local fixtures
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(baseUrl)) {
        return route.continue();
      }
      if (url.startsWith('https://fav.farm/')) {
        stubbedExternalRequests.push(url);
        return route.fulfill({ status: 204, body: '' });
      }
      unexpectedExternalRequests.push(url);
      return route.abort('blockedbyclient');
    });

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({
      content: '*, *::before, *::after { transition: none !important; animation: none !important; }',
    });

    const checkboxes = page.locator('.inbox input[type="checkbox"]');
    const count = await checkboxes.count();

    const readState = () =>
      page.evaluate(() => {
        const items = Array.from(document.querySelectorAll('.inbox .item'));
        const inbox = document.querySelector('.inbox');
        const inboxRect = inbox ? inbox.getBoundingClientRect() : null;
        return {
          checkboxCount: items.length,
          checked: items.map((item) => item.querySelector('input[type="checkbox"]').checked),
          lineThrough: items.map((item) => {
            const p = item.querySelector('p');
            return getComputedStyle(p).textDecorationLine.includes('line-through');
          }),
          inboxWidth: inboxRect ? Math.round(inboxRect.width) : null,
        };
      });

    const initial = await readState();

    await checkboxes.nth(1).click();
    const afterFirstClick = await readState();

    await checkboxes.nth(5).click({ modifiers: ['Shift'] });
    const afterShiftDown = await readState();

    await checkboxes.nth(7).click();
    await checkboxes.nth(6).click({ modifiers: ['Shift'] });
    const afterShiftUp = await readState();

    return {
      contextLabel: label,
      checkboxCount: count,
      initial,
      afterFirstClick,
      afterShiftDown,
      afterShiftUp,
      stubbedExternalRequests,
      unexpectedExternalRequests,
      pageErrors,
      consoleErrors,
    };
  } finally {
    await context.close();
  }
}

async function runCheck() {
  await fs.mkdir(WORK_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer(REPO_ROOT);
  const targetUrl = `${baseUrl}/${encodeURI(TARGET_RELATIVE_PATH)}`;

  let browser;
  try {
    await waitForServerReady(targetUrl);
    browser = await chromium.launch({ headless: true });

    const contextA = await runInFreshContext(browser, targetUrl, baseUrl, 'context-A');
    const contextB = await runInFreshContext(browser, targetUrl, baseUrl, 'context-B');

    const result = {
      mode: isBaselineMode ? 'baseline' : 'changed',
      target: TARGET_RELATIVE_PATH,
      lockedFixture: LOCKED_FIXTURE,
      contextA,
      contextB,
    };

    const outFile = isBaselineMode ? 'baseline-results.json' : 'changed-results.json';
    await fs.writeFile(path.join(WORK_DIR, outFile), JSON.stringify(result, null, 2) + '\n', 'utf8');
    await fs.writeFile(
      path.join(WORK_DIR, 'tool-versions.json'),
      JSON.stringify(getToolVersions(browser), null, 2) + '\n',
      'utf8'
    );

    if (!isBaselineMode) {
      for (const ctx of [contextA, contextB]) {
        assert.equal(ctx.pageErrors.length, 0, `${ctx.contextLabel} page errors: ${ctx.pageErrors.join('; ')}`);
        assert.equal(ctx.consoleErrors.length, 0, `${ctx.contextLabel} console errors: ${ctx.consoleErrors.join('; ')}`);
        assert.equal(
          ctx.unexpectedExternalRequests.length,
          0,
          `${ctx.contextLabel} made unexpected external requests: ${ctx.unexpectedExternalRequests.join(', ')}`
        );
        assert.equal(ctx.checkboxCount, 9, `${ctx.contextLabel} expected 9 checkboxes`);
        assert.deepEqual(
          ctx.afterFirstClick.checked,
          [false, true, false, false, false, false, false, false, false],
          `${ctx.contextLabel} single click mismatch`
        );
        assert.deepEqual(
          ctx.afterShiftDown.checked,
          [false, true, true, true, true, true, false, false, false],
          `${ctx.contextLabel} shift-click downward range mismatch`
        );
        assert.deepEqual(
          ctx.afterShiftDown.lineThrough,
          [false, true, true, true, true, true, false, false, false],
          `${ctx.contextLabel} line-through style mismatch`
        );
        assert.deepEqual(
          ctx.afterShiftUp.checked,
          [false, true, true, true, true, true, true, true, false],
          `${ctx.contextLabel} shift-click upward range mismatch`
        );
      }

      assert.deepEqual(
        {
          initial: contextA.initial,
          afterFirstClick: contextA.afterFirstClick,
          afterShiftDown: contextA.afterShiftDown,
          afterShiftUp: contextA.afterShiftUp,
        },
        {
          initial: contextB.initial,
          afterFirstClick: contextB.afterFirstClick,
          afterShiftDown: contextB.afterShiftDown,
          afterShiftUp: contextB.afterShiftUp,
        },
        'Two fresh browser contexts must produce identical DOM state'
      );
    }

    console.log(`All Playwright assertions passed for R57-T034 (${isBaselineMode ? 'baseline' : 'changed'}).`);
  } finally {
    if (browser) {
      await browser.close();
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

runCheck().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
