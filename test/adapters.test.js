// Adapter integration tests: Express (real HTTP) and Next helpers (real
// Request/Response objects). These adapters were previously untested.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createMaptcha } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
import { maptchaRoutes, requireMaptcha } from '../src/express.js';
import { maptchaChallenge, maptchaVerify } from '../src/next.js';

const SECRET = 'test-secret-at-least-32-characters-long!!';
const fixed = () => 0; // math always "3 + 3 = ?" → answer 6

test('express adapter: challenge → guarded signup over HTTP (urlencoded)', async () => {
  const captcha = createMaptcha({ secret: SECRET, store: createMemoryStore(), minFillMs: 0, rng: fixed });
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use('/api/maptcha', maptchaRoutes(captcha, { purpose: 'signup' }));
  app.post('/signup', requireMaptcha(captcha, { purpose: 'signup' }), (req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const ch = await (await fetch(`${base}/api/maptcha/challenge`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'math' }),
    })).json();
    assert.equal(ch.ok, true);
    const form = new URLSearchParams({
      maptcha_challenge_id: ch.challengeId, maptcha_answer: '6', maptcha_website: '',
    });
    const res = await fetch(`${base}/signup`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    // Replay must fail (single-use through the adapter too).
    const replay = await fetch(`${base}/signup`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form,
    });
    assert.equal(replay.status, 400);
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});

test('next adapter: challenge + verify helpers with purpose binding', async () => {
  const captcha = createMaptcha({ secret: SECRET, store: createMemoryStore(), minFillMs: 0, rng: fixed });
  const mkReq = (body) => new Request('http://localhost/api/maptcha/challenge', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
    body: JSON.stringify(body),
  });
  const opts = { trustProxyIp: true, purpose: 'signup' };
  const chRes = await maptchaChallenge(captcha, mkReq({ type: 'math' }), opts);
  const ch = await chRes.json();
  assert.equal(ch.ok, true);
  assert.equal(chRes.headers.get('cache-control'), 'no-store');

  const okRes = await maptchaVerify(captcha, mkReq({
    maptcha_challenge_id: ch.challengeId, maptcha_answer: '6',
  }), opts);
  assert.equal(okRes.status, 200);
  assert.deepEqual(await okRes.json(), { ok: true });

  // Wrong purpose must fail even with the right answer.
  const ch2 = await (await maptchaChallenge(captcha, mkReq({ type: 'math' }), opts)).json();
  const badRes = await maptchaVerify(captcha, mkReq({
    maptcha_challenge_id: ch2.challengeId, maptcha_answer: '6',
  }), { trustProxyIp: true, purpose: 'login' });
  assert.equal(badRes.status, 400);
  assert.equal((await badRes.json()).reason, 'purpose_mismatch');
});
