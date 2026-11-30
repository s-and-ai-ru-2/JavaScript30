import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T050');
const pagePath = '/23 - Speech Synthesis/index-START.html';
const host = '127.0.0.1';
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml'
};

async function startServer(overrides = {}) {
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
    if (Object.hasOwn(overrides, decodedPath)) {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(overrides[decodedPath]);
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
  const baseUrl = 'http://' + host + ':' + server.address().port;
  const readiness = await fetch(baseUrl + '/__health');
  assert.equal(readiness.status, 200, 'local server readiness endpoint should respond');
  return {
    baseUrl,
    close: () => new Promise(resolveClose => server.close(resolveClose))
  };
}

async function addSpeechStub(context) {
  await context.addInitScript(() => {
    window.__speechCalls = { spoken: [], cancels: 0 };
    const availableVoices = [
      { name: 'English Test Voice', lang: 'en-US' },
      { name: 'French Test Voice', lang: 'fr-FR' }
    ];
    class TestUtterance {
      constructor() {
        this.text = '';
        this.rate = 1;
        this.pitch = 1;
        this.voice = null;
      }
    }
    class TestSpeechSynthesis extends EventTarget {
      getVoices() {
        return availableVoices;
      }
      speak(utterance) {
        window.__speechCalls.spoken.push({
          text: utterance.text,
          rate: utterance.rate,
          pitch: utterance.pitch,
          voice: utterance.voice ? utterance.voice.name : null
        });
      }
      cancel() {
        window.__speechCalls.cancels += 1;
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      configurable: true,
      value: TestUtterance
    });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: new TestSpeechSynthesis()
    });
  });
}

async function openPage(context, baseUrl, pageErrors) {
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/*', route => {
    const requestUrl = new URL(route.request().url());
    return requestUrl.origin === baseUrl ? route.continue() : route.abort();
  });
  await page.goto(baseUrl + encodeURI(pagePath), { waitUntil: 'load' });
  return page;
}

const results = {
  task: 'R57-T050',
  baseline: 'The base START page rendered the voice controls but had no voiceschanged, Speak, Stop, or option event listeners.',
  expected: {
    visibleControls: ['#voices', '#stop', '#speak'],
    englishVoiceOption: 'English Test Voice (en-US)',
    speakClick: 'Calls speechSynthesis.speak once with the current text, rate, and selected voice.',
    stopClick: 'Cancels speech without starting another utterance.',
    mutation: 'Removing the Speak click binding makes the behavioral assertion fail with 0 calls instead of 1.',
    pageErrors: []
  }
};

let browser;
const servers = [];
try {
  const mainServer = await startServer();
  servers.push(mainServer);
  browser = await chromium.launch({ headless: true });
  const playwrightVersion = require('playwright/package.json').version;
  results.toolVersions = {
    node: process.version,
    playwright: playwrightVersion,
    chromium: browser.version()
  };

  const pageErrors = [];
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  try {
    await addSpeechStub(context);
    const page = await openPage(context, mainServer.baseUrl, pageErrors);
    for (const selector of results.expected.visibleControls) {
      assert.equal(await page.locator(selector).isVisible(), true, selector + ' should be visible');
    }
    await page.evaluate(() => {
      window.speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    });
    const voiceOptions = await page.locator('#voices option').allTextContents();
    assert.ok(voiceOptions.includes(results.expected.englishVoiceOption));
    assert.equal(voiceOptions.some(text => text.includes('French Test Voice')), false);
    await page.locator('#voices').selectOption('English Test Voice');
    await page.locator('input[name="rate"]').evaluate(element => {
      element.value = '1.7';
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('textarea[name="text"]').evaluate(element => {
      element.value = 'A tested phrase.';
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const beforeSpeak = await page.evaluate(() => window.__speechCalls.spoken.length);
    await page.locator('#speak').click();
    const afterSpeak = await page.evaluate(() => ({
      spoken: window.__speechCalls.spoken,
      cancels: window.__speechCalls.cancels
    }));
    assert.equal(afterSpeak.spoken.length, beforeSpeak + 1, 'Speak should start one utterance');
    assert.deepEqual(afterSpeak.spoken.at(-1), {
      text: 'A tested phrase.',
      rate: '1.7',
      pitch: 1,
      voice: 'English Test Voice'
    });

    const speakCount = afterSpeak.spoken.length;
    const cancelCount = afterSpeak.cancels;
    await page.locator('#stop').click();
    const afterStop = await page.evaluate(() => ({
      spokenCount: window.__speechCalls.spoken.length,
      cancels: window.__speechCalls.cancels
    }));
    assert.equal(afterStop.spokenCount, speakCount, 'Stop should not start another utterance');
    assert.equal(afterStop.cancels, cancelCount + 1, 'Stop should cancel current speech');
    assert.deepEqual(pageErrors, [], 'page should not throw unexpected errors');
    results.actual = {
      voiceOptions,
      spoken: afterSpeak.spoken.at(-1),
      stop: afterStop
    };
  } finally {
    await context.close();
  }

  const sourceHtml = await readFile(resolve(projectRoot, pagePath.replace(/^\/+/, '')), 'utf8');
  const binding = "speakButton.addEventListener('click', toggle);";
  assert.ok(sourceHtml.includes(binding), 'correct page should contain the Speak binding used by the mutation');
  const brokenHtml = sourceHtml.replace(binding, '/* R57-T050 mutation: Speak click binding removed. */');
  const mutationServer = await startServer({ [pagePath]: brokenHtml });
  servers.push(mutationServer);
  const mutationErrors = [];
  const mutationContext = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  let mutationSpeakCount = -1;
  try {
    await addSpeechStub(mutationContext);
    const page = await openPage(mutationContext, mutationServer.baseUrl, mutationErrors);
    await page.locator('#speak').click();
    mutationSpeakCount = await page.evaluate(() => window.__speechCalls.spoken.length);

    let caughtByBehaviorAssertion = false;
    let assertionMessage = '';
    try {
      assert.equal(mutationSpeakCount, 1, 'Speak should start one utterance');
    } catch (error) {
      caughtByBehaviorAssertion = error.actual === 0 && error.expected === 1;
      assertionMessage = error.message;
    }
    assert.equal(caughtByBehaviorAssertion, true, 'deliberate binding removal should fail the normal behavior assertion');
    assert.equal(mutationSpeakCount, 0, 'mutated fixture should not call speechSynthesis.speak');
    assert.deepEqual(mutationErrors, [], 'mutation should be detected by behavior, not a page error');
    results.mutation = {
      fixture: 'in-memory response with only the Speak click listener removed',
      speakCalls: mutationSpeakCount,
      normalAssertionWouldFail: caughtByBehaviorAssertion,
      assertionMessage
    };
  } finally {
    await mutationContext.close();
  }

  results.outcome = 'passed';
} catch (error) {
  results.outcome = 'failed';
  results.error = error.message;
  throw error;
} finally {
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(resolve(evidenceDir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  if (browser) await browser.close();
  for (const server of servers) await server.close();
  console.log(JSON.stringify(results, null, 2));
}
