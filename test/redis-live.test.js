// Live-Redis integration test: runs only when MAPTCHA_TEST_REDIS_URL is set
// (CI job provides a real Redis service). Skipped everywhere else.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from 'redis';
import { createMaptcha } from '../src/core.js';
import { createRedisStore, createRedisRateLimiter } from '../src/store-redis.js';

const url = process.env.MAPTCHA_TEST_REDIS_URL;
let client;
before(async () => {
  if (!url) return;
  client = createClient({ url });
  await client.connect();
});
after(async () => { await client?.quit(); });

test('redis store + limiter against a real server', { skip: !url && 'MAPTCHA_TEST_REDIS_URL not set' }, async () => {
  const store = createRedisStore({ client, keyPrefix: 'maptcha:test:' });
  const limiter = createRedisRateLimiter({ client, limit: 2, windowMs: 60_000, keyPrefix: 'maptcha:test:rl:' });
  const captcha = createMaptcha({
    secret: 'test-secret-at-least-32-characters-long!!', store,
    issueLimiter: limiter, minFillMs: 0, rng: () => 0,
  });
  await client.flushDb();
  const a = await captcha.issue({ ip: '10.0.0.1' });
  const b = await captcha.issue({ ip: '10.0.0.1' });
  const c = await captcha.issue({ ip: '10.0.0.1' });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.deepEqual(c, { ok: false, reason: 'rate_limited' });
  assert.deepEqual(
    await captcha.verify({ challengeId: a.challengeId, answer: '6', ip: '10.0.0.1' }),
    { ok: true },
  );
  const replay = await captcha.verify({ challengeId: a.challengeId, answer: '6', ip: '10.0.0.1' });
  assert.equal(replay.ok, false, 'single-use must hold across the shared store');
});
