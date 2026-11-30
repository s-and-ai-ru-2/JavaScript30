import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = resolve(__dirname, '../..');
const evidenceDir = resolve(projectRoot, 'work/R57-T021');
const pagePath = '/26 - Stripe Follow Along Nav/index-START.html';
const host = '127.0.0.1';

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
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

async function openPage(context, baseUrl, pageErrors) {
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/*', route => {
    const reqUrl = new URL(route.request().url());
    if (reqUrl.origin === baseUrl) {
      return route.continue();
    }
    // Stub external requests cleanly
    if (reqUrl.pathname.endsWith('.png') || reqUrl.pathname.endsWith('.jpg') || reqUrl.hostname.includes('clearbit')) {
      return route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
      });
    }
    return route.abort();
  });
  await page.goto(baseUrl + encodeURI(pagePath), { waitUntil: 'domcontentloaded' });
  return page;
}

const results = {
  task: 'R57-T021',
  baseline: 'The START page had an empty script: dropdowns did not open on hover or keyboard focus, dropdown sublinks were unreachable by keyboard, and the bio image lacked an alt attribute.',
  expected: {
    keyboardFocus: 'All 16 navigation controls are reachable by Tab in natural DOM order with visible :focus-visible outlines and no positive tabindex.',
    dropdownActivation: 'Dropdowns open and close on focusin/focusout, the follow-along background tracks dropdown coordinates, Enter activates links, and Escape dismisses open dropdowns.',
    imageAccessibility: 'The bio image provides an accessible alt attribute.',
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
    const page = await openPage(context, server.baseUrl, pageErrors);

    // 1. Accessibility & DOM Structure Checks
    const imgAlt = await page.locator('.bio img').getAttribute('alt');
    assert.ok(imgAlt && imgAlt.trim().length > 0, 'Bio image must have non-empty alt text');

    const positiveTabindexCount = await page.locator('[tabindex]:not([tabindex^="-"]):not([tabindex="0"])').count();
    assert.equal(positiveTabindexCount, 0, 'No positive tabindex may be introduced');

    const totalLinks = await page.locator('nav.top a').count();
    assert.equal(totalLinks, 16, 'Navigation must contain all 16 links');

    // 2. Initial state: dropdownBackground is closed
    const initialBgState = await page.evaluate(() => {
      const bg = document.querySelector('.dropdownBackground');
      return {
        hasOpenClass: bg.classList.contains('open'),
        opacity: getComputedStyle(bg).opacity
      };
    });
    assert.equal(initialBgState.hasOpenClass, false, 'Dropdown background should not have open class initially');
    assert.equal(initialBgState.opacity, '0', 'Dropdown background should have 0 opacity initially');

    // 3. Tab 1: Reaches "About Me" anchor
    await page.keyboard.press('Tab');
    const aboutMeFocus = await page.evaluate(() => {
      const el = document.activeElement;
      const li = el?.closest('li');
      const bg = document.querySelector('.dropdownBackground');
      const dropdown = li?.querySelector('.dropdown');
      const ddRect = dropdown.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        text: el?.textContent?.trim(),
        isFocusVisible: el?.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
        liHasTriggerEnter: li?.classList.contains('trigger-enter'),
        bgHasOpen: bg.classList.contains('open'),
        widthMatch: Math.abs(parseFloat(bg.style.width) - ddRect.width) < 2,
        heightMatch: Math.abs(parseFloat(bg.style.height) - ddRect.height) < 2,
        hasTransform: bg.style.transform.startsWith('translate(')
      };
    });
    assert.equal(aboutMeFocus.text, 'About Me', 'Tab 1 must focus About Me');
    assert.equal(aboutMeFocus.isFocusVisible, true, 'About Me must match :focus-visible');
    assert.equal(aboutMeFocus.outlineStyle, 'solid', 'Focus outline must be solid');
    assert.equal(aboutMeFocus.outlineWidth, '3px', 'Focus outline must be 3px');
    assert.equal(aboutMeFocus.liHasTriggerEnter, true, 'About Me li must receive trigger-enter on focus');
    assert.equal(aboutMeFocus.bgHasOpen, true, 'Dropdown background must receive open class on focus');
    assert.equal(aboutMeFocus.widthMatch, true, 'Dropdown background width must match About Me dropdown width');
    assert.equal(aboutMeFocus.heightMatch, true, 'Dropdown background height must match About Me dropdown height');
    assert.equal(aboutMeFocus.hasTransform, true, 'Dropdown background must have translate transform applied');

    // 4. Tab 2: Reaches "Courses" anchor
    await page.keyboard.press('Tab');
    const coursesFocus = await page.evaluate(() => {
      const el = document.activeElement;
      const li = el?.closest('li');
      const aboutMeLi = document.querySelector('.cool > li:nth-child(1)');
      const bg = document.querySelector('.dropdownBackground');
      const dropdown = li?.querySelector('.dropdown');
      const ddRect = dropdown.getBoundingClientRect();
      return {
        text: el?.textContent?.trim(),
        aboutMeClosed: !aboutMeLi.classList.contains('trigger-enter'),
        coursesOpen: li.classList.contains('trigger-enter'),
        bgOpen: bg.classList.contains('open'),
        widthMatch: Math.abs(parseFloat(bg.style.width) - ddRect.width) < 2,
        heightMatch: Math.abs(parseFloat(bg.style.height) - ddRect.height) < 2,
        hasTransform: bg.style.transform.startsWith('translate(')
      };
    });
    assert.equal(coursesFocus.text, 'Courses', 'Tab 2 must focus Courses');
    assert.equal(coursesFocus.aboutMeClosed, true, 'About Me dropdown must close when focus moves to Courses');
    assert.equal(coursesFocus.coursesOpen, true, 'Courses dropdown must open on focus');
    assert.equal(coursesFocus.bgOpen, true, 'Dropdown background must stay open');
    assert.equal(coursesFocus.widthMatch, true, 'Dropdown background width must match Courses dropdown width');
    assert.equal(coursesFocus.heightMatch, true, 'Dropdown background height must match Courses dropdown height');
    assert.equal(coursesFocus.hasTransform, true, 'Dropdown background must translate to Courses position');

    // 5. Tab 3: Enters Courses dropdown -> First course link "React For Beginners"
    await page.keyboard.press('Tab');
    const firstCourseFocus = await page.evaluate(() => {
      const el = document.activeElement;
      const coursesLi = document.querySelector('.cool > li:nth-child(2)');
      const bg = document.querySelector('.dropdownBackground');
      const cs = getComputedStyle(el);
      return {
        text: el?.textContent?.trim(),
        href: el?.getAttribute('href'),
        coursesStillOpen: coursesLi.classList.contains('trigger-enter'),
        bgStillOpen: bg.classList.contains('open'),
        isFocusVisible: el?.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth
      };
    });
    assert.equal(firstCourseFocus.text, 'React For Beginners', 'Tab 3 must focus first course link');
    assert.equal(firstCourseFocus.coursesStillOpen, true, 'Courses dropdown must stay open while tabbing inside');
    assert.equal(firstCourseFocus.bgStillOpen, true, 'Background must stay open while tabbing inside');
    assert.equal(firstCourseFocus.isFocusVisible, true, 'Course link must match :focus-visible');
    assert.equal(firstCourseFocus.outlineStyle, 'solid', 'Course link focus outline must be solid');
    assert.equal(firstCourseFocus.outlineWidth, '3px', 'Course link focus outline must be 3px');

    // 6. Keyboard activation test on focused course link via Enter key
    await page.evaluate(() => {
      window.__courseActivated = false;
      document.querySelector('.courses a').addEventListener('click', (e) => {
        e.preventDefault();
        window.__courseActivated = true;
      }, { once: true });
    });
    await page.keyboard.press('Enter');
    const wasCourseActivated = await page.evaluate(() => window.__courseActivated);
    assert.equal(wasCourseActivated, true, 'Enter key must activate the focused course link');

    // 7. Tab through remaining 8 course links
    const expectedCourses = [
      'ES6 For Everyone',
      'Learn Node',
      'Sublime Text Power User',
      'What The Flexbox?!',
      'CSS Grid',
      'Learn Redux',
      'Command Line Power User',
      'Mastering Markdown'
    ];
    for (const expectedTitle of expectedCourses) {
      await page.keyboard.press('Tab');
      const current = await page.evaluate(() => ({
        text: document.activeElement?.textContent?.trim(),
        coursesStillOpen: document.querySelector('.cool > li:nth-child(2)').classList.contains('trigger-enter')
      }));
      assert.equal(current.text, expectedTitle, `Expected focus on course link "${expectedTitle}"`);
      assert.equal(current.coursesStillOpen, true, 'Courses dropdown must remain open during course tab traversal');
    }

    // 8. Tab past Mastering Markdown -> Reaches "Other Links" anchor
    await page.keyboard.press('Tab');
    const otherLinksFocus = await page.evaluate(() => {
      const el = document.activeElement;
      const coursesLi = document.querySelector('.cool > li:nth-child(2)');
      const otherLi = document.querySelector('.cool > li:nth-child(3)');
      const bg = document.querySelector('.dropdownBackground');
      const ddRect = otherLi.querySelector('.dropdown').getBoundingClientRect();
      return {
        text: el?.textContent?.trim(),
        coursesClosed: !coursesLi.classList.contains('trigger-enter'),
        otherOpen: otherLi.classList.contains('trigger-enter'),
        bgOpen: bg.classList.contains('open'),
        widthMatch: Math.abs(parseFloat(bg.style.width) - ddRect.width) < 2,
        heightMatch: Math.abs(parseFloat(bg.style.height) - ddRect.height) < 2,
        hasTransform: bg.style.transform.startsWith('translate(')
      };
    });
    assert.equal(otherLinksFocus.text, 'Other Links', 'Tab must reach Other Links');
    assert.equal(otherLinksFocus.coursesClosed, true, 'Courses dropdown must close when focus moves to Other Links');
    assert.equal(otherLinksFocus.otherOpen, true, 'Other Links dropdown must open');
    assert.equal(otherLinksFocus.bgOpen, true, 'Background must stay open');
    assert.equal(otherLinksFocus.widthMatch, true, 'Background width must match Other Links dropdown');
    assert.equal(otherLinksFocus.heightMatch, true, 'Background height must match Other Links dropdown');
    assert.equal(otherLinksFocus.hasTransform, true, 'Dropdown background must translate to Other Links position');

    // 9. Tab into Other Links -> "Twitter" button link
    await page.keyboard.press('Tab');
    const twitterFocus = await page.evaluate(() => {
      const el = document.activeElement;
      const otherLi = document.querySelector('.cool > li:nth-child(3)');
      const cs = getComputedStyle(el);
      return {
        text: el?.textContent?.trim(),
        isButton: el?.classList.contains('button'),
        otherStillOpen: otherLi.classList.contains('trigger-enter'),
        isFocusVisible: el?.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth
      };
    });
    assert.equal(twitterFocus.text, 'Twitter', 'Tab must focus Twitter button');
    assert.equal(twitterFocus.isButton, true, 'Twitter link must have .button class');
    assert.equal(twitterFocus.otherStillOpen, true, 'Other Links dropdown must stay open');
    assert.equal(twitterFocus.isFocusVisible, true, 'Button link must match :focus-visible');
    assert.equal(twitterFocus.outlineStyle, 'solid', 'Button link outline must be solid');

    // Keyboard activation on Twitter button via Enter
    await page.evaluate(() => {
      window.__twitterActivated = false;
      document.querySelector('.dropdown3 a[href*="twitter"]').addEventListener('click', (e) => {
        e.preventDefault();
        window.__twitterActivated = true;
      }, { once: true });
    });
    await page.keyboard.press('Enter');
    const wasTwitterActivated = await page.evaluate(() => window.__twitterActivated);
    assert.equal(wasTwitterActivated, true, 'Enter key must activate the focused Twitter button');

    // 10. Tab through remaining Other Links
    const otherButtons = ['Facebook', 'Blog', 'Course Catalog'];
    for (const btnText of otherButtons) {
      await page.keyboard.press('Tab');
      const activeText = await page.evaluate(() => document.activeElement?.textContent?.trim());
      assert.equal(activeText, btnText, `Expected focus on button link "${btnText}"`);
    }

    // 11. Tab past Course Catalog -> Exits navigation
    await page.keyboard.press('Tab');
    const exitState = await page.evaluate(() => {
      const otherLi = document.querySelector('.cool > li:nth-child(3)');
      const bg = document.querySelector('.dropdownBackground');
      return {
        activeIsNav: Boolean(document.activeElement?.closest('nav.top')),
        otherClosed: !otherLi.classList.contains('trigger-enter'),
        bgOpen: bg.classList.contains('open')
      };
    });
    assert.equal(exitState.activeIsNav, false, 'Focus must move outside nav when tabbing past last control');
    assert.equal(exitState.otherClosed, true, 'Other Links dropdown must close on blur/focusout');
    assert.equal(exitState.bgOpen, false, 'Dropdown background must close on blur/focusout');

    // 12. Escape key dismissal test
    await page.locator('.cool > li:nth-child(2) > a').focus();
    const beforeEscape = await page.evaluate(() => {
      const coursesLi = document.querySelector('.cool > li:nth-child(2)');
      const bg = document.querySelector('.dropdownBackground');
      return {
        coursesOpen: coursesLi.classList.contains('trigger-enter'),
        bgOpen: bg.classList.contains('open')
      };
    });
    assert.equal(beforeEscape.coursesOpen, true, 'Courses dropdown must open when focused');
    assert.equal(beforeEscape.bgOpen, true, 'Dropdown background must open');

    await page.keyboard.press('Escape');
    const afterEscape = await page.evaluate(() => {
      const coursesLi = document.querySelector('.cool > li:nth-child(2)');
      const bg = document.querySelector('.dropdownBackground');
      const activeText = document.activeElement?.textContent?.trim();
      return {
        coursesClosed: !coursesLi.classList.contains('trigger-enter'),
        bgClosed: !bg.classList.contains('open'),
        activeText
      };
    });
    assert.equal(afterEscape.coursesClosed, true, 'Escape must close the dropdown');
    assert.equal(afterEscape.bgClosed, true, 'Escape must close the dropdown background');
    assert.equal(afterEscape.activeText, 'Courses', 'Escape must retain focus on trigger link');

    // 13. Reverse tab traversal (Shift+Tab)
    await page.keyboard.press('Shift+Tab');
    const reverseFocus = await page.evaluate(() => {
      const el = document.activeElement;
      const aboutMeLi = document.querySelector('.cool > li:nth-child(1)');
      const bg = document.querySelector('.dropdownBackground');
      return {
        text: el?.textContent?.trim(),
        aboutMeOpen: aboutMeLi.classList.contains('trigger-enter'),
        bgOpen: bg.classList.contains('open')
      };
    });
    assert.equal(reverseFocus.text, 'About Me', 'Shift+Tab must move focus backwards to About Me');
    assert.equal(reverseFocus.aboutMeOpen, true, 'About Me dropdown must open on reverse focus');
    assert.equal(reverseFocus.bgOpen, true, 'Dropdown background must open on reverse focus');

    // Verify 0 unexpected page errors
    assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);

    results.actual = {
      imageAlt: imgAlt,
      totalLinks,
      positiveTabindexCount,
      tabTraversalVerified: true,
      focusVisibleVerified: true,
      enterActivationVerified: true,
      escapeDismissalVerified: true,
      reverseTraversalVerified: true,
      dropdownCoordsTrackingVerified: true,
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
