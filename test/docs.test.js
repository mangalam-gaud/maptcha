// Anti-drift guard: the guide/skill must keep naming the exact files and
// APIs that exist, so an AI reading the repo cannot hallucinate from stale docs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const REQUIRED_FILES = [
  'SKILL.md', 'PROMPT.md', 'README.md', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md',
  'docs/API.md', 'docs/INTEGRATION.md', 'docs/SECURITY.md', 'docs/CAPTCHA-TYPES.md',
  'docs/TWO-FACTOR.md', 'docs/DEPENDENCIES.md', 'docs/PERFORMANCE.md', 'docs/LAUNCH.md',
  'src/core.js', 'src/challenges.js', 'src/font.js', 'src/store-memory.js',
  'src/store-redis.js', 'src/express.js', 'src/node.js', 'src/next.js',
  'src/widget.js', 'src/widget.css', 'src/totp.js',
  'python/maptcha.py', 'python/totp.py',
  'examples/express-server.js', 'examples/demo-server.js', 'examples/nextjs-route.js',
  'examples/python-flask.py', 'examples/python_fastapi.py',
  'templates/form.html', 'templates/metadata.json', 'scripts/ask.js', 'logo.svg', 'assets/screenshot.png',
  'scripts/bench.mjs', 'scripts/deploy-netlify.ps1', 'scripts/deploy-netlify.sh',
  'webapp/sw.js', 'webapp/offline.html', 'webapp/site.webmanifest',
];

test('every file the guide tells agents to copy actually exists', () => {
  for (const f of REQUIRED_FILES) assert.ok(existsSync(join(ROOT, f)), `missing: ${f}`);
});

test('SKILL.md names the exact core APIs an agent must use', () => {
  const skill = read('SKILL.md');
  for (const needle of [
    'captcha.issue(', 'captcha.verify(', 'allowedTypes', 'purpose_mismatch',
    'generateTotpSecret', 'verifyTotp', 'lastUsedStep', 'TOTP_ENCRYPTION_KEY',
    'src/challenges.js', 'src/font.js', 'docs/TWO-FACTOR.md',
    'slider', 'oddone', 'difficulty', 'metadata.json', 'failureTracker',
  ]) assert.ok(skill.includes(needle), `SKILL.md missing: ${needle}`);
});

test('docs/API.md documents both captcha and TOTP signatures', () => {
  const api = read('docs/API.md');
  for (const needle of ['captcha.issue(', 'captcha.verify(', 'verifyTotp(', 'buildOtpAuthUri', 'purpose_mismatch', 'invalid_difficulty', 'failureTracker']) {
    assert.ok(api.includes(needle), `docs/API.md missing: ${needle}`);
  }
});

test('no stale invented identifiers remain in the guide set', () => {
  for (const f of ['SKILL.md', 'docs/INTEGRATION.md', 'examples/nextjs-route.js', 'README.md']) {
    assert.ok(!read(f).includes('POST_VERIFY'), `${f} still contains invented POST_VERIFY`);
    assert.ok(!read(f).includes('python-fastapi.py'), `${f} still references old hyphenated filename`);
  }
});

test('PWA assets exist and the worker precaches them', () => {
  const sw = read('webapp/sw.js');
  for (const f of ['offline.html', 'site.webmanifest', 'icon-192.png', 'icon-512.png']) {
    assert.ok(sw.includes(f), `sw.js must precache ${f}`);
    assert.ok(existsSync(join(ROOT, 'webapp', f)), `missing webapp/${f}`);
  }
  assert.ok(read('webapp/site.webmanifest').includes('"display": "standalone"'));
  assert.ok(read('webapp/app.js').includes("serviceWorker.register('/sw.js')"), 'app.js must register /sw.js');
});

test('INTEGRATION covers every stack heading', () => {
  const guide = read('docs/INTEGRATION.md');
  for (const needle of ['Express', 'Next.js', 'node:http', 'Flask', 'FastAPI', 'Redis', 'Troubleshooting']) {
    assert.ok(guide.includes(needle), `INTEGRATION.md missing stack: ${needle}`);
  }
});
