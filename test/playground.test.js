// Browser-execution test: loads the real webapp page in jsdom (scripts run),
// solves the math challenge, submits the form, and asserts the result text —
// including the regression where failure messages were erased by newChallenge().
// NOTE: webapp/ is git-ignored by owner decision (deployed separately), so this
// test runs only where the folder exists (locally) and skips in CI checkouts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';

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
  dom = await JSDOM.fromURL(`${base}/`, { resources: 'usable', runScripts: 'dangerously', pretendToBeVisual: true });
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

test('playground: correct math answer verifies after the timing trap', { skip: !hasWebapp && 'webapp/ is git-ignored; present locally only' }, async () => {
  const answer = solvePrompt();
  await sleep(2200);
  submit(answer);
  await sleep(150);
  const result = dom.window.document.querySelector('#play-result');
  assert.match(result.textContent, /Verified/, `result was: "${result.textContent}"`);
});

test('playground: wrong answer shows a failure message (not erased)', { skip: !hasWebapp && 'webapp/ is git-ignored; present locally only' }, async () => {
  const wrong = String(Number(solvePrompt()) + 1);
  await sleep(100);
  submit(wrong);
  await sleep(150);
  const result = dom.window.document.querySelector('#play-result');
  assert.match(result.textContent, /Not quite/, `result was: "${result.textContent}"`);
});
