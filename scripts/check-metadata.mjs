#!/usr/bin/env node
// Validate a project's metadata.json "maptcha" section against the schema
// the wizard writes (templates/metadata.json). Usage:
//   node scripts/check-metadata.mjs [path/to/metadata.json]   (default ./metadata.json)
// Exit 0 = valid (section may be absent only with --allow-absent), 1 = problems.
import { readFileSync, existsSync } from 'node:fs';

const path = process.argv[2] || 'metadata.json';
const allowAbsent = process.argv.includes('--allow-absent');
const TYPES = ['math', 'sequence', 'code', 'word', 'shapes', 'slider', 'oddone'];
const DIFFICULTIES = ['low', 'normal', 'high'];
const problems = [];

if (!existsSync(path)) {
  console.log(allowAbsent ? `OK: ${path} absent (--allow-absent)` : `FAIL: ${path} does not exist`);
  process.exit(allowAbsent ? 0 : 1);
}
let meta;
try { meta = JSON.parse(readFileSync(path, 'utf8')); }
catch (e) { console.log(`FAIL: ${path} is not valid JSON (${e.message})`); process.exit(1); }

const m = meta.maptcha;
if (!m) {
  console.log(allowAbsent ? 'OK: no "maptcha" section (--allow-absent)' : 'FAIL: no top-level "maptcha" section');
  process.exit(allowAbsent ? 0 : 1);
}
if (typeof m !== 'object' || Array.isArray(m)) problems.push('"maptcha" must be an object');
const c = m?.captcha;
if (!c || typeof c !== 'object') problems.push('maptcha.captcha is required (object)');
else {
  if (!Array.isArray(c.types) || c.types.length === 0) problems.push('maptcha.captcha.types must be a non-empty array');
  else for (const t of c.types) if (!TYPES.includes(t)) problems.push(`unknown captcha type: ${t}`);
  if (c.difficulty !== undefined && !DIFFICULTIES.includes(c.difficulty)) problems.push(`invalid difficulty: ${c.difficulty}`);
  if (!Number.isInteger(c.powBits) || c.powBits < 0 || c.powBits > 32) problems.push('maptcha.captcha.powBits must be an integer 0–32');
  if (typeof c.bindIp !== 'boolean') problems.push('maptcha.captcha.bindIp must be boolean');
  if (typeof c.purpose !== 'string' || !c.purpose) problems.push('maptcha.captcha.purpose must be a non-empty string');
  if (!Array.isArray(c.endpoints) || !c.endpoints.includes('/api/maptcha/challenge')) problems.push('maptcha.captcha.endpoints must include "/api/maptcha/challenge"');
}
const tf = m?.twoFactor;
if (tf !== undefined) {
  if (typeof tf?.enabled !== 'boolean') problems.push('maptcha.twoFactor.enabled must be boolean');
  if (tf?.enabled && tf?.encryptionEnv !== 'TOTP_ENCRYPTION_KEY') problems.push('maptcha.twoFactor.encryptionEnv must be "TOTP_ENCRYPTION_KEY" when enabled');
}
if (typeof m?.version !== 'string' || !m.version) problems.push('maptcha.version must be a non-empty string');
if (typeof m?.source !== 'string' || !m.source.startsWith('http')) problems.push('maptcha.source must be an http(s) URL');

if (problems.length) {
  console.log(`FAIL: ${path} maptcha section has ${problems.length} problem(s):`);
  for (const p of problems) console.log(` - ${p}`);
  process.exit(1);
}
console.log(`OK: ${path} maptcha section valid (v${m.version})`);
