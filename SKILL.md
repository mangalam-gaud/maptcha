---
name: maptcha
description: Install and integrate Maptcha, a self-hosted, dependency-free CAPTCHA alternative to reCAPTCHA/hCaptcha. Use when a project needs a captcha on login, signup, password reset, comment, contact, checkout, or any public form; when replacing a paid/third-party captcha; or when the user says "add captcha", "use my maptcha", or "no paid captcha". Covers Node (Express/Fastify/Next.js/plain http) and Python (Flask/FastAPI/plain WSGI) integrations, server-side verification, and the security checklist.
---

# Maptcha skill

Self-hosted CAPTCHA in this repo. No external service, no API keys to a vendor,
no tracking. The answer is generated and checked **only on the server**; the
browser never receives it.

## What to do when asked to add a captcha

0. **Ask the user first** — stack, captcha type, proof-of-work, IP binding,
   single/multi-instance, and whether they also want **2FA (TOTP)**
   (see `PROMPT.md`; or run `node scripts/ask.js`).
   Never silently pick: the type choice is the user's. Types (`docs/CAPTCHA-TYPES.md`):
   `math` | `sequence` | `code` (noisy SVG image) | `word` (pick the word) |
   `shapes` (3×3 image grid). Restrict issuance with `allowedTypes`.
1. **Read `docs/SECURITY.md` first.** Do not skip the checklist.
2. Pick the stack already in the project — do not add a framework:
   - Node/Express → copy `src/core.js`, `src/store-memory.js`, `src/express.js`
   - Node/Fastify or plain `node:http` → `src/core.js` + `src/node.js`
   - Next.js App Router → `src/core.js` + `src/next.js`
   - Python/Flask/FastAPI → copy `python/maptcha.py`
3. Set `MAPTCHA_SECRET` (≥32 random chars) in the server env. **Never** in
   client code, never in git. See `.env.example`.
4. Mount `POST /api/maptcha/challenge` and `POST /api/maptcha/verify`
   (or call `issue()`/`verify()` from your own routes).
5. Add the widget (`src/widget.js` + `src/widget.css`, set `data-type` to the
   chosen type) or the no-JS form snippet (`templates/form.html`) to the form.
6. On the protected route, verify **on the server before any other logic**:
   failed verification → reject. Verify exactly once (challenges are
   single-use; a replay must fail).
7. Wire the checks from `docs/SECURITY.md` (rate limits, honeypot, TLS,
   cache headers). Run the tests in `test/`.

## Non-negotiable rules

- Server-side verification only. A client-side check alone is worthless.
- Never send the answer, its hash, or the secret to the browser.
- Challenges expire (default 5 min) and are consumed on first verify attempt.
- Compare hashes with a constant-time compare (`timingSafeEqual` /
  `hmac.compare_digest`).
- Fail closed: missing/short secret or store error → endpoint returns 500,
  protected actions are rejected.
- Rate-limit challenge issuance and verification per IP (built in, in-memory;
  use Redis in production multi-instance setups — see `docs/SECURITY.md`).
- Keep the honeypot field and minimum-fill-time check enabled.

## Honest scope

Maptcha is friction, not proof of humanity. A math question stops naive bots;
determined bots (including LLM agents) can solve it. Layer it with rate
limiting, email verification, breached-password checks, and monitoring on
auth endpoints. Do not present it as equivalent to a behavioural CAPTCHA.
See `docs/SECURITY.md`.

## Optional: 2FA (TOTP)

If the user wants two-factor login, use `src/totp.js` (Node) or
`python/totp.py` — full guide in `docs/TWO-FACTOR.md`. Non-negotiables:
generate the secret server-side (`generateTotpSecret`), show `otpauth://` URI
+ text secret once at enrollment, store the secret **encrypted at rest**
(JS: `encryptTotpSecret` with a separate `TOTP_ENCRYPTION_KEY` env var;
Python: Fernet/KMS), store recovery codes **hashed only**, persist
`lastUsedStep` from every successful `verifyTotp` (replay protection),
rate-limit code attempts, and gate the session behind the code step-up.
Never log secrets or codes.

## Reference

- Human docs: `README.md`
- API contract: `docs/API.md`
- Framework examples: `examples/`
- Copy-paste snippets: `templates/`
