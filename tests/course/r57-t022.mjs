import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = resolve(__dirname, '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T022');
const pagePath = '/01 - JavaScript Drum Kit/index-START.html';
const host = '127.0.0.1';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wav': 'audio/wav',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png'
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
  task: 'R57-T022',
  baseline: 'At 360x800, keys lacked flex-wrap and horizontal margin constraints, causing scrollWidth=517px, clipping keys A, S, D, J, K, L. The script was empty.',
  expected: {
    responsiveLayout: 'At both 360x800 and 1280x800, scrollWidth <= viewport width (zero horizontal overflow) and all 9 drum pads remain completely visible and unclipped.',
    contentOrder: 'Keys preserve natural sequence: A, S, D, F, G, H, J, K, L.',
    interaction: 'Pads activate playing class on keydown, click, and Tab+Enter, and audio play is triggered without unhandled exceptions.',
    pageErrors: []
  },
  viewports: [
    { width: 1280, height: 800 },
    { width: 360, height: 800 }
  ]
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
  results.actual = [];

  const expectedOrder = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];

  for (const viewport of results.viewports) {
    const pageErrors = [];
    const context = await browser.newContext({ viewport });

    // Stub audio.play for deterministic test in headless environment without audio hardware
    await context.addInitScript(() => {
      window.__playedAudios = [];
      HTMLAudioElement.prototype.play = function() {
        window.__playedAudios.push(this.getAttribute('data-key'));
        return Promise.resolve();
      };
    });

    try {
      const page = await context.newPage();
      page.on('pageerror', err => pageErrors.push(err.message));

      await page.route('**/*', route => {
        const reqUrl = new URL(route.request().url());
        return reqUrl.origin === server.baseUrl ? route.continue() : route.abort();
      });

      await page.goto(server.baseUrl + encodeURI(pagePath), { waitUntil: 'domcontentloaded' });

      // Layout inspection
      const layout = await page.evaluate(() => {
        const keys = Array.from(document.querySelectorAll('.key')).map(k => {
          const r = k.getBoundingClientRect();
          const cs = getComputedStyle(k);
          return {
            key: k.querySelector('kbd')?.textContent?.trim(),
            sound: k.querySelector('.sound')?.textContent?.trim(),
            dataKey: k.getAttribute('data-key'),
            left: Math.round(r.left),
            right: Math.round(r.right),
            top: Math.round(r.top),
            bottom: Math.round(r.bottom),
            width: Math.round(r.width),
            height: Math.round(r.height),
            outlineStyle: cs.outlineStyle,
            outlineWidth: cs.outlineWidth,
            withinViewport: r.left >= 0 && r.right <= window.innerWidth
          };
        });

        return {
          viewportWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          audioCount: document.querySelectorAll('audio').length,
          keysCount: keys.length,
          keys
        };
      });

      // 1. Layout Assertions
      assert.equal(layout.keysCount, 9, `Viewport ${viewport.width} must have 9 keys`);
      assert.equal(layout.audioCount, 9, `Viewport ${viewport.width} must have 9 audio elements`);
      assert.ok(
        layout.scrollWidth <= viewport.width,
        `Viewport ${viewport.width}: scrollWidth (${layout.scrollWidth}) must not exceed viewport width (${viewport.width})`
      );

      // Check all keys are within horizontal viewport boundaries
      for (const k of layout.keys) {
        assert.ok(
          k.left >= 0,
          `Viewport ${viewport.width}: key ${k.key} left (${k.left}) must be >= 0`
        );
        assert.ok(
          k.right <= viewport.width,
          `Viewport ${viewport.width}: key ${k.key} right (${k.right}) must be <= ${viewport.width}`
        );
        assert.ok(k.width > 0 && k.height > 0, `Viewport ${viewport.width}: key ${k.key} must have non-zero size`);
      }

      // 2. Content Order Assertion
      const actualOrder = layout.keys.map(k => k.key);
      assert.deepEqual(actualOrder, expectedOrder, `Viewport ${viewport.width} keys must match expected order`);

      // 3. Tab & Visible Focus Assertion from document start
      await page.keyboard.press('Tab');
      const activeInfo = await page.evaluate(() => {
        const el = document.activeElement;
        const cs = getComputedStyle(el);
        return {
          dataKey: el?.getAttribute('data-key'),
          isFocusVisible: el?.matches(':focus-visible'),
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth
        };
      });
      assert.equal(activeInfo.dataKey, '65', 'Tab must focus the first drum key');
      assert.equal(activeInfo.isFocusVisible, true, 'Focused key must match :focus-visible');
      assert.equal(activeInfo.outlineStyle, 'solid', 'Focused key outline must be solid');

      // 4. Enter activation on focused key
      await page.keyboard.press('Enter');
      const enterActivated = await page.evaluate(() => window.__playedAudios.includes('65'));
      assert.equal(enterActivated, true, 'Enter key on focused pad must trigger drum audio');

      // 5. Keydown Interaction Assertion
      await page.keyboard.press('KeyS');
      const keySHasPlaying = await page.locator('.key[data-key="83"]').evaluate(el => el.classList.contains('playing'));
      assert.equal(keySHasPlaying, true, `Key S must receive playing class on KeyS press`);

      // 6. Click Interaction Assertion
      await page.locator('.key[data-key="68"]').click();
      const keyDHasPlaying = await page.locator('.key[data-key="68"]').evaluate(el => el.classList.contains('playing'));
      assert.equal(keyDHasPlaying, true, `Key D must receive playing class on click`);

      // 7. Verify audio calls
      const playedAudios = await page.evaluate(() => window.__playedAudios);
      assert.ok(playedAudios.includes('65'), 'Audio 65 must have been triggered');
      assert.ok(playedAudios.includes('83'), 'Audio 83 must have been triggered');

      assert.deepEqual(pageErrors, [], `Viewport ${viewport.width} had unexpected page errors`);

      results.actual.push({
        viewport: `${viewport.width}x${viewport.height}`,
        scrollWidth: layout.scrollWidth,
        hasHorizontalOverflow: layout.scrollWidth > viewport.width,
        allKeysWithinViewport: layout.keys.every(k => k.withinViewport),
        contentOrderVerified: true,
        keydownPlayingVerified: true,
        clickPlayingVerified: true,
        keyboardFocusVerified: true,
        enterActivationVerified: true,
        pageErrors: []
      });
    } finally {
      await context.close();
    }
  }

  results.outcome = 'passed';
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
