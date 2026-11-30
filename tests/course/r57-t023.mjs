import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = resolve(__dirname, '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T023');
const pagePath = '/07 - Array Cardio Day 2/index-START.html';
const host = '127.0.0.1';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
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
  task: 'R57-T023',
  baseline: 'The START page had no rendered DOM output container; array operations were incomplete; empty data or missing comment IDs had no fallback or recovery state.',
  expected: {
    defaultRender: 'Results are rendered in the DOM (#results visible, #empty-state hidden) showing correct isAdult, allAdults, found comment, and remaining count.',
    emptyState: 'When empty dataset is loaded, #empty-state is displayed, #results is hidden, and no uncaught exceptions are thrown.',
    searchMiss: 'When comment ID is not found, a readable fallback message is displayed without array corruption.',
    recovery: 'Restoring valid dataset cleanly recovers to populated results.',
    keyboardInteraction: 'Control buttons are reachable by Tab, display visible focus outlines, and activate via Enter key.',
    pageErrors: []
  }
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

  const pageErrors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

  try {
    const page = await context.newPage();
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.route('**/*', route => {
      const reqUrl = new URL(route.request().url());
      return reqUrl.origin === server.baseUrl ? route.continue() : route.abort();
    });

    await page.goto(server.baseUrl + encodeURI(pagePath), { waitUntil: 'domcontentloaded' });

    // 1. Initial / Default State Assertions
    const initialState = await page.evaluate(() => {
      const emptyState = document.getElementById('empty-state');
      const resultsEl = document.getElementById('results');
      return {
        emptyHidden: emptyState?.classList.contains('hidden'),
        resultsVisible: !resultsEl?.classList.contains('hidden'),
        adultText: document.getElementById('adult-results')?.textContent,
        commentText: document.getElementById('comment-results')?.textContent,
        deleteText: document.getElementById('delete-results')?.textContent
      };
    });
    assert.equal(initialState.emptyHidden, true, 'Empty state must be hidden initially');
    assert.equal(initialState.resultsVisible, true, 'Results section must be visible initially');
    assert.match(initialState.adultText, /At least one adult.*true.*All adults.*false/, 'Adult check results must be accurate');
    assert.match(initialState.commentText, /Super good/, 'Found comment must match ID 823423');
    assert.match(initialState.deleteText, /Remaining comments count:\s*4/, 'Remaining count must reflect deletion of comment 823423');

    // 2. Keyboard Navigation to Empty Button & Activation via Enter
    await page.keyboard.press('Tab');
    const firstBtnFocus = await page.evaluate(() => {
      const el = document.activeElement;
      const cs = getComputedStyle(el);
      return {
        id: el?.id,
        isFocusVisible: el?.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth
      };
    });
    assert.equal(firstBtnFocus.id, 'btn-empty-fixture', 'Tab from document start focuses Empty Button');
    assert.equal(firstBtnFocus.isFocusVisible, true, 'Empty button must match :focus-visible');
    assert.equal(firstBtnFocus.outlineStyle, 'solid', 'Empty button outline must be solid');

    await page.keyboard.press('Enter');
    const emptyState = await page.evaluate(() => {
      const emptyEl = document.getElementById('empty-state');
      const resultsEl = document.getElementById('results');
      return {
        emptyVisible: !emptyEl?.classList.contains('hidden'),
        emptyText: emptyEl?.textContent?.trim(),
        resultsHidden: resultsEl?.classList.contains('hidden')
      };
    });
    assert.equal(emptyState.emptyVisible, true, 'Empty state container must become visible');
    assert.match(emptyState.emptyText, /No comments or people available/, 'Meaningful empty message must be displayed');
    assert.equal(emptyState.resultsHidden, true, 'Results section must be hidden during empty dataset');

    // 3. Keyboard Navigation to Restore Button & Activation via Enter
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-restore-fixture', 'Tab reaches restore button');
    await page.keyboard.press('Enter');

    const recoveredState = await page.evaluate(() => {
      const emptyEl = document.getElementById('empty-state');
      const resultsEl = document.getElementById('results');
      return {
        emptyHidden: emptyEl?.classList.contains('hidden'),
        resultsVisible: !resultsEl?.classList.contains('hidden'),
        commentText: document.getElementById('comment-results')?.textContent
      };
    });
    assert.equal(recoveredState.emptyHidden, true, 'Empty state must hide upon recovery');
    assert.equal(recoveredState.resultsVisible, true, 'Results section must be visible upon recovery');
    assert.match(recoveredState.commentText, /Super good/, 'Recovered state must display restored comment');

    // 4. Search Miss / Missing Target ID Fixture
    await page.evaluate(() => {
      const defaultPeople = [
        { name: 'Wes', year: 1988 },
        { name: 'Kait', year: 1986 },
        { name: 'Irv', year: 1970 },
        { name: 'Lux', year: 2015 }
      ];
      const defaultComments = [
        { text: 'Love this!', id: 523423 },
        { text: 'Super good', id: 823423 }
      ];
      window.__loadFixture(defaultPeople, defaultComments, 999999);
    });
    const searchMissState = await page.evaluate(() => {
      const commentEl = document.getElementById('comment-results');
      const deleteEl = document.getElementById('delete-results');
      return {
        commentText: commentEl?.textContent?.trim(),
        deleteText: deleteEl?.textContent?.trim()
      };
    });
    assert.match(searchMissState.commentText, /Comment with ID 999999 was not found/, 'Fallback message must indicate missing comment ID');
    assert.match(searchMissState.deleteText, /Remaining comments count:\s*2/, 'Array must not be corrupted or improperly deleted on missing ID');

    // 5. Click interaction restoration check
    await page.click('#btn-restore-fixture');
    const finalState = await page.evaluate(() => ({
      resultsVisible: !document.getElementById('results')?.classList.contains('hidden'),
      commentText: document.getElementById('comment-results')?.textContent
    }));
    assert.equal(finalState.resultsVisible, true, 'Clicking restore recovers the view');
    assert.match(finalState.commentText, /Super good/, 'Final state shows restored comment');

    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

    results.actual = {
      defaultRenderVerified: true,
      emptyStateVerified: true,
      searchMissVerified: true,
      recoveryVerified: true,
      keyboardAccessible: true,
      pageErrors: []
    };
    results.outcome = 'passed';
  } finally {
    await context.close();
  }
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
