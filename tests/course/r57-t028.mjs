import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
};

function startStaticServer(rootDir) {
  const server = http.createServer(async (req, res) => {
    try {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const resolvedPath = path.resolve(rootDir, '.' + reqPath);
      if (!resolvedPath.startsWith(rootDir)) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      const data = await fs.readFile(resolvedPath);
      const ext = path.extname(resolvedPath);
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      });
      res.end(data);
    } catch {
      res.writeHead(404).end('Not Found');
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function verifyViewportAndMotion(browser, pageUrl, { width, height, reducedMotion }) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion,
  });
  try {
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
    await page.keyboard.press('Tab');

    const result = await page.evaluate(() => {
      const canvas = document.querySelector('#draw');
      const rect = canvas.getBoundingClientRect();
      const style = getComputedStyle(canvas);
      return {
        matchesReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        activeId: document.activeElement?.id || null,
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        rightWithinViewport: rect.right <= window.innerWidth,
        animationName: style.animationName,
      };
    });

    assert.equal(result.matchesReducedMotion, reducedMotion === 'reduce');
    assert.equal(result.activeId, 'draw', 'Tab should focus #draw');
    assert.notEqual(result.outlineStyle, 'none', 'Focus outline must be visible');
    assert.notEqual(result.outlineWidth, '0px', 'Focus outline width must be non-zero');
    assert.ok(result.width > 0 && result.height > 0, 'Canvas #draw must have non-zero size');
    assert.equal(result.rightWithinViewport, true, 'Canvas #draw should fit within viewport width');
    assert.equal(result.animationName, 'none', 'No autonomous animation should be present');
    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

    return result;
  } finally {
    await context.close();
  }
}

async function run() {
  const { server, port } = await startStaticServer(repoRoot);
  const pageUrl = `http://127.0.0.1:${port}/08%20-%20Fun%20with%20HTML5%20Canvas/index-START.html`;
  const readyRes = await fetch(pageUrl);
  assert.equal(readyRes.status, 200, `Expected 200 from ${pageUrl}, got ${readyRes.status}`);

  const browser = await chromium.launch();
  try {
    const cases = [
      { width: 1280, height: 800, reducedMotion: 'no-preference' },
      { width: 1280, height: 800, reducedMotion: 'reduce' },
      { width: 390, height: 844, reducedMotion: 'no-preference' },
      { width: 390, height: 844, reducedMotion: 'reduce' },
    ];

    for (const c of cases) {
      const res = await verifyViewportAndMotion(browser, pageUrl, c);
      console.log(`PASS [r57-t028 ${c.width}x${c.height} ${c.reducedMotion}]:`, JSON.stringify(res));
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error('FAIL:', err);
  process.exitCode = 1;
});
