import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMaptcha, powValid } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';

const SECRET = 'test-secret-at-least-32-characters-long!!';

function setup(overrides = {}) {
  let t = 1_000_000;
  const captcha = createMaptcha({
    secret: SECRET,
    store: createMemoryStore({ now: () => t }),
    now: () => t,
    minFillMs: 0,
    ...overrides,
  });
  return { captcha, advance: (ms) => { t += ms; } };
}

// Deterministic question: rng() = 0 -> kind 0, a=3, b=3 -> "3 + 3 = ?", answer "6"
const fixedRng = () => 0;

test('refuses a short or missing secret', () => {
  assert.throws(() => createMaptcha({ secret: 'short', store: createMemoryStore() }), /32 characters/);
  assert.throws(() => createMaptcha({ secret: '', store: createMemoryStore() }), /32 characters/);
});

test('issue returns a question but never the answer', async () => {
  const { captcha } = setup({ rng: fixedRng });
  const ch = await captcha.issue({ ip: '1.2.3.4' });
  assert.equal(ch.ok, true);
  assert.equal(ch.question, '3 + 3 = ?');
  assert.ok(!('answer' in ch));
  assert.match(ch.challengeId, /^[0-9a-f]{32}$/);
});

test('correct answer verifies exactly once (replay fails)', async () => {
  const { captcha } = setup({ rng: fixedRng });
  const ch = await captcha.issue({ ip: '1.2.3.4' });
  assert.deepEqual(await captcha.verify({ challengeId: ch.challengeId, answer: '6', ip: '1.2.3.4' }), { ok: true });
  const replay = await captcha.verify({ challengeId: ch.challengeId, answer: '6', ip: '1.2.3.4' });
  assert.deepEqual(replay, { ok: false, reason: 'not_found' });
});

test('wrong answer is rejected and the challenge is consumed', async () => {
  const { captcha } = setup({ rng: fixedRng });
  const ch = await captcha.issue({ ip: '1.2.3.4' });
  assert.deepEqual(
    await captcha.verify({ challengeId: ch.challengeId, answer: '7', ip: '1.2.3.4' }),
    { ok: false, reason: 'wrong_answer' },
  );
  const retry = await captcha.verify({ challengeId: ch.challengeId, answer: '6', ip: '1.2.3.4' });
  assert.equal(retry.ok, false);
});

test('expired challenge is rejected', async () => {
  const { captcha, advance } = setup({ rng: fixedRng, ttlMs: 1000 });
  const ch = await captcha.issue({ ip: '1.2.3.4' });
  advance(1001);
  assert.deepEqual(
    await captcha.verify({ challengeId: ch.challengeId, answer: '6', ip: '1.2.3.4' }),
    { ok: false, reason: 'expired' },
  );
});

test('too-fast submit is rejected (timing trap)', async () => {
  const { captcha } = setup({ rng: fixedRng, minFillMs: 2000 });
  const ch = await captcha.issue({ ip: '1.2.3.4' });
  assert.deepEqual(
    await captcha.verify({ challengeId: ch.challengeId, answer: '6', ip: '1.2.3.4' }),
    { ok: false, reason: 'too_fast' },
  );
});

test('ip binding rejects a different IP', async () => {
  const { captcha } = setup({ rng: fixedRng, bindIp: true });
  const ch = await captcha.issue({ ip: '1.2.3.4' });
  assert.deepEqual(
    await captcha.verify({ challengeId: ch.challengeId, answer: '6', ip: '9.9.9.9' }),
    { ok: false, reason: 'ip_mismatch' },
  );
});

test('proof-of-work: valid nonce passes, invalid fails', async () => {
  const { captcha } = setup({ rng: fixedRng, powBits: 10 });
  const ch = await captcha.issue({ ip: '1.2.3.4' });
  assert.ok(ch.pow.salt);
  let nonce = -1;
  while (!powValid(ch.challengeId, ch.pow.salt, String(++nonce), ch.pow.bits)) { /* search */ }
  assert.deepEqual(
    await captcha.verify({ challengeId: ch.challengeId, answer: '6', ip: '1.2.3.4', powNonce: String(nonce) }),
    { ok: true },
  );
  const ch2 = await captcha.issue({ ip: '1.2.3.4' });
  assert.deepEqual(
    await captcha.verify({ challengeId: ch2.challengeId, answer: '6', ip: '1.2.3.4', powNonce: 'definitely-wrong' }),
    { ok: false, reason: 'pow_failed' },
  );
});

test('issue rate limit', async () => {
  const { captcha } = setup({ rng: fixedRng, issueLimit: 2 });
  assert.equal((await captcha.issue({ ip: '5.5.5.5' })).ok, true);
  assert.equal((await captcha.issue({ ip: '5.5.5.5' })).ok, true);
  assert.deepEqual(await captcha.issue({ ip: '5.5.5.5' }), { ok: false, reason: 'rate_limited' });
});
