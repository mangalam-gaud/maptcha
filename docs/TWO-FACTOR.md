# Two-factor authentication (TOTP) guide

Maptcha ships a complete RFC 6238 TOTP module (`src/totp.js`, `python/totp.py`) — the codes every authenticator app (Google Authenticator, Authy, 1Password, Bitwarden…) understands. This guide covers the full flow, the components you need, and the security rules. A machine-readable version for AI agents is in `SKILL.md`; personal/agent prompts are in `PROMPT.md`.

## Required components

| # | Component | What it is | Provided by |
|---|---|---|---|
| 1 | **Authenticator app** (user side) | Generates 6-digit codes every 30 s from the shared secret | User's phone/password manager — nothing to build |
| 2 | **TOTP verifier** (server) | Generates secrets, verifies codes, blocks replays | `src/totp.js` / `python/totp.py` (this repo) |
| 3 | **Encrypted secret storage** | Per-user column holding the TOTP secret *encrypted at rest* | Your DB + `encryptTotpSecret()` (JS) or Fernet/KMS (Python) |
| 4 | **Recovery codes** | One-time backup codes if the phone is lost — stored *hashed only* | `generateRecoveryCodes()` / `hashRecoveryCode()` |
| 5 | **Login step-up flow** | After password OK, require the code before creating the session | Your auth code (flow below) |
| 6 | **Rate limiting** | Throttle code guesses per user/IP | Your limiter (verify is cheap to brute-force without it: 10⁶ codes, window ±1) |
| 7 | **QR/manual entry UI** | Show the secret/URI once for enrollment | `buildOtpAuthUri()` — render server-side as QR, always show the text secret too |

Keys/env you must add: `MAPTCHA_SECRET` (captcha) and `TOTP_ENCRYPTION_KEY` (32 bytes hex/base64, JS AES-256-GCM helper) — separate keys, server env only, never commit.

## Enrollment flow

1. User enables 2FA → server: `secret = generateTotpSecret()`, `uri = buildOtpAuthUri({secret, account: email, issuer: 'YourApp'})`.
2. Show QR (encode `uri` server-side) **and** the secret text. User scans/types it into the authenticator.
3. User submits the current 6-digit code → server `verifyTotp(...)`. Only on success: persist `encryptTotpSecret(secret, key)`, `lastUsedStep = result.step`, and recovery-code **hashes**. Show recovery codes **once**.
4. Never show the secret again. Re-enrollment = generate a new secret, repeat.

## Login flow

1. Password verifies → create a *pending* (not authenticated) session marker.
2. User submits code → decrypt stored secret → `verifyTotp(secret, code, { lastUsedStep: user.totpLastStep })`.
3. On `{ok: true}`: save `user.totpLastStep = step` (this is what makes replay impossible), clear pending marker, create the real session.
4. On failure: count attempts, rate-limit (e.g. lock step-up after 5 tries), generic error.

## Recovery codes

Use when the phone is lost: `verifyRecoveryCode(code, user.recoveryHashes)` → on match, delete that hash (single-use), then force re-enrollment. Generate 8 codes at enrollment/reset; regenerate invalidates the old set.

## Security rules (non-negotiable)

- The TOTP secret is **password-grade**: encrypt at rest, TLS in transit as the enrollment page, never log it or codes, never put it in URLs/logs/analytics.
- Always persist `lastUsedStep` — without it, a code intercepted inside its ±1-step window replays.
- `window: 1` (default) tolerates clock skew; don't widen it to "be helpful."
- Rate-limit verification per user *and* IP; codes are 6 digits — throttling is the brute-force defence.
- Recovery codes are single-use and stored as hashes only (`hashRecoveryCode`).
- Losing `TOTP_ENCRYPTION_KEY` = all enrolled users must re-enroll. Back it up like a database key; rotating it requires decrypt→re-encrypt of stored secrets.
- Python note: AES-GCM isn't in the stdlib — `python/totp.py` provides `encrypt_totp_secret()/decrypt_totp_secret()` backed by `cryptography`'s Fernet (lazy import; `pip install cryptography`), or use your cloud KMS. Never roll your own cipher.

## Quick snippets

JavaScript:

```js
import { generateTotpSecret, buildOtpAuthUri, verifyTotp, encryptTotpSecret, decryptTotpSecret,
         generateRecoveryCodes, hashRecoveryCode } from 'maptcha/totp';

const secret = generateTotpSecret();
const uri = buildOtpAuthUri({ secret, account: user.email, issuer: 'YourApp' }); // → QR code
const stored = encryptTotpSecret(secret, process.env.TOTP_ENCRYPTION_KEY);

const r = verifyTotp(decryptTotpSecret(user.totpSecretEnc, process.env.TOTP_ENCRYPTION_KEY),
                     code, { lastUsedStep: user.totpLastStep });
if (r.ok) user.totpLastStep = r.step; // persist — blocks replay
```

Python:

```python
from totp import generate_totp_secret, build_otpauth_uri, verify_totp

secret = generate_totp_secret()
uri = build_otpauth_uri(secret, user.email, issuer="YourApp")
result = verify_totp(secret, code, last_used_step=user.totp_last_step)
if result["ok"]:
    user.totp_last_step = result["step"]
```

Verified against the official RFC 6238 Appendix B vectors (SHA-1, 8-digit and 6-digit) in `test/totp.test.js` / `test/test_totp.py`.

## Complete login examples (copy-paste)

- `examples/express-totp-login.js` — register → login (captcha + password) → step-up verify, QR enrollment via `qrcode`, recovery codes. Run: `npm i express qrcode`, set `MAPTCHA_SECRET` + `TOTP_ENCRYPTION_KEY`, `node examples/express-totp-login.js`.
- `examples/python-flask-totp.py` — same flow in Flask (`pip install flask 'qrcode[pil]' cryptography`). Covered end-to-end by `test/test_totp_examples.py` (enroll → confirm → login step-up → verify → recovery code).

Both keep users in memory for clarity; persist `totpSecretEnc`/`totp_secret_enc`, `lastUsedStep`/`totp_last_step`, and the recovery **hashes** in your database, and always pass the submitted `maptcha_pow_nonce` through to `verify()` when PoW is on.
