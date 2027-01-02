# Maptcha security model

## Threats it addresses

| Threat | Defence |
|---|---|
| Answer leakage to client / DevTools | Answer never sent; only `HMAC(secret, id:answer)` stored server-side |
| Challenge replay | Single-use: `consume()` removes the record before checking; replay → `not_found` |
| Answer brute-forcing | One attempt per challenge; new challenge required; verify rate-limited per IP |
| Challenge harvesting / farming | Issue rate-limited per IP; 5-min expiry; ids are 128-bit random |
| Bot form submission without reading | Honeypot field (`maptcha_website`) + min-fill-time (default 2 s) |
| Scripted abuse at scale | Optional proof-of-work (12–16 bits) forces CPU cost per challenge |
| Repeat failures from one IP | Adaptive escalation: each failed verify raises that IP's next PoW by +1 bit (cap base+8, 10-min window, reset on success — shared via `failureTracker`/`failure_tracker` in Redis deployments) |
| Cross-IP challenge sharing | Optional `bindIp`: challenge bound to issuing IP hash |
| Timing attacks on the compare | `timingSafeEqual` / `hmac.compare_digest` |
| Weak/missing secret | Construction throws if `MAPTCHA_SECRET` < 32 chars, < 12 distinct chars, or a repeating pattern (fail closed) |
| Cross-form challenge reuse | Optional `purpose` binding: challenge minted for one purpose cannot verify for another |
| TOTP replay / guessing | Persisted `lastUsedStep` blocks code reuse; rate-limit step-up attempts (see `docs/TWO-FACTOR.md`) |

## Per-type notes

- `code`: glyphs are rendered as SVG `<rect>` pixels from a bitmap font plus
  noise lines/dots — the answer never appears as DOM text. Still OCR-able;
  treat as stronger friction, not a wall. Always offer a `math` fallback
  (screen-reader/low-vision users cannot read the image).
- `word` / `sequence`: semantic/pattern tasks — trivial for LLM bots.
- `shapes`: needs vision over inline SVG tiles; vision models can solve it.
  Tiles are randomized per render (rotation/scale/vertex jitter) so no two
  share an identical path string — that raises fingerprinting cost only.
- `slider`: position verified server-side within a difficulty tolerance
  (±2/4/8 percent); the target and tolerance are never sent to the client.
  Scriptable with vision/CV — treat as interaction friction, and always keep
  the math fallback (WCAG 2.5.7 dragging + G144 alternative-modality).
- `oddone`: all tiles share one shape; exactly one differs in color. Plain
  (unjittered) rendering keeps the difference semantic, not an artifact hunt.
- Restrict `allowedTypes` per surface so an attacker cannot downgrade an
  auth endpoint to the weakest type.

## Threats it does **not** solve — be honest with users

- **LLM-driven bots can solve math questions.** Any text/mathematical CAPTCHA is
  friction, not proof of humanity. Do not market it as reCAPTCHA-equivalent.
- It does not detect credential stuffing, account farming with real browsers,
  or human click farms. Layer: per-endpoint rate limits, email/phone verification,
  breached-password screening (e.g. Have I Been Pwned k-anonymity), anomaly alerts.
- In-memory stores/rate limits are per-process. Multi-instance production needs
  the shipped Redis store + shared limiter (`src/store-redis.js` /
  `RedisStore`+`RedisRateLimiter` in Python — bring your own redis client;
  consume uses atomic `GETDEL`/Lua and the limiter an atomic Lua INCR);
  otherwise a challenge issued on instance A cannot verify on instance B, and
  rate limits multiply by instance count. Both are integration-tested against
  a real Redis in CI (`test/redis-live.test.js`, `test/test_redis_live.py`).
- TOTP secrets are password-grade: encrypt at rest (separate
  `TOTP_ENCRYPTION_KEY`), never log codes/secrets, store recovery codes hashed
  only — see `docs/TWO-FACTOR.md`.

## Production checklist

- [ ] `MAPTCHA_SECRET`: ≥32 random chars, server env only, distinct per environment,
      rotatable (rotation invalidates outstanding challenges — acceptable, they expire in 5 min)
- [ ] TLS everywhere; challenge/verify over HTTPS only
- [ ] Redis (or equivalent) store + shared rate limiter (`createRedisRateLimiter` / `RedisRateLimiter`, injected via `issueLimiter`/`verifyLimiter` / `issue_limiter=`/`verify_limiter=`) if >1 instance
- [ ] `purpose` set identically on issue + verify for every protected form
- [ ] 2FA (if enabled): secrets encrypted at rest, `lastUsedStep` persisted, recovery codes hashed — `docs/TWO-FACTOR.md`
- [ ] `trustProxyIp` / `x-maptcha-ip` only when your proxy strips client-supplied headers (Next.js adapter defaults to **not** trusting forwarded IPs — opt in only on Vercel/Netlify/Cloudflare-style platforms that overwrite them)
- [ ] CORS: same-origin by default; never `*` with credentials
- [ ] Verify **before** any other processing on the protected route; reject on `ok:false`
- [ ] Log failures (reason + IP) — alert on spikes of `wrong_answer`/`rate_limited`
- [ ] Keep honeypot + `minFillMs` on; enable `powBits` (12–16) on auth endpoints (adaptive escalation then punishes repeat failures automatically)
- [ ] Record the integration in your project's `metadata.json` (`"maptcha"` section — template: `templates/metadata.json`, wizard: `scripts/ask.js --write`)
- [ ] CSP: widget needs no inline script if served as a file; `connect-src 'self'`

## Data stored

Per challenge, server-side only, deleted on consume/expiry sweep:
`answerMac`, `issuedAt`, `expiresAt`, optional `ipMac`, `powSalt`, `powBits`,
optional `purpose`, `difficulty`, and for `slider` only: `sliderMacs` (the
HMAC set of every in-tolerance position — never the plaintext target or
tolerance). No answer, no email, no fingerprint. IP itself is never
stored — only its HMAC when `bindIp` is on (and rate-limit/failure-counter
keys in memory/Redis).
2FA adds, per user: encrypted TOTP secret, `totpLastStep`, hashed recovery
codes (see `docs/TWO-FACTOR.md`) — never plaintext secrets or codes.
