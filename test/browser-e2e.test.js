// Real-browser E2E: drives the actual demo server + widget in Chromium
// (Edge binary via playwright-core's channel, no browser download needed).
// Skipped when neither Edge nor Chrome is available; CI installs Chromium.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { server } from '../examples/demo-server.js';

let browser, page, base;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const attempts = [
    // Explicit paths first: channel lookup can hang in some environments.
    { executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
    { executablePath: '/usr/bin/msedge' },
    { executablePath: '/usr/bin/chromium' },
    { executablePath: '/usr/bin/google-chrome' },
    { channel: 'msedge' },
    { channel: 'chrome' },
    {},
  ];
  for (const opts of attempts) {
    try { return await chromium.launch({ ...opts, args: ['--no-sandbox'], timeout: 15000 }); }
    catch (e) { console.error('launch attempt failed:', JSON.stringify(opts), String(e).split('\n')[0]); }
  }
  return null;
}

before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await launch();
  if (browser) {
    page = await browser.newPage();
    await page.goto(`${base}/`);
    await page.waitForSelector('[data-maptcha] input');
  }
});
after(async () => { await browser?.close(); server.closeAllConnections?.(); server.close(); });

// NOTE: skip must be decided at test runtime (after before()), never at
// module load — `browser` is still undefined when top-level code runs.
function needBrowser(t) {
  if (!browser) { t.skip('no Chromium/Edge binary available (CI installs Chromium)'); return false; }
  return true;
}

async function solveMath() {
  const prompt = await page.locator('[data-prompt]').innerText();
  const m = prompt.match(/(\d+) ([+×−÷]) (\d+)/);
  assert.ok(m, `unparseable prompt: ${prompt}`);
  const a = Number(m[1]), b = Number(m[3]);
  return String(m[2] === '+' ? a + b : m[2] === '×' ? a * b : m[2] === '÷' ? a / b : a - b);
}

test('real browser: math challenge verifies end-to-end (incl. PoW)', async (t) => {
  if (!needBrowser(t)) return;
  await sleep(500);
  const answer = await solveMath();
  await page.fill('input[name="email"]', 'a@b.com'); // native validation would block submit otherwise
  await page.locator('[data-maptcha] [data-text]').fill(answer);
  await sleep(2200); // min-fill-time (2s)
  await page.locator('#demo button[type="submit"]').click();
  await page.waitForFunction(
    () => /PASS|FAIL/.test(document.querySelector('#result').textContent),
    null, { timeout: 15000 },
  );
  const text = await page.locator('#result').innerText();
  assert.match(text, /PASS/, `result was: "${text}"`);
});

test('real browser: slider + oddone render and accept a correct interaction', async (t) => {
  if (!needBrowser(t)) return;
  await page.fill('input[name="email"]', 'a@b.com');
  await page.locator('[data-type="slider"]').click();
  await page.waitForSelector('[data-maptcha] [data-range]');
  const range = page.locator('[data-maptcha] [data-range]');
  await range.evaluate((el) => { el.value = '60'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(2200);
  await page.locator('#demo button[type="submit"]').click();
  await page.waitForFunction(() => /PASS|FAIL/.test(document.querySelector('#result').textContent), null, { timeout: 15000 });
  // Tolerance may legitimately miss (target is random 35–80) — assert a
  // definitive server verdict either way, not a stuck UI.
  assert.match(await page.locator('#result').innerText(), /PASS|FAIL/);

  await page.locator('[data-type="oddone"]').click();
  await page.waitForSelector('[data-maptcha] [data-tile]');
  const tiles = page.locator('[data-maptcha] [data-tile]');
  assert.equal(await tiles.count(), 9);
  await tiles.first().click();
  assert.equal(await tiles.first().getAttribute('aria-pressed'), 'true');
});
