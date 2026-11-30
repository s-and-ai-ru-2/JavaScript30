import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function createStaticServer() {
  return createServer((request, response) => {
    const requestUrl = new URL(request.url, 'http://127.0.0.1');
    const requestPath = decodeURIComponent(requestUrl.pathname);
    const filePath = path.resolve(repositoryRoot, `.${requestPath}`);

    if (!filePath.startsWith(`${repositoryRoot}${path.sep}`)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }

    readFile(filePath).then((contents) => {
      response.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(filePath)] ?? 'application/octet-stream',
      });
      response.end(contents);
    }).catch((error) => {
      if (error.code === 'ENOENT' || error.code === 'EISDIR') {
        response.writeHead(404);
        response.end('Not found');
        return;
      }

      response.writeHead(500);
      response.end('Unable to read requested file');
    });
  });
}

async function waitForReadiness(baseUrl) {
  const deadline = Date.now() + 5000;
  let lastError;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/readme.md`);
      if (response.ok) return;
      lastError = new Error(`Local server readiness returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error('Local test server did not become ready within 5 seconds', { cause: lastError });
}

export async function runBrowserCheck(taskId, check) {
  const evidenceDirectory = path.join(repositoryRoot, 'work', taskId);
  const evidence = {
    task: taskId,
    startedAt: new Date().toISOString(),
    passed: false,
  };
  let server;
  let browser;
  let context;
  let page;
  const pageErrors = [];
  let testFailure;

  try {
    server = createStaticServer();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    await waitForReadiness(baseUrl);

    browser = await chromium.launch();
    context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));

    const newPage = async () => {
      const newTab = await context.newPage();
      newTab.on('pageerror', (error) => pageErrors.push(error.message));
      return newTab;
    };
    const screenshot = async (name, targetPage = page) => {
      const filename = `${name.replace(/[^a-z0-9-]/gi, '-')}.png`;
      const screenshotPath = path.join(evidenceDirectory, filename);
      await mkdir(evidenceDirectory, { recursive: true });
      await targetPage.screenshot({ path: screenshotPath, fullPage: true });
      return path.relative(repositoryRoot, screenshotPath);
    };

    evidence.tools = {
      node: process.version,
      playwright: (await readFile(path.join(repositoryRoot, 'package.json'), 'utf8'))
        .match(/"playwright":\s*"([^"]+)"/)?.[1],
      chromium: browser.version(),
    };
    evidence.actual = await check({ page, baseUrl, screenshot, newPage });
    evidence.pageErrors = pageErrors;
    assert.deepEqual(pageErrors, [], 'Browser page must not report uncaught JavaScript errors');
    evidence.passed = true;
  } catch (error) {
    testFailure = error;
    evidence.failure = { name: error.name, message: error.message };
    evidence.pageErrors = pageErrors;
  } finally {
    await mkdir(evidenceDirectory, { recursive: true });
    await writeFile(
      path.join(evidenceDirectory, 'results.json'),
      `${JSON.stringify(evidence, null, 2)}\n`,
    );
    await context?.close();
    await browser?.close();
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
  }

  if (testFailure) throw testFailure;
  console.log(`${taskId}: PASS (evidence: work/${taskId}/results.json)`);
}
