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
const WORK_DIR = path.join(REPO_ROOT, 'work', 'R57-T035');
const TARGET_RELATIVE_PATH = '02 - JS and CSS Clock/index-START.html';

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
        const filePath = path.join(rootDir, safePath === '/' ? 'index.html' : safePath);

        const stat = await fs.stat(filePath).catch(() => null);
        if (!stat || !stat.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        const data = await fs.readFile(filePath);
        res.writeHead(200, { 'Content-Type': contentType });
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
  try {
    const pkgRaw = execSync('node -e "console.log(require(\'playwright/package.json\').version)"', {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    playwrightVersion = pkgRaw.trim();
  } catch {
    // ignore
  }
  return {
    node: process.version,
    playwright: playwrightVersion,
    chromium: browser ? browser.version() : 'unknown',
    platform: `${process.platform} ${process.arch}`,
    recordedAt: new Date().toISOString(),
  };
}

async function inspectClockPage(page, url) {
  const pageErrors = [];
  const consoleErrors = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  await page.goto(url, { waitUntil: 'domcontentloaded' });

  const fallbackLocator = page.locator('[data-clock-fallback]');
  const fallbackVisible = (await fallbackLocator.count()) > 0 ? await fallbackLocator.first().isVisible() : false;

  const initialSnapshot = await page.evaluate(() => {
    const clock = document.querySelector('.clock');
    const clockFace = document.querySelector('.clock-face');
    const hourHand = document.querySelector('.hour-hand');
    const minHand = document.querySelector('.min-hand');
    const secondHand = document.querySelector('.second-hand');
    const fallback = document.querySelector('[data-clock-fallback], .clock-fallback');

    const getComputed = (el) => {
      if (!el) return null;
      const cs = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        display: cs.display,
        position: cs.position,
        transform: cs.transform,
        transformOrigin: cs.transformOrigin,
        transitionDuration: cs.transitionDuration,
        borderRadius: cs.borderRadius,
        width: rect.width,
        height: rect.height,
        inlineTransform: el.style.transform || '',
      };
    };

    return {
      title: document.title,
      hasClock: Boolean(clock),
      hasClockFace: Boolean(clockFace),
      handCount: document.querySelectorAll('.hand').length,
      hasHourHand: Boolean(hourHand),
      hasMinHand: Boolean(minHand),
      hasSecondHand: Boolean(secondHand),
      hasFallback: Boolean(fallback),
      fallbackRole: fallback ? fallback.getAttribute('role') : null,
      fallbackText: fallback ? fallback.textContent.trim() : null,
      clockCss: getComputed(clock),
      hourHandCss: getComputed(hourHand),
      minHandCss: getComputed(minHand),
      secondHandCss: getComputed(secondHand),
      bodyDisplay: window.getComputedStyle(document.body).display,
    };
  });

  // Wait 1.2s to observe setInterval / time tick effects
  await page.waitForTimeout(1200);

  const afterTickSnapshot = await page.evaluate(() => {
    const hourHand = document.querySelector('.hour-hand');
    const minHand = document.querySelector('.min-hand');
    const secondHand = document.querySelector('.second-hand');
    return {
      hourInlineTransform: hourHand ? hourHand.style.transform : '',
      minInlineTransform: minHand ? minHand.style.transform : '',
      secondInlineTransform: secondHand ? secondHand.style.transform : '',
      secondComputedTransform: secondHand ? window.getComputedStyle(secondHand).transform : null,
    };
  });

  return {
    initialSnapshot: {
      ...initialSnapshot,
      fallbackVisible,
    },
    afterTickSnapshot,
    pageErrors,
    consoleErrors,
  };
}

async function runScenario(browser, targetUrl, initScript) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    if (initScript) {
      await page.addInitScript(initScript);
    }
    return await inspectClockPage(page, targetUrl);
  } finally {
    await context.close();
  }
}

async function main() {
  await fs.mkdir(WORK_DIR, { recursive: true });

  const { server, baseUrl } = await startStaticServer(REPO_ROOT);
  const targetUrl = `${baseUrl}/${encodeURI(TARGET_RELATIVE_PATH)}`;

  let browser;
  try {
    await waitForServerReady(targetUrl);
    browser = await chromium.launch({ headless: true });
    const toolVersions = getToolVersions(browser);
    await fs.writeFile(
      path.join(WORK_DIR, 'tool-versions.json'),
      JSON.stringify(toolVersions, null, 2) + '\n',
      'utf8'
    );

    // 1. Feature-supported scenario
    const supportedResult = await runScenario(browser, targetUrl, null);

    // 2. Feature-unsupported scenario A: CSS.supports returns false for transform
    const unsupportedTransformResult = await runScenario(browser, targetUrl, () => {
      if (window.CSS && typeof window.CSS.supports === 'function') {
        const origSupports = window.CSS.supports.bind(window.CSS);
        window.CSS.supports = (prop, val) => {
          if (String(prop).toLowerCase().includes('transform')) {
            return false;
          }
          return origSupports(prop, val);
        };
      }
    });

    // 3. Feature-unsupported scenario B: window.CSS itself is unavailable
    const unavailableCssApiResult = await runScenario(browser, targetUrl, () => {
      Object.defineProperty(window, 'CSS', {
        value: undefined,
        configurable: true,
        writable: true,
      });
    });

    const report = {
      mode: isBaselineMode ? 'baseline' : 'changed',
      targetUrl: TARGET_RELATIVE_PATH,
      inputs: {
        supportedScenario: 'Default Chromium environment with standard CSS transforms, Date, and setInterval',
        unsupportedTransformScenario: 'Simulated CSS.supports("transform", ...) === false via page.addInitScript',
        unavailableCssApiScenario: 'Simulated window.CSS === undefined via page.addInitScript',
        tickWaitMs: 1200,
      },
      expectedVsActual: {
        supported: {
          expected: {
            hasClock: true,
            hasClockFace: true,
            handCount: 3,
            bodyDisplay: 'flex',
            clockBorderRadius: '50%',
            handTransformOrigin: '150px 3px',
            handTransitionDuration: '0.05s',
            allHandsRotated: true,
            secondHandAdvancesAfterTick: true,
            noFallbackShown: true,
            noPageErrors: true,
          },
          actual: supportedResult,
        },
        unsupportedTransform: {
          expected: {
            noPageErrors: true,
            fallbackShown: true,
            fallbackVisible: true,
            fallbackRole: 'status',
            handsNotAnimated: true,
          },
          actual: unsupportedTransformResult,
        },
        unavailableCssApi: {
          expected: {
            noPageErrors: true,
            fallbackShown: true,
            fallbackVisible: true,
            fallbackRole: 'status',
            handsNotAnimated: true,
          },
          actual: unavailableCssApiResult,
        },
      },
    };

    const outputFile = isBaselineMode ? 'baseline-results.json' : 'changed-results.json';
    await fs.writeFile(
      path.join(WORK_DIR, outputFile),
      JSON.stringify(report, null, 2) + '\n',
      'utf8'
    );

    if (isBaselineMode) {
      console.log(`Baseline results recorded to ${path.join('work', 'R57-T035', outputFile)}`);
      return;
    }

    // Strict assertions: Supported scenario
    assert.equal(supportedResult.pageErrors.length, 0, `Unexpected page errors (supported): ${supportedResult.pageErrors.join('; ')}`);
    assert.equal(supportedResult.consoleErrors.length, 0, `Unexpected console errors (supported): ${supportedResult.consoleErrors.join('; ')}`);
    assert.equal(supportedResult.initialSnapshot.hasClock, true, 'Expected .clock element');
    assert.equal(supportedResult.initialSnapshot.hasClockFace, true, 'Expected .clock-face element');
    assert.equal(supportedResult.initialSnapshot.handCount, 3, 'Expected 3 .hand elements');
    assert.equal(supportedResult.initialSnapshot.bodyDisplay, 'flex', 'Expected body display: flex');
    assert.equal(supportedResult.initialSnapshot.clockCss.borderRadius, '50%', 'Expected circular .clock border-radius: 50%');
    assert.equal(supportedResult.initialSnapshot.secondHandCss.transformOrigin, '150px 3px', 'Expected transform-origin: 100% (150px 3px)');
    assert.equal(supportedResult.initialSnapshot.secondHandCss.transitionDuration, '0.05s', 'Expected transition-duration: 0.05s');
    assert.notEqual(supportedResult.initialSnapshot.secondHandCss.transform, 'none', 'Expected computed transform on .second-hand');
    assert.ok(supportedResult.initialSnapshot.hourHandCss.inlineTransform.includes('rotate('), 'Expected inline rotate() on .hour-hand');
    assert.ok(supportedResult.initialSnapshot.minHandCss.inlineTransform.includes('rotate('), 'Expected inline rotate() on .min-hand');
    assert.ok(supportedResult.initialSnapshot.secondHandCss.inlineTransform.includes('rotate('), 'Expected inline rotate() on .second-hand');
    assert.ok(supportedResult.afterTickSnapshot.secondInlineTransform.includes('rotate('), 'Expected .second-hand inline transform after tick');
    assert.notEqual(
      supportedResult.afterTickSnapshot.secondInlineTransform,
      supportedResult.initialSnapshot.secondHandCss.inlineTransform,
      'Expected .second-hand rotation to advance after 1.2s'
    );
    assert.equal(supportedResult.initialSnapshot.hasFallback, false, 'Expected no fallback message when feature is supported');

    // Strict assertions: Unsupported scenarios
    for (const [label, res] of [
      ['unsupportedTransform', unsupportedTransformResult],
      ['unavailableCssApi', unavailableCssApiResult],
    ]) {
      assert.equal(res.pageErrors.length, 0, `Unexpected page errors (${label}): ${res.pageErrors.join('; ')}`);
      assert.equal(res.consoleErrors.length, 0, `Unexpected console errors (${label}): ${res.consoleErrors.join('; ')}`);
      assert.equal(res.initialSnapshot.hasFallback, true, `Expected fallback element (${label})`);
      assert.equal(res.initialSnapshot.fallbackVisible, true, `Expected visible fallback element (${label})`);
      assert.equal(res.initialSnapshot.fallbackRole, 'status', `Expected role="status" on fallback (${label})`);
      assert.ok(res.initialSnapshot.fallbackText && res.initialSnapshot.fallbackText.length > 0, `Expected non-empty fallback text (${label})`);
      assert.equal(res.initialSnapshot.secondHandCss.inlineTransform, '', `Expected no inline transform when unsupported (${label})`);
      assert.equal(res.afterTickSnapshot.secondInlineTransform, '', `Expected no inline transform after tick when unsupported (${label})`);
    }

    console.log('All Playwright assertions passed for R57-T035.');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error('Test run failed:', err);
  process.exitCode = 1;
});
