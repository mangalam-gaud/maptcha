---
name: maptcha
description: Install and integrate Maptcha, a self-hosted, dependency-free CAPTCHA alternative to reCAPTCHA/hCaptcha, and optionally TOTP two-factor authentication (2FA). Use when a project needs a captcha on login, signup, password reset, comment, contact, or any public form; when replacing a paid/third-party captcha; when adding authenticator-app 2FA (TOTP) or recovery codes; or when the user says "add captcha", "use my maptcha", "no paid captcha", "add 2FA", or "add TOTP". Covers Node (Express/Fastify/Next.js/plain http) and Python (Flask/FastAPI/plain WSGI), server-side verification, exact APIs in docs/API.md, and the security checklist.
---

# Maptcha skill — read this first, invent nothing

Self-hosted CAPTCHA + optional TOTP 2FA in this repo. No external service, no
vendor keys, no tracking, **zero runtime dependencies** (Node ≥18 stdlib /
Python ≥3.9 stdlib). The captcha answer is generated and checked **only on the
server**; the browser never receives it.

> **Anti-hallucination rule:** use only the function names, file paths, env
> vars, and flows written in this file, `docs/API.md`, `docs/INTEGRATION.md`,
> `docs/TWO-FACTOR.md`, and `docs/SECURITY.md`. If something you need is not
> listed there (sessions, users, QR rendering, SMS/email codes, npm install of
> `maptcha`), it does not exist in this repo — say so and ask/stop instead of
> inventing an API, a package, or a file.

## Step 0 — Ask the user (never silently pick)

Ask, in one message: (1) stack already in the project, (2) captcha type(s):
`math | sequence | code | word | shapes | slider | oddone` (see `docs/CAPTCHA-TYPES.md`),
plus difficulty tier (`low|normal|high`), (3) proof-of-work bits (0=off; 12–16
for login/signup/reset), (4) IP binding on/off, (5) single-instance or
multi-instance, (6) also add 2FA TOTP?
Copy-paste prompt: `PROMPT.md`. Terminal wizard: `node scripts/ask.js`.

## Step 1 — Read, in this order

1. `docs/SECURITY.md` (threat model + production checklist — do not skip)
2. `docs/INTEGRATION.md` (exact per-stack steps + complete snippets)
3. `docs/API.md` (wire contract + exact function signatures)
4. `docs/TWO-FACTOR.md` (only if 2FA requested)

## Step 2 — Copy exactly these files (nothing more, nothing less)

Match the stack **already in the project** — never add a framework:

| Stack | Copy from this repo | You must also |
|---|---|---|
| Node + Express | `src/core.js`, `src/challenges.js`, `src/font.js`, `src/store-memory.js` (or `src/store-redis.js`), `src/express.js` | `express` already in project; register `express.json()` + `express.urlencoded()` **before** the maptcha routes |
| Node + Fastify / plain `node:http` | `src/core.js`, `src/challenges.js`, `src/font.js`, `src/store-memory.js` (or redis), `src/node.js` | call `createMaptchaHandler()` / `verifyRequest()` from your own server code |
| Next.js App Router | `src/core.js`, `src/challenges.js`, `src/font.js`, `src/store-memory.js` (or redis), `src/next.js` | one shared `captcha` instance (module singleton, see `examples/nextjs-route.js`); widget files → `public/` |
| Python (Flask/FastAPI/WSGI) | `python/maptcha.py` (single file, includes everything) | `python/totp.py` too, only if 2FA requested |

Pure-ESM note: `core.js` imports `./challenges.js`, which imports `./font.js` —
copying `core.ts`-style single files or omitting either breaks imports. Python
files have no such split.

Store choice: `MemoryStore`/`createMemoryStore()` = single process only.
Multi-instance = `createRedisStore({ client })` (JS, your `redis`/`ioredis`
client) or `RedisStore(client)` (Python, your `redis-py` client) — the client
package is the *project's*, not bundled here.

## Step 3 — Configure (exact names, no variants)

| Setting | JS | Python | Env var |
|---|---|---|---|
| Secret (≥32 chars, ≥12 distinct, non-periodic) | `createMaptcha({ secret })` or env default | `Maptcha(secret=...)` or env default | `MAPTCHA_SECRET` |
| Allowed types | `allowedTypes: [...]` | `allowed_types=[...]` | — |
| TTL | `ttlMs` (default 300000) | `ttl_s` (default 300) | — |
| Min fill time | `minFillMs` (default 2000) | `min_fill_s` (default 2.0) | — |
| Proof-of-work bits | `powBits` (default 0) | `pow_bits` (default 0) | — |
| IP binding | `bindIp` (default false) | `bind_ip` (default false) | — |
| Purpose binding | `purpose` on issue/verify + adapters | `purpose=` on issue/verify | — |
| Difficulty tier | `difficulty` on issue / `data-difficulty` | `difficulty=` on issue | — |
| Adaptive escalation tracker | `failureTracker` (e.g. `createRedisFailureTracker`) | `failure_tracker=` (e.g. `RedisFailureTracker`) | — |
| 2FA encryption key | `encryptTotpSecret(secret, key)` | `encrypt_totp_secret(secret, fernet_key)` | `TOTP_ENCRYPTION_KEY` |

Generation of `MAPTCHA_SECRET`: `openssl rand -hex 32` or
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
The app **throws at startup** without a valid secret. Never hardcode, never
commit, never ship to the browser.

## Step 4 — Exact APIs (the only ones that exist)

Captcha core (JS): `captcha.issue({ ip, type, purpose, difficulty })` →
`{ ok, challengeId, type, difficulty, prompt, question, issuedAt, expiresAt, pow }`
(+ `svg` for code, `options` for word, `grid`+`tiles` for shapes/oddone,
`slider:{startPct,bgSvg,pieceSvg}` for slider; **never** `answer`, slider
target, or slider tolerance).
`captcha.verify({ challengeId, answer, ip, powNonce, purpose })` →
`{ ok: true }` | `{ ok: false, reason }`.
Python mirror: `captcha.issue(ip=, ctype=, purpose=, difficulty=)`,
`captcha.verify(challenge_id, answer, ip=, pow_nonce=, purpose=)`.

2FA core: JS `generateTotpSecret()`, `buildOtpAuthUri({secret, account, issuer})`,
`verifyTotp(secret, code, { now, stepSeconds, digits, algo, window, lastUsedStep })`
→ `{ ok, step }`, `generateRecoveryCodes(n)`, `hashRecoveryCode(code)`,
`verifyRecoveryCode(code, hashes)`, `encryptTotpSecret(secret, key)`,
`decryptTotpSecret(payload, key)`. Python: `totp.py` equivalents
(`generate_totp_secret`, `build_otpauth_uri`, `verify_totp`, …,
`encrypt_totp_secret(secret, fernet_key)` via lazy `cryptography` import).
Full signatures + wire format: `docs/API.md`, `docs/TWO-FACTOR.md`.

## Step 5 — Routes and widget (exact contract)

Endpoints: `POST /api/maptcha/challenge` (body `{type, difficulty}`, `Cache-Control: no-store`)
and `POST /api/maptcha/verify`. On protected routes, verify **first**, reject
on `ok: false`, then run business logic. Every verify attempt consumes the
challenge — clients fetch a fresh one per attempt.

Form fields the server reads (widget creates them; for no-JS forms render
them yourself from `templates/form.html`):
`maptcha_challenge_id`, `maptcha_answer`, `maptcha_pow_nonce`, and the
honeypot `maptcha_website` (must be empty). Widget attribution line can be
disabled only via `data-attribution="false"`.

Serve `src/widget.js` + `src/widget.css` as static assets in the target
project (Express: `express.static`; Next: `public/`; Flask: `static/`;
plain node: read+serve). HTML: `<div data-maptcha data-type="code" data-difficulty="normal" data-endpoint="/api/maptcha">`.
Visual-only types (code/shapes/slider/oddone) automatically offer the math
fallback button — keep it; it is the WCAG alternative modality.

No-JS flow: server calls `issue()` while rendering the form, embeds
`challengeId` + `prompt` (+ `svg`/`options`/`tiles` markup) as hidden/visible
fields, and calls `verify()` on submit. Proof-of-work, `shapes`, `slider`,
and `oddone` require the JS widget.

After wiring, record the integration in the target project's `metadata.json`
under a top-level `"maptcha"` key (template: `templates/metadata.json`;
wizard: `node scripts/ask.js --write` merges it, preserving other keys;
validate with `node scripts/check-metadata.mjs <path>`):
version, source URL, types/difficulty/powBits/purpose/bindIp/endpoints,
2FA enabled + encryption env var name. Never put secrets in it.
Complete reference login flows (captcha + password + TOTP step-up + recovery):
`examples/express-totp-login.js`, `examples/python-flask-totp.py`.

## Step 6 — Error reasons mean exactly this

`invalid` (malformed id) · `not_found` (unknown/consumed) · `expired` ·
`wrong_answer` · `too_fast` (< minFillMs) · `ip_mismatch` (bindIp) ·
`purpose_mismatch` · `pow_failed` · `rate_limited` · `honeypot` ·
`type_not_allowed` · `invalid_difficulty` (issue-time). 2FA verify reasons: `invalid_format` ·
`wrong_code` · `replayed`. Handle by fetching a fresh challenge / re-prompting;
never retry the same challenge id expecting success.

## Non-negotiables

Secure by default in your wiring: `powBits` 12–16 on auth endpoints, `purpose`
set on both sides, `allowedTypes` restricted per surface (the library defaults
are permissive — your configuration must not be) · server-side verification
only · never send answer/hash/secret/target/tolerance to the browser ·
single-use + expiry · constant-time compares (already inside the cores — don't
roll your own) · fail closed on missing secret/store errors · keep honeypot +
min-fill-time on · rate limits on (note: Next adapter with `trustProxyIp: false`
has no IP — it warns once; enable `trustProxyIp` only on platforms that
overwrite forwarded headers) · TLS in production.

## Honest scope

Friction, not proof of humanity: LLMs solve math/word/sequence, vision models
solve shapes/code. Layer with rate limits, email verification, breached-
password checks, monitoring. Never present as reCAPTCHA-equivalent. Details
and residual risks: `docs/SECURITY.md`.

## Verify your work before saying done

Run in the target project: its own tests/build, plus a manual pass —
issue→solve→submit succeeds once, replay fails, wrong answer fails and
consumes, expired/too-fast fail. In this repo: `npm test`,
`python test/test_maptcha.py`, `python test/test_totp.py`,
`python test/test_flask_example.py`, `python test/test_fastapi_example.py`,
GUI demo `node examples/demo-server.js`.

## Reference map

`README.md` (overview) · `docs/INTEGRATION.md` (per-stack runnable steps) ·
`docs/API.md` (contract + signatures) · `docs/CAPTCHA-TYPES.md` ·
`docs/TWO-FACTOR.md` · `docs/SECURITY.md` · `docs/DEPENDENCIES.md` (zero
runtime deps; dev-only: express/jsdom/redis for tests, your redis/flask/
fastapi/next in your project) · `docs/PERFORMANCE.md` (measured numbers) ·
`docs/LAUNCH.md` (launch kit) · `examples/` (express-server.js, demo-server.js,
nextjs-route.js, python-flask.py, python_fastapi.py) · `PROMPT.md` ·
`scripts/ask.js` (setup wizard)
