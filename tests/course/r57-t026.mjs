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
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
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
      const address = server.address();
      resolve({ server, port: address.port });
    });
  });
}

async function waitForServerReady(url) {
  const response = await fetch(url);
  assert.equal(response.status, 200, `Expected 200 from ${url}, got ${response.status}`);
}

async function run() {
  const { server, port } = await startStaticServer(repoRoot);
  const pageUrl = `http://127.0.0.1:${port}/24%20-%20Sticky%20Nav/index-START.html`;
  await waitForServerReady(pageUrl);

  const browser = await chromium.launch();
  try {
    // 1. Feature-present path
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      try {
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });

        const initial = await page.evaluate(() => {
          const nav = document.querySelector('#main');
          const note = document.querySelector('#sticky-fallback-note');
          const logo = document.querySelector('li.logo');
          return {
            stickyMode: nav?.dataset.stickyMode,
            navPosition: getComputedStyle(nav).position,
            navTop: Math.round(nav.getBoundingClientRect().top),
            noteHidden: note?.hidden,
            hasFixedNav: document.body.classList.contains('fixed-nav'),
            logoMaxWidth: getComputedStyle(logo).maxWidth,
          };
        });

        assert.equal(initial.stickyMode, 'supported');
        assert.equal(initial.navPosition, 'sticky');
        assert.equal(initial.noteHidden, true);
        assert.equal(initial.hasFixedNav, false);
        assert.equal(initial.logoMaxWidth, '0px');
        assert.ok(initial.navTop > 0, `Expected initial navTop > 0, got ${initial.navTop}`);

        await page.evaluate(() => window.scrollTo(0, 600));
        await page.waitForFunction(
          () =>
            document.body.classList.contains('fixed-nav') &&
            getComputedStyle(document.querySelector('li.logo')).maxWidth === '500px' &&
            getComputedStyle(document.querySelector('.site-wrap')).transform ===
              'matrix(1, 0, 0, 1, 0, 0)'
        );

        const scrolled = await page.evaluate(() => {
          const nav = document.querySelector('#main');
          const logo = document.querySelector('li.logo');
          const siteWrap = document.querySelector('.site-wrap');
          return {
            scrollY: window.scrollY,
            navTop: Math.round(nav.getBoundingClientRect().top),
            hasFixedNav: document.body.classList.contains('fixed-nav'),
            logoMaxWidth: getComputedStyle(logo).maxWidth,
            siteWrapTransform: getComputedStyle(siteWrap).transform,
          };
        });

        assert.equal(scrolled.hasFixedNav, true);
        assert.equal(scrolled.navTop, 0, 'Sticky nav should stay pinned at top: 0');
        assert.equal(scrolled.logoMaxWidth, '500px');
        assert.equal(scrolled.siteWrapTransform, 'matrix(1, 0, 0, 1, 0, 0)');

        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForFunction(
          () =>
            !document.body.classList.contains('fixed-nav') &&
            getComputedStyle(document.querySelector('li.logo')).maxWidth === '0px'
        );

        const reset = await page.evaluate(() => {
          const nav = document.querySelector('#main');
          const logo = document.querySelector('li.logo');
          return {
            navTop: Math.round(nav.getBoundingClientRect().top),
            hasFixedNav: document.body.classList.contains('fixed-nav'),
            logoMaxWidth: getComputedStyle(logo).maxWidth,
          };
        });

        assert.equal(reset.hasFixedNav, false);
        assert.ok(reset.navTop > 0, `Expected reset navTop > 0, got ${reset.navTop}`);
        assert.equal(reset.logoMaxWidth, '0px');
        assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

        console.log('PASS [feature-present]:', JSON.stringify({ initial, scrolled, reset }));
      } finally {
        await context.close();
      }
    }

    // 2. Feature-absent path (stubbed unsupported CSS position: sticky and IntersectionObserver)
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      try {
        await context.addInitScript(() => {
          const originalSupports = CSS.supports.bind(CSS);
          CSS.supports = (prop, value) => {
            if (prop === 'position' && value === 'sticky') return false;
            return originalSupports(prop, value);
          };
          window.IntersectionObserver = undefined;
        });

        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });

        const initial = await page.evaluate(() => {
          const nav = document.querySelector('#main');
          const note = document.querySelector('#sticky-fallback-note');
          return {
            stickyMode: nav?.dataset.stickyMode,
            noteHidden: note?.hidden,
            noteText: note?.textContent?.trim(),
            hasFixedNav: document.body.classList.contains('fixed-nav'),
          };
        });

        assert.equal(initial.stickyMode, 'unsupported');
        assert.equal(initial.noteHidden, false);
        assert.match(initial.noteText, /Sticky navigation is unavailable/i);
        assert.equal(initial.hasFixedNav, false);

        await page.evaluate(() => window.scrollTo(0, 600));
        await page.waitForTimeout(100);

        const scrolled = await page.evaluate(() => {
          const nav = document.querySelector('#main');
          return {
            scrollY: window.scrollY,
            navTop: Math.round(nav.getBoundingClientRect().top),
            hasFixedNav: document.body.classList.contains('fixed-nav'),
          };
        });

        assert.equal(scrolled.hasFixedNav, false);
        assert.ok(
          scrolled.navTop < 0,
          `Expected nav to scroll out of view in fallback mode, got navTop=${scrolled.navTop}`
        );
        assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

        console.log('PASS [feature-absent]:', JSON.stringify({ initial, scrolled }));
      } finally {
        await context.close();
      }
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
