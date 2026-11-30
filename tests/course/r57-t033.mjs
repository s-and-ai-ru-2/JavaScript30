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
const WORK_DIR = path.join(REPO_ROOT, 'work', 'R57-T033');
const TARGET_RELATIVE_PATH = '22 - Follow Along Link Highlighter/index-START.html';

const isBaselineMode = process.argv.includes('--baseline');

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

async function runCheck() {
  await fs.mkdir(WORK_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer(REPO_ROOT);
  const targetUrl = `${baseUrl}/${encodeURI(TARGET_RELATIVE_PATH)}`;

  let browser;
  try {
    await waitForServerReady(targetUrl);
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageErrors = [];
    const consoleErrors = [];

    try {
      const page = await context.newPage();
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      // Block external favicon request so test never depends on network
      await page.route('https://fav.farm/**', (route) => route.fulfill({ status: 204, body: '' }));

      await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(150);

      const initialState = await page.evaluate(() => ({
        linkCount: document.querySelectorAll('a').length,
        highlightCount: document.querySelectorAll('.highlight').length,
        hasInitFn: typeof window.initFollowAlongHighlighter === 'function',
      }));

      // Hover first and second nav links
      const links = page.locator('a');
      await links.nth(0).hover();
      await page.waitForTimeout(50);
      const afterFirstHover = await page.evaluate(() => {
        const hl = document.querySelector('.highlight');
        const link = document.querySelectorAll('a')[0];
        const linkRect = link.getBoundingClientRect();
        return {
          highlightCount: document.querySelectorAll('.highlight').length,
          highlightWidth: hl ? hl.style.width : null,
          highlightHeight: hl ? hl.style.height : null,
          highlightTransform: hl ? hl.style.transform : null,
          expectedWidth: `${linkRect.width}px`,
          expectedHeight: `${linkRect.height}px`,
        };
      });

      await links.nth(2).hover();
      await page.waitForTimeout(50);
      const afterSecondHover = await page.evaluate(() => {
        const hl = document.querySelector('.highlight');
        const link = document.querySelectorAll('a')[2];
        const linkRect = link.getBoundingClientRect();
        return {
          highlightCount: document.querySelectorAll('.highlight').length,
          highlightWidth: hl ? hl.style.width : null,
          highlightHeight: hl ? hl.style.height : null,
          highlightTransform: hl ? hl.style.transform : null,
          expectedWidth: `${linkRect.width}px`,
          expectedHeight: `${linkRect.height}px`,
        };
      });

      let afterSecondInit = null;
      let afterCleanup = null;

      if (!isBaselineMode) {
        // Re-initialize a second time and verify no duplicate DOM nodes or duplicate handlers
        await page.evaluate(() => {
          const origSetInterval = window.setInterval;
          window.__timerCount = 0;
          window.setInterval = (...args) => {
            window.__timerCount += 1;
            return origSetInterval(...args);
          };

          window.__hlCleanup = window.initFollowAlongHighlighter();
        });

        await links.nth(1).hover();
        await page.waitForTimeout(50);

        afterSecondInit = await page.evaluate(() => {
          const hl = document.querySelector('.highlight');
          const link = document.querySelectorAll('a')[1];
          const linkRect = link.getBoundingClientRect();
          return {
            highlightCount: document.querySelectorAll('.highlight').length,
            timerCount: window.__timerCount,
            updatesAfterSingleHover: hl ? Number(hl.dataset.updates || '0') : null,
            highlightWidth: hl ? hl.style.width : null,
            highlightHeight: hl ? hl.style.height : null,
            highlightTransform: hl ? hl.style.transform : null,
            expectedWidth: `${linkRect.width}px`,
            expectedHeight: `${linkRect.height}px`,
          };
        });

        // Hover another link, then run cleanup and verify removal
        await links.nth(3).hover();
        await page.waitForTimeout(50);

        await page.evaluate(() => {
          if (typeof window.__hlCleanup === 'function') {
            window.__hlCleanup();
          }
        });
        await links.nth(0).hover();
        await page.waitForTimeout(50);

        afterCleanup = await page.evaluate(() => ({
          highlightCount: document.querySelectorAll('.highlight').length,
        }));
      }

      const result = {
        mode: isBaselineMode ? 'baseline' : 'changed',
        target: TARGET_RELATIVE_PATH,
        initialState,
        afterFirstHover,
        afterSecondHover,
        afterSecondInit,
        afterCleanup,
        pageErrors,
        consoleErrors,
      };

      const outFile = isBaselineMode ? 'baseline-results.json' : 'changed-results.json';
      await fs.writeFile(path.join(WORK_DIR, outFile), JSON.stringify(result, null, 2) + '\n', 'utf8');
      await fs.writeFile(
        path.join(WORK_DIR, 'tool-versions.json'),
        JSON.stringify(getToolVersions(browser), null, 2) + '\n',
        'utf8'
      );

      if (!isBaselineMode) {
        assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
        assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join('; ')}`);
        assert.equal(initialState.linkCount, 19, 'Expected 19 anchor links on the page');
        assert.equal(initialState.highlightCount, 1, 'Expected exactly 1 .highlight node after init');
        assert.equal(initialState.hasInitFn, true, 'Expected window.initFollowAlongHighlighter to exist');

        assert.equal(afterFirstHover.highlightCount, 1, 'Expected 1 .highlight after first hover');
        assert.ok(
          Math.abs(parseFloat(afterFirstHover.highlightWidth) - parseFloat(afterFirstHover.expectedWidth)) < 0.01,
          `Highlight width must match link 0 (${afterFirstHover.highlightWidth} vs ${afterFirstHover.expectedWidth})`
        );
        assert.ok(
          Math.abs(parseFloat(afterFirstHover.highlightHeight) - parseFloat(afterFirstHover.expectedHeight)) < 0.01,
          `Highlight height must match link 0 (${afterFirstHover.highlightHeight} vs ${afterFirstHover.expectedHeight})`
        );

        assert.equal(afterSecondHover.highlightCount, 1, 'Expected 1 .highlight after second hover');
        assert.ok(
          Math.abs(parseFloat(afterSecondHover.highlightWidth) - parseFloat(afterSecondHover.expectedWidth)) < 0.01,
          `Highlight width must match link 2 (${afterSecondHover.highlightWidth} vs ${afterSecondHover.expectedWidth})`
        );
        assert.ok(
          Math.abs(parseFloat(afterSecondHover.highlightHeight) - parseFloat(afterSecondHover.expectedHeight)) < 0.01,
          `Highlight height must match link 2 (${afterSecondHover.highlightHeight} vs ${afterSecondHover.expectedHeight})`
        );

        assert.equal(afterSecondInit.highlightCount, 1, 'Expected 1 .highlight after second initialization');
        assert.equal(afterSecondInit.timerCount, 0, 'Expected zero timers created during re-initialization');
        assert.equal(afterSecondInit.updatesAfterSingleHover, 1, 'Expected exactly 1 update per hover after re-initialization');
        assert.ok(
          Math.abs(parseFloat(afterSecondInit.highlightWidth) - parseFloat(afterSecondInit.expectedWidth)) < 0.01,
          `Highlight width must match link 1 after re-init (${afterSecondInit.highlightWidth} vs ${afterSecondInit.expectedWidth})`
        );
        assert.ok(
          Math.abs(parseFloat(afterSecondInit.highlightHeight) - parseFloat(afterSecondInit.expectedHeight)) < 0.01,
          `Highlight height must match link 1 after re-init (${afterSecondInit.highlightHeight} vs ${afterSecondInit.expectedHeight})`
        );

        assert.equal(afterCleanup.highlightCount, 0, 'Expected .highlight node to be removed after cleanup');
      }

      console.log(`All Playwright assertions passed for R57-T033 (${isBaselineMode ? 'baseline' : 'changed'}).`);
    } finally {
      await context.close();
    }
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
