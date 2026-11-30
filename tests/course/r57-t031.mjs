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
const WORK_DIR = path.join(REPO_ROOT, 'work', 'R57-T031');
const TARGET_RELATIVE_PATH = '11 - Custom Video Player/index.html';

const isBaselineMode = process.argv.includes('--baseline');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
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
        const total = stat.size;
        const range = req.headers.range;

        if (range) {
          const match = /bytes=(\d+)-(\d*)/.exec(range);
          if (match) {
            const start = parseInt(match[1], 10);
            const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
            if (start >= total || start > end) {
              res.writeHead(416, { 'Content-Range': `bytes */${total}` });
              res.end();
              return;
            }
            const chunkSize = end - start + 1;
            const handle = await fs.open(filePath, 'r');
            try {
              const buffer = Buffer.alloc(chunkSize);
              await handle.read(buffer, 0, chunkSize, start);
              res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${total}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunkSize,
                'Content-Type': contentType,
              });
              res.end(buffer);
            } finally {
              await handle.close();
            }
            return;
          }
        }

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

async function inspectViewport(browser, targetUrl, viewport) {
  const context = await browser.newContext({ viewport });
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

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
    // Wait briefly for video metadata / layout stabilization
    await page.waitForTimeout(400);

    const layout = await page.evaluate(() => {
      const docEl = document.documentElement;
      const body = document.body;
      const player = document.querySelector('.player');
      const video = document.querySelector('.viewer');
      const controls = document.querySelector('.player__controls');
      const progress = document.querySelector('.progress');
      const toggle = document.querySelector('.toggle');
      const sliders = Array.from(document.querySelectorAll('.player__slider'));
      const skipButtons = Array.from(document.querySelectorAll('[data-skip]'));
      const viewportMeta = document.querySelector('meta[name="viewport"]');

      const rectOf = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          left: Math.round(r.left * 100) / 100,
          top: Math.round(r.top * 100) / 100,
          right: Math.round(r.right * 100) / 100,
          bottom: Math.round(r.bottom * 100) / 100,
          width: Math.round(r.width * 100) / 100,
          height: Math.round(r.height * 100) / 100,
        };
      };

      const playerRect = rectOf(player);
      const videoRect = rectOf(video);
      const controlsRect = rectOf(controls);
      const toggleRect = rectOf(toggle);
      const progressRect = rectOf(progress);
      const sliderRects = sliders.map((s) => ({ name: s.name, rect: rectOf(s) }));
      const skipRects = skipButtons.map((b) => ({ skip: b.dataset.skip, rect: rectOf(b) }));

      const controlsWithinPlayer = Boolean(
        playerRect &&
          controlsRect &&
          controlsRect.left >= playerRect.left - 1 &&
          controlsRect.right <= playerRect.right + 1 &&
          controlsRect.top >= playerRect.top - 1 &&
          controlsRect.bottom <= playerRect.bottom + 1
      );

      const toggleWithinViewport = Boolean(
        toggleRect &&
          toggleRect.left >= 0 &&
          toggleRect.right <= window.innerWidth &&
          toggleRect.top >= 0 &&
          toggleRect.bottom <= window.innerHeight
      );

      const allControlsFitHorizontally = [
        toggleRect,
        ...sliderRects.map((s) => s.rect),
        ...skipRects.map((b) => b.rect),
      ].every(
        (r) =>
          r &&
          r.width > 0 &&
          r.height > 0 &&
          r.left >= (playerRect ? playerRect.left - 1 : 0) &&
          r.right <= (playerRect ? playerRect.right + 1 : window.innerWidth)
      );

      const contentOrderCorrect = Boolean(
        videoRect &&
          controlsRect &&
          videoRect.top <= controlsRect.top
      );

      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollWidth: docEl.scrollWidth,
        scrollHeight: docEl.scrollHeight,
        hasHorizontalOverflow: docEl.scrollWidth > window.innerWidth,
        hasViewportMeta: Boolean(viewportMeta),
        bodyDisplay: window.getComputedStyle(body).display,
        playerComputedWidth: player ? window.getComputedStyle(player).width : null,
        controlsTransform: controls ? window.getComputedStyle(controls).transform : null,
        playerRect,
        videoRect,
        controlsRect,
        progressRect,
        toggleRect,
        sliderRects,
        skipRects,
        controlsWithinPlayer,
        toggleWithinViewport,
        allControlsFitHorizontally,
        contentOrderCorrect,
      };
    });

    // Test interactive toggle play click usability
    let toggleWorked = false;
    const toggleLocator = page.locator('.toggle');
    if ((await toggleLocator.count()) > 0 && (await toggleLocator.isVisible())) {
      const pausedBefore = await page.evaluate(() => document.querySelector('.viewer')?.paused ?? null);
      await toggleLocator.click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(150);
      const pausedAfter = await page.evaluate(() => document.querySelector('.viewer')?.paused ?? null);
      toggleWorked = pausedBefore !== null && pausedAfter !== null && pausedBefore !== pausedAfter;
    }

    return {
      viewport,
      layout,
      toggleWorked,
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
    browser = await chromium.launch({ headless: true });

    const toolVersions = getToolVersions(browser);
    await fs.writeFile(
      path.join(WORK_DIR, 'tool-versions.json'),
      JSON.stringify(toolVersions, null, 2) + '\n',
      'utf8'
    );

    const mobileResult = await inspectViewport(browser, targetUrl, { width: 360, height: 800 });
    const desktopResult = await inspectViewport(browser, targetUrl, { width: 1280, height: 800 });

    const report = {
      mode: isBaselineMode ? 'baseline' : 'changed',
      targetUrl: TARGET_RELATIVE_PATH,
      inputs: {
        mobileViewport: { width: 360, height: 800 },
        desktopViewport: { width: 1280, height: 800 },
      },
      expectedVsActual: {
        mobile: {
          expected: {
            hasHorizontalOverflow: false,
            controlsWithinPlayer: true,
            toggleWithinViewport: true,
            allControlsFitHorizontally: true,
            contentOrderCorrect: true,
            toggleWorked: true,
            noPageErrors: true,
          },
          actual: mobileResult,
        },
        desktop: {
          expected: {
            hasHorizontalOverflow: false,
            controlsWithinPlayer: true,
            toggleWithinViewport: true,
            allControlsFitHorizontally: true,
            contentOrderCorrect: true,
            toggleWorked: true,
            noPageErrors: true,
          },
          actual: desktopResult,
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
      console.log(`Baseline results recorded to ${path.join('work', 'R57-T031', outputFile)}`);
      return;
    }

    for (const [label, res] of [
      ['mobile (360x800)', mobileResult],
      ['desktop (1280x800)', desktopResult],
    ]) {
      assert.equal(res.pageErrors.length, 0, `Unexpected page errors (${label}): ${res.pageErrors.join('; ')}`);
      assert.equal(res.consoleErrors.length, 0, `Unexpected console errors (${label}): ${res.consoleErrors.join('; ')}`);
      assert.equal(res.layout.hasViewportMeta, true, `Expected viewport meta tag (${label})`);
      assert.equal(res.layout.hasHorizontalOverflow, false, `Unexpected horizontal overflow (${label}): scrollWidth=${res.layout.scrollWidth} > innerWidth=${res.layout.innerWidth}`);
      assert.equal(res.layout.controlsWithinPlayer, true, `Expected controls within .player bounds (${label})`);
      assert.equal(res.layout.toggleWithinViewport, true, `Expected play toggle within viewport (${label})`);
      assert.equal(res.layout.allControlsFitHorizontally, true, `Expected all controls to fit horizontally (${label})`);
      assert.equal(res.layout.contentOrderCorrect, true, `Expected video above controls (${label})`);
      assert.equal(res.toggleWorked, true, `Expected play/pause toggle click to work (${label})`);
    }

    console.log('All Playwright assertions passed for R57-T031.');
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
