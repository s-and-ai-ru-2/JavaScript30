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
  const pageUrl = `http://127.0.0.1:${port}/18%20-%20Adding%20Up%20Times%20with%20Reduce/index-START.html`;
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

      const observation = await page.evaluate(() => {
        const list = document.querySelector('ul.videos');
        const items = Array.from(document.querySelectorAll('ul.videos > li[data-time]'));
        const listRect = list ? list.getBoundingClientRect() : null;
        const durations = items.map((el) => el.dataset.time);
        const totalSeconds = durations.reduce((sum, timeCode) => {
          const [mins, secs] = timeCode.split(':').map(Number);
          return sum + mins * 60 + secs;
        }, 0);

        const hours = Math.floor(totalSeconds / 3600);
        const mins = Math.floor((totalSeconds % 3600) / 60);
        const secs = totalSeconds % 60;

        return {
          title: document.title,
          listVisible: Boolean(listRect && listRect.width > 0 && listRect.height > 0),
          listHeight: listRect ? Math.round(listRect.height) : 0,
          itemCount: items.length,
          firstItem: items[0] ? { text: items[0].textContent.trim(), time: items[0].dataset.time } : null,
          lastItem: items[items.length - 1]
            ? { text: items[items.length - 1].textContent.trim(), time: items[items.length - 1].dataset.time }
            : null,
          allValidFormat: durations.every((d) => /^\d+:\d{2}$/.test(d)),
          totalSeconds,
          formattedTotal: `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
        };
      });

      assert.equal(observation.title, 'Videos');
      assert.equal(observation.listVisible, true);
      assert.ok(observation.listHeight > 0, `Expected listHeight > 0, got ${observation.listHeight}`);
      assert.equal(observation.itemCount, 58);
      assert.deepEqual(observation.firstItem, { text: 'Video 1', time: '5:43' });
      assert.deepEqual(observation.lastItem, { text: 'Video 58', time: '4:04' });
      assert.equal(observation.allValidFormat, true);
      assert.equal(observation.totalSeconds, 17938);
      assert.equal(observation.formattedTotal, '4:58:58');
      assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

      console.log('PASS [r57-t027]:', JSON.stringify(observation));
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
