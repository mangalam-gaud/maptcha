// Browser-execution test: loads the real webapp page in jsdom (scripts run),
// solves the math challenge, submits the form, and asserts the result text —
// including the regression where failure messages were erased by newChallenge().
// NOTE: webapp/ is tracked in git (since 1.2.x), so this test runs in CI too;
// the skip guard only applies if the folder is absent from a checkout.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { JSDOM, ResourceLoader } from 'jsdom';

// Same-origin only: the GSAP CDN scripts must never make this test flake
// (motion.js guards their absence). External resources resolve empty.
class LocalOnly extends ResourceLoader {
  fetch(url, options) {
    return url.startsWith(base) ? super.fetch(url, options) : Promise.resolve(Buffer.alloc(0));
  }
}

const hasWebapp = existsSync(join(new URL('../webapp', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'index.html'));

const ROOT = new URL('../webapp', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain', '.xml': 'text/xml', '.webmanifest': 'application/manifest+json' };

let server, base, dom;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
  if (!hasWebapp) return;
  server = createServer(async (req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    try {
      const data = await readFile(join(ROOT, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
      res.end(data);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  dom = await JSDOM.fromURL(`${base}/`, { resources: new LocalOnly(), runScripts: 'dangerously', pretendToBeVisual: true });
  await new Promise((resolve) => {
    if (dom.window.document.readyState === 'complete') resolve();
    else dom.window.addEventListener('load', resolve);
  });
  await sleep(300); // let deferred app.js run newChallenge('math')
});
after(() => { dom?.window.close(); server?.closeAllConnections?.(); server?.close(); });

function solvePrompt() {
  const text = dom.window.document.querySelector('#play-prompt').textContent;
  const m = text.match(/(\d+) ([+×−]) (\d+)/);
  assert.ok(m, `unparseable prompt: ${text}`);
  const a = Number(m[1]), b = Number(m[3]);
  return String(m[2] === '+' ? a + b : m[2] === '×' ? a * b : a - b);
}
function submit(value) {
  const doc = dom.window.document;
  const input = doc.querySelector('#play-answer');
  input.value = value;
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  doc.querySelector('#play-form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
}

test('playground: correct math answer verifies after the timing trap', { skip: !hasWebapp && 'webapp/ folder absent from this checkout' }, async () => {
  const answer = solvePrompt();
  await sleep(2200);
  submit(answer);
  await sleep(150);
  const result = dom.window.document.querySelector('#play-result');
  assert.match(result.textContent, /Verified/, `result was: "${result.textContent}"`);
});

test('playground: wrong answer shows a failure message (not erased)', { skip: !hasWebapp && 'webapp/ folder absent from this checkout' }, async () => {
  const wrong = String(Number(solvePrompt()) + 1);
  await sleep(100);
  submit(wrong);
  await sleep(150);
  const result = dom.window.document.querySelector('#play-result');
  assert.match(result.textContent, /Not quite/, `result was: "${result.textContent}"`);
});

const clickTab = (type) => dom.window.document.querySelector(`[data-type="${type}"]`).click();
const skipOpts = { skip: !hasWebapp && 'webapp/ folder absent from this checkout' };

test('playground: word type renders radio options and answers', skipOpts, async () => {
  clickTab('word');
  await sleep(100);
  const doc = dom.window.document;
  const radios = doc.querySelectorAll('input[name="word-pick"]');
  assert.equal(radios.length, 6);
  radios[0].checked = true;
  radios[0].dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  await sleep(2100); // timing trap
  doc.querySelector('#play-form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await sleep(150);
  const text = doc.querySelector('#play-result').textContent;
  assert.match(text, /Verified|Not quite/, `result was: "${text}"`);
});

test('playground: shapes empty submit is a friendly validation, tiles toggle', skipOpts, async () => {
  clickTab('shapes');
  await sleep(100);
  const doc = dom.window.document;
  const tiles = doc.querySelectorAll('[data-tile]');
  assert.equal(tiles.length, 9);
  doc.querySelector('#play-form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); // empty selection → guidance, not a consumed failure
  await sleep(150);
  assert.match(doc.querySelector('#play-result').textContent, /Select at least one/);
  tiles[0].click();
  assert.equal(tiles[0].getAttribute('aria-pressed'), 'true');
});

test('playground: code type renders a canvas', skipOpts, async () => {
  clickTab('code');
  await sleep(150);
  assert.ok(dom.window.document.querySelector('#play-visual canvas'), 'canvas missing');
  assert.match(dom.window.document.querySelector('#play-prompt').textContent, /characters/);
});

test('totp demo: secret shown, wrong code handled gracefully', skipOpts, async () => {
  const doc = dom.window.document;
  const secret = doc.querySelector('#totp-secret').textContent;
  assert.match(secret, /^[A-Z2-7 ]{20,}$/, `secret was: "${secret}"`);
  doc.querySelector('#totp-input').value = '000000';
  doc.querySelector('#totp-form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await sleep(300);
  const text = doc.querySelector('#totp-result').textContent;
  assert.match(text, /Wrong|WebCrypto|Verified/, `result was: "${text}"`);
});

test('playground: slider renders range + piece, oddone selects single tile', skipOpts, async () => {
  const doc = dom.window.document;
  clickTab('slider');
  await sleep(150);
  assert.ok(doc.querySelector('[data-piece]'), 'slider piece missing');
  const range = doc.querySelector('#play-answer[type="range"]');
  assert.ok(range, 'slider range missing');
  range.value = '55';
  range.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  assert.match(doc.querySelector('[data-piece]').getAttribute('style') || '', /55%/);
  clickTab('oddone');
  await sleep(100);
  const tiles = doc.querySelectorAll('[data-tile]');
  assert.equal(tiles.length, 9);
  tiles[3].click();
  assert.equal(tiles[3].getAttribute('aria-pressed'), 'true');
  await sleep(2100); // timing trap
  doc.querySelector('#play-form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
  await sleep(150);
  assert.match(doc.querySelector('#play-result').textContent, /Verified|Not quite/);
});

test('copy buttons: fallback engages when clipboard is unavailable', skipOpts, async () => {
  const doc = dom.window.document;
  const btn = doc.querySelector('[data-copy]');
  btn.click();
  await sleep(150);
  assert.notEqual(btn.textContent, 'Copy', 'button should show Copied/Selected/fallback state');
});
