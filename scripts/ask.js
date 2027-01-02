#!/usr/bin/env node
// Interactive Maptcha setup prompt. Run: node scripts/ask.js [--write]
// Asks stack + captcha type(s) + protections, then prints (or writes
// maptcha.config.json + merges a "maptcha" section into metadata.json).
// Zero dependencies.
import { createInterface } from 'node:readline/promises';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const TYPES = {
  '1': ['math', 'Arithmetic question (+, −, ×, ÷). Simplest, works without JS.'],
  '2': ['sequence', 'Number sequence — what comes next?'],
  '3': ['code', 'Noisy SVG code image (answer exists only as pixels)'],
  '4': ['word', 'Pick the word matching the clue'],
  '5': ['shapes', 'Image grid — select all tiles of a shape'],
  '6': ['slider', 'Drag the piece into the frame'],
  '7': ['oddone', 'Select the tile that is different'],
};
const STACKS = { '1': 'express', '2': 'next', '3': 'node', '4': 'flask', '5': 'fastapi' };

const rl = createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q, def) => {
  process.stdout.write(def ? `${q} [${def}]: ` : `${q}: `);
  const { value = '' } = await lines.next();
  return value.trim() || def;
};

console.log('Maptcha setup — answer a few questions (Enter = default)\n');
console.log('Stack: 1) Express  2) Next.js  3) Plain Node http  4) Flask  5) FastAPI');
const stack = STACKS[await ask('Stack number', '1')] || 'express';

console.log('\nCaptcha type(s) — comma-separated numbers, or Enter for math:');
for (const [n, [name, desc]] of Object.entries(TYPES)) console.log(`  ${n}) ${name} — ${desc}`);
const typeAnswer = await ask('Type number(s)', '1');
const types = typeAnswer.split(',').map((s) => TYPES[s.trim()]?.[0]).filter(Boolean);
const allowedTypes = types.length ? types : ['math'];

const difficultyAnswer = (await ask('Difficulty (low/normal/high)', 'normal')).toLowerCase();
const difficulty = ['low', 'normal', 'high'].includes(difficultyAnswer) ? difficultyAnswer : 'normal';
const pow = await ask('Proof-of-work bits (0=off, 14 recommended for login/signup)', '14');
const bindIp = /^y/i.test(await ask('Bind challenge to issuing IP? (mobile IP rotation can break it) y/n', 'n'));
const twoFactor = /^y/i.test(await ask('Also add 2FA (TOTP authenticator codes)? y/n', 'n'));
const powBits = Math.max(0, parseInt(pow, 10) || 0);

const isPython = stack === 'flask' || stack === 'fastapi';
let maptchaVersion = '1.4.0';
try { maptchaVersion = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch { /* keep default */ }

const config = { stack, allowedTypes, difficulty, powBits, bindIp, twoFactor, ttlMinutes: 5, minFillSeconds: 2 };
const metadataSection = {
  version: maptchaVersion,
  source: 'https://github.com/mangalam-gaud/maptcha',
  captcha: {
    types: allowedTypes, difficulty, powBits, bindIp, purpose: 'signup',
    endpoints: ['/api/maptcha/challenge', '/api/maptcha/verify'],
  },
  twoFactor: { enabled: twoFactor, encryptionEnv: 'TOTP_ENCRYPTION_KEY' },
  pwa: { enabled: false },
};
console.log('\n--- maptcha.config.json ---');
console.log(JSON.stringify(config, null, 2));
console.log('\n--- metadata.json "maptcha" section (merge into your project metadata.json) ---');
console.log(JSON.stringify({ maptcha: metadataSection }, null, 2));
console.log(`\nWidget: <div data-maptcha data-type="${allowedTypes[0]}" data-endpoint="/api/maptcha"></div>`);
console.log('Server env: MAPTCHA_SECRET=<32+ random chars>  (never commit the real value)');
console.log(`Adapter to copy: ${isPython ? 'python/maptcha.py' : `src/${stack === 'node' ? 'node' : stack}.js`}`);
if (twoFactor) console.log(`2FA module to copy: ${isPython ? 'python/totp.py' : 'src/totp.js'} (guide: docs/TWO-FACTOR.md)`);
if (process.argv.includes('--write')) {
  writeFileSync('maptcha.config.json', JSON.stringify(config, null, 2) + '\n');
  let existing = {};
  if (existsSync('metadata.json')) {
    try { existing = JSON.parse(readFileSync('metadata.json', 'utf8')); }
    catch { console.log('WARNING: existing metadata.json is not valid JSON — refusing to overwrite it. Fix or remove it, then re-run with --write.'); existing = null; }
  }
  if (existing !== null) {
    existing.maptcha = metadataSection; // merge: preserve every other top-level key
    writeFileSync('metadata.json', JSON.stringify(existing, null, 2) + '\n');
  }
  console.log('\nWrote maptcha.config.json and merged "maptcha" into metadata.json');
}
rl.close();
