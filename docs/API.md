# API contract

All endpoints are same-origin `POST`. Responses are JSON with `Cache-Control: no-store`.

## `POST /api/maptcha/challenge`

Request: `{ "type": "math", "difficulty": "normal" }` — type ∈
`math | sequence | code | word | shapes | slider | oddone` (default `math`;
server may restrict via `allowedTypes` → `400 type_not_allowed`), difficulty ∈
`low | normal | high` (default `normal`; invalid → `400 invalid_difficulty`).
Per-type public fields besides the common ones below: `code` adds `svg` (image),
`word` adds `options` (shuffled words), `shapes`/`oddone` add `grid` + `tiles`
(`{svg}`), `slider` adds `slider: { startPct, bgSvg, pieceSvg }` (never the
target or tolerance). The widget renders each type automatically
(`data-type` + optional `data-difficulty` on the container).

```json
{ "ok": true, "type": "math", "difficulty": "normal",
  "challengeId": "9f2c…(32 hex chars)",
  "question": "17 + 25 = ?",
  "issuedAt": 1730000000000,
  "expiresAt": 1730000300000,
  "pow": null }
```

When proof-of-work is on, `pow.bits` may exceed the configured base: each
failed verify from the same IP adds +1 bit (cap base+8, 10-minute window,
reset on success). Inject `failureTracker` (JS) / `failure_tracker=` (Python)
— e.g. `createRedisFailureTracker` / `RedisFailureTracker` — to share
escalation across instances.

When proof-of-work is on: `"pow": { "salt": "…", "bits": 14 }` — the client must
find `nonce` such that `HMAC-SHA256(challengeId, salt + ":" + nonce)` starts with
`bits` zero bits, and submit it as `maptcha_pow_nonce`.

Errors: `429 { "ok": false, "reason": "rate_limited" }`.

## `POST /api/maptcha/verify` (or inline on your form's POST)

Fields (JSON or form-encoded):

| Field | Source |
|---|---|
| `maptcha_challenge_id` | hidden input from widget |
| `maptcha_answer` | user's answer |
| `maptcha_pow_nonce` | widget, when PoW on |
| `maptcha_website` | honeypot — must be empty; filled → rejected |

Success: `200 { "ok": true }`. Failure: `400 { "ok": false, "reason": … }` where
reason ∈ `invalid | not_found | expired | wrong_answer | too_fast | ip_mismatch |
pow_failed | rate_limited | honeypot | purpose_mismatch`.

**Purpose binding (optional, recommended):** configure the same `purpose`
(e.g. `'signup'`) on the challenge and verify sides —
`maptchaRoutes(captcha, { purpose: 'signup' })` / `requireMaptcha(captcha, { purpose: 'signup' })`
(Next: second options arg). A challenge minted for one purpose cannot verify
for another; omit on both sides for unbound challenges.

A challenge is consumed by **any** verify attempt (right or wrong) — the client
must fetch a fresh challenge per attempt. The widget's "New question" button does this.

## Core functions (exact signatures — these are the only ones that exist)

JavaScript (`createMaptcha({ secret, store, ttlMs, minFillMs, powBits, bindIp, allowedTypes, issueLimit, verifyLimit, issueLimiter, verifyLimiter })` — limiters are injectable `{ check(key) }` objects, e.g. `createRedisRateLimiter(...)` for shared multi-instance limits):

```js
await captcha.issue({ ip, type = 'math', purpose = null, difficulty = 'normal' })
// -> { ok:true, challengeId, type, difficulty, prompt, question, issuedAt, expiresAt, pow,
//      svg? (code) | options? (word) | grid?+tiles? (shapes/oddone) | slider? (slider) }
//      // never includes answer, slider target, or slider tolerance
//  | { ok:false, reason: 'rate_limited' | 'type_not_allowed' | 'invalid_difficulty' }

await captcha.verify({ challengeId, answer, ip, powNonce, purpose = null })
// -> { ok:true } | { ok:false, reason }   // consumes the challenge either way
```

Python (`Maptcha(secret=None, store=, ttl_s=300, min_fill_s=2.0, pow_bits=0, bind_ip=False, allowed_types=None, issue_limit=20, verify_limit=30, issue_limiter=None, verify_limiter=None)` — limiters are injectable `{check(key)}` objects, e.g. `RedisRateLimiter(...)`):

```python
captcha.issue(ip=None, ctype="math", purpose=None, difficulty="normal")
# -> {"ok": True, "challenge_id": ..., "type": ..., "difficulty": ..., "prompt": ..., "question": ...,
#     "issued_at": ..., "expires_at": ..., "pow": ...}   # (+ svg/options/tiles; never "answer")
captcha.verify(challenge_id, answer, ip=None, pow_nonce=None, purpose=None)
# -> {"ok": True} | {"ok": False, "reason": ...}
```

Store interface (implement both methods; `consume` must atomically remove):
JS `set(id, record)` / `consume(id) -> record|null`; Python `set(cid, record)` /
`consume(cid) -> record|None`. Records carry `expires_at`/`expiresAt` — the
core enforces expiry on verify.

## TOTP (2FA) functions

See `docs/TWO-FACTOR.md` for the full guide. Exact names:
JS `generateTotpSecret()`, `buildOtpAuthUri({secret, account, issuer, digits, period, algo})`,
`verifyTotp(secret, code, { now, stepSeconds, digits, algo, window, lastUsedStep })` → `{ ok, step } | { ok:false, reason: 'invalid_format'|'wrong_code'|'replayed' }`,
`generateRecoveryCodes(count)`, `hashRecoveryCode(code)`, `verifyRecoveryCode(code, hashes)`,
`encryptTotpSecret(secret, key)`, `decryptTotpSecret(payload, key)`.
Python (`python/totp.py`): `generate_totp_secret()`, `build_otpauth_uri(secret, account, issuer=None, ...)`,
`verify_totp(secret, code, now=None, step_seconds=30, digits=6, algo='sha1', window=1, last_used_step=-1)`,
`generate_recovery_codes(count)`, `hash_recovery_code(code)`, `verify_recovery_code(code, hashes)`,
`encrypt_totp_secret(secret, fernet_key)`, `decrypt_totp_secret(payload, fernet_key)` (lazy `cryptography` import).
There is **no** QR generation, SMS, or email OTP in this repo.
