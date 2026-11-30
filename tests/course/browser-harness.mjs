import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function makeStaticServer() {
  return createServer(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end();
      return;
    }

    let requestPath;
    try {
      requestPath = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }

    const filePath = resolve(repositoryRoot, `.${requestPath}`);
    if (filePath !== repositoryRoot && !filePath.startsWith(`${repositoryRoot}${sep}`)) {
      response.writeHead(403).end();
      return;
    }

    try {
      const content = await readFile(filePath);
      response.writeHead(200, {
        'content-type': mimeTypes[extname(filePath)] ?? 'application/octet-stream',
      });
      response.end(request.method === 'HEAD' ? undefined : content);
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EISDIR') {
        response.writeHead(500).end();
        return;
      }

      response.writeHead(404).end();
    }
  });
}

export async function withBrowserTest(run) {
  const server = makeStaticServer();
  const contexts = [];
  const pageErrors = [];
  let browser;
  let serverStarted = false;

  try {
    await new Promise((resolveListen, rejectListen) => {
      server.once('error', rejectListen);
      server.listen(0, '127.0.0.1', resolveListen);
    });
    serverStarted = true;

    browser = await chromium.launch({ headless: true });
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const createTrackedPage = async (contextOptions) => {
      const context = await browser.newContext(contextOptions);
      contexts.push(context);
      const page = await context.newPage();
      page.on('pageerror', (error) => pageErrors.push(`${page.url()}: ${error.message}`));
      return page;
    };

    const openPage = async (path, contextOptions = {}) => {
      const page = await createTrackedPage(contextOptions);
      const response = await page.goto(new URL(path, baseUrl).href);
      assert.equal(response?.status(), 200, `Could not load ${path}`);
      return page;
    };

    const openHtml = async (html, contextOptions = {}) => {
      const page = await createTrackedPage(contextOptions);
      await page.setContent(html);
      return page;
    };

    await run({ browser, baseUrl, openPage, openHtml });
    assert.deepEqual(pageErrors, [], 'Unexpected uncaught page errors');
  } finally {
    const cleanupErrors = [];
    for (const context of contexts) {
      try {
        await context.close();
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    if (browser) {
      try {
        await browser.close();
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    if (serverStarted) {
      try {
        await new Promise((resolveClose, rejectClose) => {
          server.close((error) => error ? rejectClose(error) : resolveClose());
        });
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    if (cleanupErrors.length) {
      throw new AggregateError(cleanupErrors, 'Failed to clean up browser test resources');
    }
  }
}

export async function saveEvidence(taskId, evidence, browserVersion) {
  const require = createRequire(new URL('../../package.json', import.meta.url));
  const { version: playwrightVersion } = require('playwright/package.json');
  const directory = resolve(repositoryRoot, 'work', taskId);
  await mkdir(directory, { recursive: true });
  await writeFile(
    resolve(directory, 'evidence.json'),
    `${JSON.stringify({
      ...evidence,
      versions: {
        node: process.version,
        playwright: playwrightVersion,
        chromium: browserVersion,
        platform: `${process.platform} ${process.arch}`,
      },
    }, null, 2)}\n`,
  );
}
