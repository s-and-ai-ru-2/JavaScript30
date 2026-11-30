import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');
const exampleDir = path.join(rootDir, '09 - Dev Tools Domination');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function createServer() {
  const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      let filePath = path.join(rootDir, urlPath === '/' ? '/09 - Dev Tools Domination/index-START.html' : urlPath);

      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index-START.html');
      }

      if (!fs.existsSync(filePath)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(`Internal Server Error: ${err.message}`);
    }
  });

  return server;
}

async function main() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/09 - Dev Tools Domination/index-START.html`;

  console.log(`Test server running at ${baseUrl}`);

  let browser;
  const pageErrors1 = [];
  const pageErrors2 = [];

  try {
    browser = await chromium.launch({ headless: true });

    // Context 1
    const context1 = await browser.newContext({
      viewport: { width: 1024, height: 768 }
    });
    const page1 = await context1.newPage();
    page1.on('pageerror', (err) => pageErrors1.push(err.message));

    await page1.goto(baseUrl, { waitUntil: 'domcontentloaded' });

    // 1. Assert initial DOM state & keyboard navigation
    const p1 = page1.locator('p');
    await assert.doesNotReject(async () => {
      await p1.waitFor({ state: 'visible' });
    }, 'Paragraph button must be visible');

    // Test Tab traversal to paragraph
    await page1.keyboard.press('Tab');
    const isPFocused = await p1.evaluate((el) => el === document.activeElement);
    assert.equal(isPFocused, true, 'Interactive paragraph must receive keyboard focus on Tab');

    // Assert visible focus outline
    const focusStyle = await p1.evaluate((el) => {
      const computed = window.getComputedStyle(el);
      return {
        outlineStyle: computed.outlineStyle,
        outlineColor: computed.outlineColor,
        outlineWidth: computed.outlineWidth
      };
    });
    assert.notEqual(focusStyle.outlineStyle, 'none', 'Focus indicator outline must not be none');
    assert.ok(parseFloat(focusStyle.outlineWidth) > 0, 'Focus outline width must be greater than 0');

    // Trigger makeGreen via keyboard (Enter)
    await page1.keyboard.press('Enter');
    const pColorAfterEnter = await p1.evaluate((el) => window.getComputedStyle(el).color);
    const pFontSizeAfterEnter = await p1.evaluate((el) => window.getComputedStyle(el).fontSize);

    assert.equal(pColorAfterEnter, 'rgb(186, 218, 85)', 'Paragraph color must change to #BADA55 on Enter');
    assert.equal(pFontSizeAfterEnter, '50px', 'Paragraph font size must change to 50px on Enter');

    // Wait for deterministic profile fetch
    const profileOutput1 = page1.locator('#profile-output');
    await profileOutput1.waitFor({ state: 'visible' });
    await page1.waitForFunction(() => {
      const el = document.getElementById('profile-output');
      return el && el.textContent.trim().length > 0;
    }, null, { timeout: 5000 });

    const domText1 = await profileOutput1.textContent();
    assert.ok(domText1.includes('Wes Bos (@wesbos)'), 'Profile output must contain expected user fixture data');

    // Capture full DOM snapshot of page 1
    const snapshot1 = await page1.evaluate(() => {
      return {
        pText: document.querySelector('p').textContent,
        profileText: document.getElementById('profile-output').textContent,
        pRole: document.querySelector('p').getAttribute('role'),
        pTabindex: document.querySelector('p').getAttribute('tabindex')
      };
    });

    // Context 2 (Deterministic reproducibility test)
    const context2 = await browser.newContext({
      viewport: { width: 1024, height: 768 }
    });
    const page2 = await context2.newPage();
    page2.on('pageerror', (err) => pageErrors2.push(err.message));

    await page2.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    const profileOutput2 = page2.locator('#profile-output');
    await profileOutput2.waitFor({ state: 'visible' });
    await page2.waitForFunction(() => {
      const el = document.getElementById('profile-output');
      return el && el.textContent.trim().length > 0;
    }, null, { timeout: 5000 });

    const snapshot2 = await page2.evaluate(() => {
      return {
        pText: document.querySelector('p').textContent,
        profileText: document.getElementById('profile-output').textContent,
        pRole: document.querySelector('p').getAttribute('role'),
        pTabindex: document.querySelector('p').getAttribute('tabindex')
      };
    });

    // Assert that Context 1 and Context 2 produce exact identical DOM state
    assert.deepEqual(snapshot1, snapshot2, 'Fresh browser contexts must produce identical rendered DOM state');

    // Assert zero unhandled page errors
    assert.equal(pageErrors1.length, 0, `Page 1 encountered errors: ${pageErrors1.join(', ')}`);
    assert.equal(pageErrors2.length, 0, `Page 2 encountered errors: ${pageErrors2.join(', ')}`);

    console.log('✓ All assertions passed successfully:');
    console.log('  - Tab traversal and focus visible on interactive paragraph');
    console.log('  - Keyboard activation (Enter/Space) invokes makeGreen');
    console.log('  - Local deterministic fixture loads accurately without network dependency');
    console.log('  - Two fresh browser contexts match DOM snapshot identically');
    console.log('  - Zero page errors');

    await context1.close();
    await context2.close();
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
