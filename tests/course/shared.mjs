import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
]);

async function serveFile(request, response) {
  const requestUrl = new URL(request.url, "http://127.0.0.1");
  const relativePath = decodeURIComponent(requestUrl.pathname).replace(/^\/+/, "");
  const filePath = path.resolve(root, relativePath);

  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  try {
    const contents = await readFile(filePath);
    response.writeHead(200, {
      "content-type": contentTypes.get(path.extname(filePath)) ?? "application/octet-stream",
    });
    response.end(contents);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      response.writeHead(404).end("Not found");
      return;
    }

    console.error(`Unable to serve ${filePath}`, error);
    response.writeHead(500).end("Internal server error");
  }
}

export async function runCheck({ taskId, pagePath, baseline, inputs, expected, test }) {
  const evidencePath = path.join(root, "work", taskId);
  const pageErrors = [];
  let server;
  let browser;
  let context;
  let actual = null;
  let failure = null;
  let serverUrl = null;
  let browserVersion = null;
  let passed = false;

  try {
    server = createServer((request, response) => {
      void serveFile(request, response);
    });
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    const { port } = server.address();
    serverUrl = `http://127.0.0.1:${port}`;
    const readiness = await fetch(`${serverUrl}${pagePath}`);
    assert.equal(readiness.status, 200, `Local server did not serve ${pagePath}`);

    browser = await chromium.launch({ headless: true });
    browserVersion = browser.version();
    context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    context.on("page", (page) => {
      page.on("pageerror", (error) => pageErrors.push(error.message));
    });

    actual = await test({ context, serverUrl, pageErrors });
    assert.deepEqual(pageErrors, [], "Unexpected uncaught page errors");
    passed = true;
  } catch (error) {
    failure = {
      name: error.name,
      message: error.message,
    };
    throw error;
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }

    await mkdir(evidencePath, { recursive: true });
    await writeFile(
      path.join(evidencePath, "results.json"),
      `${JSON.stringify(
        {
          taskId,
          pagePath,
          baseline,
          inputs,
          expected,
          actual,
          pageErrors,
          passed,
          failure,
          toolVersions: {
            node: process.version,
            playwrightChromium: browserVersion,
          },
        },
        null,
        2
      )}\n`
    );
  }
}

export { assert };
