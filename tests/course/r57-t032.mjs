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
const WORK_DIR = path.join(REPO_ROOT, 'work', 'R57-T032');
const TARGET_RELATIVE_PATH = '01 - JavaScript Drum Kit/index-START.html';

const isBaselineMode = process.argv.includes('--baseline');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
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
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': data.length,
          'Accept-Ranges': 'bytes',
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

async function getPageSnapshot(page) {
  const fallbackLocator = page.locator('[data-drum-fallback]');
  const fallbackCount = await fallbackLocator.count();
  const fallbackVisible = fallbackCount > 0 ? await fallbackLocator.first().isVisible() : false;

  const domSnapshot = await page.evaluate(() => {
    const keysContainer = document.querySelector('.keys');
    const keyEls = Array.from(document.querySelectorAll('.key'));
    const audioEls = Array.from(document.querySelectorAll('audio'));
    const keyA = document.querySelector('.key[data-key="65"]');
    const audioA = document.querySelector('audio[data-key="65"]');
    const fallback = document.querySelector('[data-drum-fallback]');

    const keysStyle = keysContainer ? window.getComputedStyle(keysContainer) : null;
    const keyAStyle = keyA ? window.getComputedStyle(keyA) : null;

    return {
      title: document.title,
      hasKeysContainer: Boolean(keysContainer),
      keyCount: keyEls.length,
      audioCount: audioEls.length,
      keysDisplay: keysStyle ? keysStyle.display : null,
      keyABorderRadius: keyAStyle ? keyAStyle.borderRadius : null,
      keyAHasPlayingClass: keyA ? keyA.classList.contains('playing') : false,
      keyAHasErrorClass: keyA ? keyA.classList.contains('key--error') : false,
      keyAAriaInvalid: keyA ? keyA.getAttribute('aria-invalid') : null,
      audioAReadyState: audioA ? audioA.readyState : null,
      audioAErrorCode: audioA && audioA.error ? audioA.error.code : null,
      audioACurrentTime: audioA ? audioA.currentTime : null,
      hasFallback: Boolean(fallback),
      fallbackRole: fallback ? fallback.getAttribute('role') : null,
      fallbackText: fallback ? fallback.textContent.trim() : null,
    };
  });

  return {
    ...domSnapshot,
    fallbackVisible,
  };
}

async function runNormalScenario(browser, targetUrl) {
  const context = await browser.newContext();
  const pageErrors = [];
  const consoleErrors = [];
  try {
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(targetUrl, { waitUntil: 'networkidle' });
    const beforeKey = await getPageSnapshot(page);

    await page.keyboard.press('KeyA');
    await page.waitForTimeout(40);
    const rightAfterKey = await getPageSnapshot(page);

    await page.waitForTimeout(200);
    const afterTransition = await getPageSnapshot(page);

    return {
      beforeKey,
      rightAfterKey,
      afterTransition,
      pageErrors,
      consoleErrors,
    };
  } finally {
    await context.close();
  }
}

async function runFailureAndRecoveryScenario(browser, targetUrl) {
  const context = await browser.newContext();
  const pageErrors = [];
  const consoleErrors = [];
  let blockClapAudio = true;

  try {
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.route('**/sounds/clap.wav', async (route) => {
      if (blockClapAudio) {
        await route.fulfill({
          status: 404,
          contentType: 'text/plain',
          body: 'Simulated missing audio fixture',
        });
      } else {
        await route.continue();
      }
    });

    await page.goto(targetUrl, { waitUntil: 'networkidle' });
    await page.keyboard.press('KeyA');
    await page.waitForTimeout(150);
    const failedState = await getPageSnapshot(page);

    // Restore valid audio fixture and press KeyA again to verify recovery
    blockClapAudio = false;
    await page.keyboard.press('KeyA');
    await page.waitForTimeout(250);
    const recoveredState = await getPageSnapshot(page);

    return {
      failedState,
      recoveredState,
      pageErrors,
      consoleErrors,
    };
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
    browser = await chromium.launch({
      headless: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });

    const toolVersions = getToolVersions(browser);
    await fs.writeFile(
      path.join(WORK_DIR, 'tool-versions.json'),
      JSON.stringify(toolVersions, null, 2) + '\n',
      'utf8'
    );

    const normalResult = await runNormalScenario(browser, targetUrl);
    const failureAndRecoveryResult = await runFailureAndRecoveryScenario(browser, targetUrl);

    const report = {
      mode: isBaselineMode ? 'baseline' : 'changed',
      targetUrl: TARGET_RELATIVE_PATH,
      inputs: {
        normalScenario: 'Press KeyA with valid sounds/clap.wav served over local HTTP',
        failedAudioScenario: 'Intercept **/sounds/clap.wav with HTTP 404 and press KeyA',
        recoveryScenario: 'Restore **/sounds/clap.wav to HTTP 200 and press KeyA again',
      },
      expectedVsActual: {
        normal: {
          expected: {
            keyCount: 9,
            audioCount: 9,
            keysDisplay: 'flex',
            playingClassAddedOnKeyA: true,
            noFallbackShown: true,
            noPageErrors: true,
          },
          actual: normalResult,
        },
        failedAudioAndRecovery: {
          expected: {
            noUncaughtPageErrors: true,
            failedStateHasVisibleFallback: true,
            failedStateMarksKeyError: true,
            recoveredStateClearsFallback: true,
            recoveredStateClearsKeyError: true,
            recoveredStatePlaysAudio: true,
          },
          actual: failureAndRecoveryResult,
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
      console.log(`Baseline results recorded to ${path.join('work', 'R57-T032', outputFile)}`);
      return;
    }

    // Strict assertions: Normal scenario
    assert.equal(normalResult.pageErrors.length, 0, `Unexpected page errors (normal): ${normalResult.pageErrors.join('; ')}`);
    assert.equal(normalResult.consoleErrors.length, 0, `Unexpected console errors (normal): ${normalResult.consoleErrors.join('; ')}`);
    assert.equal(normalResult.beforeKey.hasKeysContainer, true, 'Expected .keys container');
    assert.equal(normalResult.beforeKey.keyCount, 9, 'Expected 9 .key elements');
    assert.equal(normalResult.beforeKey.audioCount, 9, 'Expected 9 <audio> elements');
    assert.equal(normalResult.beforeKey.keysDisplay, 'flex', 'Expected .keys display: flex');
    assert.equal(normalResult.beforeKey.keyABorderRadius, '5px', 'Expected .key border-radius: 5px');
    assert.equal(normalResult.beforeKey.fallbackVisible, false, 'Expected no fallback initially');
    assert.equal(normalResult.rightAfterKey.keyAHasPlayingClass, true, 'Expected .playing class on KeyA press');
    assert.equal(normalResult.afterTransition.keyAHasPlayingClass, false, 'Expected .playing class removed after transition');
    assert.equal(normalResult.afterTransition.audioAErrorCode, null, 'Expected no audio error on normal KeyA');
    assert.equal(normalResult.afterTransition.fallbackVisible, false, 'Expected no fallback after normal KeyA');

    // Strict assertions: Failed audio + recovery scenario
    assert.equal(
      failureAndRecoveryResult.pageErrors.length,
      0,
      `Unexpected uncaught page errors (failure/recovery): ${failureAndRecoveryResult.pageErrors.join('; ')}`
    );
    assert.equal(failureAndRecoveryResult.failedState.hasFallback, true, 'Expected fallback element on audio failure');
    assert.equal(failureAndRecoveryResult.failedState.fallbackVisible, true, 'Expected visible fallback on audio failure');
    assert.equal(failureAndRecoveryResult.failedState.fallbackRole, 'status', 'Expected role="status" on fallback');
    assert.ok(
      failureAndRecoveryResult.failedState.fallbackText &&
        failureAndRecoveryResult.failedState.fallbackText.toLowerCase().includes('clap'),
      'Expected fallback message to identify the failed clap sound'
    );
    assert.equal(failureAndRecoveryResult.failedState.keyAHasErrorClass, true, 'Expected .key--error class on failed KeyA');
    assert.equal(failureAndRecoveryResult.failedState.keyAAriaInvalid, 'true', 'Expected aria-invalid="true" on failed KeyA');

    // Recovery assertions
    assert.equal(failureAndRecoveryResult.recoveredState.fallbackVisible, false, 'Expected fallback to clear after recovery');
    assert.equal(failureAndRecoveryResult.recoveredState.keyAHasErrorClass, false, 'Expected .key--error removed after recovery');
    assert.equal(failureAndRecoveryResult.recoveredState.keyAAriaInvalid, null, 'Expected aria-invalid cleared after recovery');
    assert.equal(failureAndRecoveryResult.recoveredState.audioAErrorCode, null, 'Expected audio error cleared after recovery');
    assert.ok(failureAndRecoveryResult.recoveredState.audioAReadyState >= 1, 'Expected audio readyState >= 1 after recovery');

    console.log('All Playwright assertions passed for R57-T032.');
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
