#!/usr/bin/env node
// Local benchmark: issue+verify throughput per challenge type (in-memory
// store, no network). Run: node scripts/bench.mjs [iterations]
// Numbers are machine-dependent — docs/PERFORMANCE.md records the reference run.
import { createMaptcha, powValid } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
import { generateChallenge } from '../src/challenges.js';

const N = Number(process.argv[2] || 2000);
const secret = process.env.MAPTCHA_SECRET || 'bench-secret-at-least-32-characters-long!!';
const captcha = createMaptcha({ secret, store: createMemoryStore(), minFillMs: 0, issueLimit: N * 10, verifyLimit: N * 10 });

for (const type of ['math', 'sequence', 'code', 'word', 'shapes', 'slider', 'oddone']) {
  const t0 = performance.now();
  let ok = 0;
  for (let i = 0; i < N; i++) {
    const issued = await captcha.issue({ ip: '127.0.0.1', type });
    if (!issued.ok) continue;
    // Recompute the answer with a twin generator seeded identically is not
    // possible here (server rng is Math.random), so time issue+wrong-verify
    // (verify cost is identical: consume + HMAC compare).
    const r = await captcha.verify({ challengeId: issued.challengeId, answer: 'x', ip: '127.0.0.1' });
    if (!r.ok) ok++;
  }
  const ms = performance.now() - t0;
  console.log(`${type.padEnd(10)} ${N} issue+verify in ${ms.toFixed(1)}ms  ${(N / (ms / 1000)).toFixed(0)} ops/s`);
}
void powValid; void generateChallenge;
