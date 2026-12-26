#!/usr/bin/env node
// Interactive Maptcha setup prompt. Run: node scripts/ask.js [--write]
// Asks stack + captcha type(s) + protections, then prints (or writes
// maptcha.config.json) the exact config for the core. Zero dependencies.
import { createInterface } from 'node:readline/promises';
import { writeFileSync } from 'node:fs';

const TYPES = {
  '1': ['math', 'Arithmetic question (+, −, ×, ÷). Simplest, works without JS.'],
  '2': ['sequence', 'Number sequence — what comes next?'],
  '3': ['code', 'Noisy SVG code image (answer exists only as pixels)'],
  '4': ['word', 'Pick the word matching the clue'],
  '5': ['shapes', 'Image grid — select all tiles of a shape'],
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

const pow = await ask('Proof-of-work bits (0=off, 14 recommended for login/signup)', '14');
const bindIp = /^y/i.test(await ask('Bind challenge to issuing IP? (mobile IP rotation can break it) y/n', 'n'));
const powBits = Math.max(0, parseInt(pow, 10) || 0);

const config = { stack, allowedTypes, powBits, bindIp, ttlMinutes: 5, minFillSeconds: 2 };
console.log('\n--- maptcha.config.json ---');
console.log(JSON.stringify(config, null, 2));
console.log(`\nWidget: <div data-maptcha data-type="${allowedTypes[0]}" data-endpoint="/api/maptcha"></div>`);
console.log('Server env: MAPTCHA_SECRET=<32+ random chars>  (never commit the real value)');
console.log(`Adapter to copy: ${stack === 'flask' || stack === 'fastapi' ? 'python/maptcha.py' : `src/${stack === 'node' ? 'node' : stack}.js`}`);
if (process.argv.includes('--write')) {
  writeFileSync('maptcha.config.json', JSON.stringify(config, null, 2) + '\n');
  console.log('\nWrote maptcha.config.json');
}
rl.close();
