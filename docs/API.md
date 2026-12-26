# API contract

All endpoints are same-origin `POST`. Responses are JSON with `Cache-Control: no-store`.

## `POST /api/maptcha/challenge`

Request: `{ "type": "math" }` — type ∈ `math | sequence | code | word | shapes`
(default `math`; server may restrict via `allowedTypes` → `400 type_not_allowed`).
Per-type public fields besides the common ones below: `code` adds `svg` (image),
`word` adds `options` (shuffled words), `shapes` adds `tiles` (9 `{svg}` tiles).
The widget renders each type automatically (`data-type` on the container).

```json
{ "ok": true, "type": "math",
  "challengeId": "9f2c…(32 hex chars)",
  "question": "17 + 25 = ?",
  "issuedAt": 1730000000000,
  "expiresAt": 1730000300000,
  "pow": null }
```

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

## Core functions

```js
await captcha.issue({ ip })                                   // -> { ok, challengeId, question, expiresAt, pow }
await captcha.verify({ challengeId, answer, ip, powNonce })   // -> { ok } | { ok:false, reason }
```

Python mirrors this: `captcha.issue(ip=…)`, `captcha.verify(challenge_id, answer, ip=…, pow_nonce=…)`,
returning `challenge_id` / `pow_nonce` keys.
