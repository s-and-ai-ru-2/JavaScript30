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

async function run() {
  const { server, port } = await startStaticServer(repoRoot);
  const pageUrl = `http://127.0.0.1:${port}/14%20-%20JavaScript%20References%20VS%20Copying/index-START.html`;
  const readyRes = await fetch(pageUrl);
  assert.equal(readyRes.status, 200, `Expected 200 from ${pageUrl}, got ${readyRes.status}`);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });

      const payload = '<img src=x onerror="window.__xss=true"><strong>hello</strong>';
      await page.fill('#fixture-input', payload);
      await page.click('#render-fixture-btn');

      const result = await page.evaluate(() => {
        const output = document.querySelector('#fixture-output');
        return {
          textContent: output.textContent,
          childElementCount: output.children.length,
          injectedElements: output.querySelectorAll('img, strong, script').length,
          xssExecuted: Boolean(window.__xss),
          outputVisible: output.getBoundingClientRect().height > 0,
        };
      });

      assert.equal(result.textContent, payload);
      assert.equal(result.childElementCount, 0);
      assert.equal(result.injectedElements, 0);
      assert.equal(result.xssExecuted, false);
      assert.equal(result.outputVisible, true);
      assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

      console.log('PASS [r57-t029]:', JSON.stringify(result));
    } finally {
      await context.close();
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
