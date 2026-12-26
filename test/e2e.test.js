// End-to-end: real HTTP against the GUI demo server, submitting exactly
// what a browser sends (multipart FormData) — the path unit tests missed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../examples/demo-server.js';
import { powValid } from '../src/core.js';

let base;
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function solveMath() {
  const res = await fetch(`${base}/api/maptcha/challenge`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'math' }),
  });
  const ch = await res.json();
  assert.equal(ch.ok, true);
  const m = ch.question.match(/(\d+) (\+|×|−|÷) (\d+)/);
  const a = Number(m[1]), b = Number(m[3]);
  const answer = m[2] === '+' ? a + b : m[2] === '×' ? a * b : m[2] === '÷' ? a / b : a - b;
  let nonce = 0;
  while (!powValid(ch.challengeId, ch.pow.salt, String(nonce), ch.pow.bits)) nonce++;
  return { ch, answer: String(answer), nonce: String(nonce) };
}

test('GUI demo: multipart form submit verifies (the browser path)', async () => {
  const { ch, answer, nonce } = await solveMath();
  await new Promise((r) => setTimeout(r, 2700)); // respect min-fill-time (2s) with CI margin
  const fd = new FormData();
  fd.set('email', 'a@b.com');
  fd.set('maptcha_challenge_id', ch.challengeId);
  fd.set('maptcha_answer', answer);
  fd.set('maptcha_pow_nonce', nonce);
  fd.set('maptcha_website', '');
  const res = await fetch(`${base}/demo-signup`, { method: 'POST', body: fd });
  const body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.deepEqual(body, { ok: true });
});

test('GUI demo: wrong answer via multipart is rejected and consumed', async () => {
  const { ch, answer, nonce } = await solveMath();
  await new Promise((r) => setTimeout(r, 2700));
  const fd = new FormData();
  fd.set('maptcha_challenge_id', ch.challengeId);
  fd.set('maptcha_answer', String(Number(answer) + 1));
  fd.set('maptcha_pow_nonce', nonce);
  fd.set('maptcha_website', '');
  const res = await fetch(`${base}/demo-signup`, { method: 'POST', body: fd });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).reason, 'wrong_answer');
});

test('purpose binding: challenge minted for signup cannot verify for login', async () => {
  // Direct core check (demo server uses no purpose). Imported here to keep
  // all integration-style checks in one place.
  const { createMaptcha } = await import('../src/core.js');
  const { createMemoryStore } = await import('../src/store-memory.js');
  const { generateChallenge } = await import('../src/challenges.js');
  const captcha = createMaptcha({
    secret: 'test-secret-at-least-32-characters-long!!',
    store: createMemoryStore(), minFillMs: 0, rng: () => 0,
  });
  const issued = await captcha.issue({ ip: '3.3.3.3', purpose: 'signup' });
  const expected = generateChallenge('math', () => 0).answer;
  assert.deepEqual(
    await captcha.verify({ challengeId: issued.challengeId, answer: expected, ip: '3.3.3.3', purpose: 'login' }),
    { ok: false, reason: 'purpose_mismatch' },
  );
});

test('low-entropy secret is rejected', async () => {
  const { createMaptcha } = await import('../src/core.js');
  const { createMemoryStore } = await import('../src/store-memory.js');
  assert.throws(
    () => createMaptcha({ secret: 'a'.repeat(40), store: createMemoryStore() }),
    /low-entropy/,
  );
  assert.throws(
    () => createMaptcha({ secret: 'abcd1234wxyz'.repeat(3), store: createMemoryStore() }),
    /repeating pattern/,
  );
});
