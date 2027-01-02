import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMaptcha, CHALLENGE_TYPES } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
import { generateChallenge, normalizeAnswer } from '../src/challenges.js';
import { renderCodeSvg } from '../src/font.js';

const SECRET = 'test-secret-at-least-32-characters-long!!';

// Seeded rng (mulberry32) so generated challenges are reproducible.
function seeded(seed) {
  let s = seed;
  return () => {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('all seven types generate a server-only answer', () => {
  assert.deepEqual(CHALLENGE_TYPES, ['math', 'sequence', 'code', 'word', 'shapes', 'slider', 'oddone']);
  for (const type of CHALLENGE_TYPES) {
    const g = generateChallenge(type, seeded(7));
    assert.equal(g.type, type);
    assert.ok(g.prompt.length > 0, type);
    assert.ok(String(g.answer).length > 0, type);
  }
});

test('code svg contains pixels/noise but never the code as text', () => {
  const g = generateChallenge('code', seeded(3));
  assert.match(g.svg, /<svg/);
  assert.match(g.svg, /<rect/); // glyph pixels
  assert.match(g.svg, /<line/); // noise
  assert.ok(!g.svg.includes(`>${g.answer}<`), 'answer must not appear as text');
  assert.equal(normalizeAnswer('code', g.answer.toLowerCase()), g.answer);
});

test('renderCodeSvg is deterministic for a seeded rng', () => {
  assert.equal(renderCodeSvg('A7K9P', seeded(42)), renderCodeSvg('A7K9P', seeded(42)));
});

test('word challenge: answer is among options, options unique', () => {
  const g = generateChallenge('word', seeded(11));
  assert.ok(g.options.includes(g.answer));
  assert.equal(new Set(g.options).size, g.options.length);
});

test('shapes challenge: 9 tiles, answer indices sorted and in range', () => {
  const g = generateChallenge('shapes', seeded(5));
  assert.equal(g.tiles.length, 9);
  const idx = g.answer.split(',').map(Number);
  assert.ok(idx.length >= 2 && idx.length <= 4);
  assert.ok(idx.every((i) => i >= 0 && i < 9));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
  assert.equal(normalizeAnswer('shapes', idx.reverse().join(',')), g.answer);
});

test('sequence answer follows the shown pattern', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = generateChallenge('sequence', seeded(seed));
    const seq = g.prompt.replace(', ?', '').split(', ').map(Number);
    const diff = seq[1] - seq[0];
    const isArith = seq.every((v, i) => v === seq[0] + i * diff);
    const ratio = seq[0] ? seq[1] / seq[0] : 0;
    const isGeo = Number.isInteger(ratio) && seq.every((v, i) => v === seq[0] * ratio ** i);
    assert.ok(isArith || isGeo, g.prompt);
    assert.equal(Number(g.answer), isArith ? seq[0] + 4 * diff : seq[0] * ratio ** 4);
  }
});

test('shape tiles are randomized: no two tiles share identical SVG', () => {
  const g = generateChallenge('shapes', seeded(123));
  const svgs = g.tiles.map((t) => t.svg);
  assert.equal(new Set(svgs).size, svgs.length, 'tiles must not be byte-identical');
  // A second generation with another seed also varies per tile.
  const g2 = generateChallenge('shapes', seeded(124));
  assert.notDeepEqual(g2.tiles.map((t) => t.svg), svgs);
});

test('redis store: set with PX, atomic getDel consume, single-use', async () => {
  const { createRedisStore } = await import('../src/store-redis.js');
  const data = new Map();
  const client = {
    async set(k, v, opts) { data.set(k, { v, px: opts.PX }); },
    async getDel(k) { const e = data.get(k); data.delete(k); return e?.v ?? null; },
    async get(k) { return data.get(k)?.v ?? null; },
    async del(k) { data.delete(k); },
  };
  const store = createRedisStore({ client });
  const record = { answerMac: 'x', expiresAt: Date.now() + 60_000 };
  await store.set('abc', record);
  const entry = data.get('maptcha:abc');
  assert.ok(entry.px > 0 && entry.px <= 60_000, 'PX expiry set from record');
  assert.deepEqual(await store.consume('abc'), record);
  assert.equal(await store.consume('abc'), null, 'second consume must be null (single-use)');
});

test('slider: public payload carries no target, tolerance verify works', async () => {
  const g = generateChallenge('slider', seeded(9));
  assert.ok(!('target' in g.slider), 'target must not leak in public payload');
  assert.ok(g.slider.bgSvg.includes('<svg'));
  const captcha = createMaptcha({
    secret: SECRET, store: createMemoryStore(), minFillMs: 0, rng: seeded(9),
  });
  const issued = await captcha.issue({ ip: '7.7.7.7', type: 'slider' });
  assert.equal(issued.ok, true);
  assert.ok(!('tolerance' in issued.slider), 'tolerance must stay server-side');
  const target = Number(g.answer);
  // Within tolerance (+3) passes; exact target also passes on a fresh challenge.
  assert.deepEqual(
    await captcha.verify({ challengeId: issued.challengeId, answer: String(target + 3), ip: '7.7.7.7' }),
    { ok: true },
  );
  const issued2 = await captcha.issue({ ip: '7.7.7.7', type: 'slider' });
  const far = await captcha.verify({ challengeId: issued2.challengeId, answer: String(Math.min(100, target + 40)), ip: '7.7.7.7' });
  assert.equal(far.ok, false, 'far-off position must fail');
});

test('oddone: exactly one tile differs, answer is its index', () => {
  const g = generateChallenge('oddone', seeded(4));
  assert.equal(g.tiles.length, 9);
  const svgs = g.tiles.map((t) => t.svg);
  assert.equal(new Set(svgs).size, 2, 'eight identical + one different');
  const majority = Math.max(...[...new Set(svgs)].map((s) => svgs.filter((x) => x === s).length));
  assert.equal(majority, 8);
  assert.ok(Number(g.answer) >= 0 && Number(g.answer) < 9);
});

test('difficulty: invalid rejected, high code is longer', async () => {
  assert.equal(generateChallenge('code', seeded(9), 'high').answer.length, 6);
  assert.equal(generateChallenge('code', seeded(9), 'low').answer.length, 4);
  const captcha = createMaptcha({ secret: SECRET, store: createMemoryStore(), minFillMs: 0, rng: seeded(1) });
  assert.deepEqual(
    await captcha.issue({ ip: '8.8.8.8', type: 'math', difficulty: 'extreme' }),
    { ok: false, reason: 'invalid_difficulty' },
  );
});

test('adaptive PoW: failures raise the next challenge difficulty for that IP', async () => {
  const captcha = createMaptcha({
    secret: SECRET, store: createMemoryStore(), minFillMs: 0, powBits: 4, rng: () => 0,
  });
  const first = await captcha.issue({ ip: '9.9.9.9', type: 'math' });
  assert.equal(first.pow.bits, 4);
  await captcha.verify({ challengeId: first.challengeId, answer: 'wrong', ip: '9.9.9.9' });
  const second = await captcha.issue({ ip: '9.9.9.9', type: 'math' });
  assert.equal(second.pow.bits, 5, 'one failure escalates +1 bit');
  const other = await captcha.issue({ ip: '9.9.9.8', type: 'math' });
  assert.equal(other.pow.bits, 4, 'escalation is per-IP');
});

test('allowedTypes restricts which types can be issued', async () => {
  const captcha = createMaptcha({
    secret: SECRET, store: createMemoryStore(), minFillMs: 0,
    allowedTypes: ['math'], rng: seeded(1),
  });
  assert.equal((await captcha.issue({ ip: '1.1.1.1', type: 'math' })).ok, true);
  assert.deepEqual(await captcha.issue({ ip: '1.1.1.1', type: 'code' }), { ok: false, reason: 'type_not_allowed' });
});

test('every type round-trips issue -> verify with the generated answer', async () => {
  // Drive generators with the same seeded sequence the server uses, by
  // issuing one type at a time on a fresh instance whose rng is seeded,
  // then recomputing the expected answer from a twin generator.
  for (const type of CHALLENGE_TYPES) {
    const captcha = createMaptcha({
      secret: SECRET, store: createMemoryStore(), minFillMs: 0, rng: seeded(99),
    });
    const issued = await captcha.issue({ ip: '2.2.2.2', type });
    assert.equal(issued.ok, true, type);
    assert.equal(issued.type, type);
    assert.ok(!('answer' in issued), `${type}: answer leaked to client`);
    const expected = generateChallenge(type, seeded(99));
    const result = await captcha.verify({ challengeId: issued.challengeId, answer: expected.answer, ip: '2.2.2.2' });
    assert.deepEqual(result, { ok: true }, `${type}: ${JSON.stringify(result)}`);
  }
});
