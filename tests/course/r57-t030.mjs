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
  '.svg': 'image/svg+xml',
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

async function assertGameStartsAndScores(page, timeoutMs = 1500) {
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.click('button');

  await page.waitForSelector('.hole.up', { timeout: timeoutMs });
  const activeMole = page.locator('.hole.up .mole').first();
  await activeMole.click();

  const state = await page.evaluate(() => ({
    score: document.querySelector('.score')?.textContent?.trim(),
  }));

  assert.equal(state.score, '1', `Expected score to increment to "1", got "${state.score}"`);
  assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
  return state;
}

async function run() {
  const { server, port } = await startStaticServer(repoRoot);
  const pageUrl = `http://127.0.0.1:${port}/30%20-%20Whack%20A%20Mole/index-START.html`;
  const readyRes = await fetch(pageUrl);
  assert.equal(readyRes.status, 200, `Expected 200 from ${pageUrl}, got ${readyRes.status}`);

  const browser = await chromium.launch();
  try {
    // 1. Real page must pass
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      try {
        const page = await context.newPage();
        await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
        const state = await assertGameStartsAndScores(page);
        console.log('PASS [r57-t030 real-page]:', JSON.stringify(state));
      } finally {
        await context.close();
      }
    }

    // 2. Deliberate temporary fixture mutation (broken button onClick binding) must fail
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      try {
        const page = await context.newPage();
        await page.route(pageUrl, async (route) => {
          const response = await route.fetch();
          const html = await response.text();
          const mutatedHtml = html.replace('onClick="startGame()"', 'data-broken-onclick="true"');
          assert.notEqual(mutatedHtml, html, 'Fixture mutation must modify the button binding');
          await route.fulfill({ response, body: mutatedHtml });
        });

        await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });

        let failedAsExpected = false;
        try {
          await assertGameStartsAndScores(page, 600);
        } catch (err) {
          failedAsExpected = true;
          console.log('PASS [r57-t030 mutated-fixture-rejected]:', err.name, err.message.split('\n')[0]);
        }

        assert.equal(
          failedAsExpected,
          true,
          'Expected mutated fixture without button onClick binding to fail behavioral assertion'
        );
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
