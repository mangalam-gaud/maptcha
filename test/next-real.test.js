// Real Next.js runtime test: exercises the helpers with next/server's
// NextRequest (not a plain fetch Request). Skipped when `next` is not
// installed locally; CI has a dedicated job that installs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMaptcha } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
import { maptchaChallenge, maptchaVerify } from '../src/next.js';

let NextRequest;
try {
  ({ NextRequest } = await import('next/server'));
} catch {
  NextRequest = null;
}

test('next adapter with real NextRequest', { skip: !NextRequest && 'next not installed (CI job installs it)' }, async () => {
  const captcha = createMaptcha({
    secret: 'test-secret-at-least-32-characters-long!!',
    store: createMemoryStore(), minFillMs: 0, rng: () => 0,
  });
  const opts = { trustProxyIp: true, purpose: 'signup' };
  const mkReq = (body) => new NextRequest('http://localhost/api/maptcha/challenge', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
    body: JSON.stringify(body),
  });
  const chRes = await maptchaChallenge(captcha, mkReq({ type: 'math' }), opts);
  const ch = await chRes.json();
  assert.equal(ch.ok, true);
  const okRes = await maptchaVerify(captcha, mkReq({
    maptcha_challenge_id: ch.challengeId, maptcha_answer: '6',
  }), opts);
  assert.equal(okRes.status, 200);
  assert.deepEqual(await okRes.json(), { ok: true });
});
