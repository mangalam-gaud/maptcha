# Performance

Reference numbers from `scripts/bench.mjs` (2,000 issue+verify pairs per type,
in-memory store, no network, wrong-answer verify — identical cost path to a
correct verify: consume + HMAC compute + timing-safe compare). Machine
dependent and noisy run-to-run; re-run `node scripts/bench.mjs` on your hardware.

| Type | Pair throughput (reference machine) |
|---|---|
| math | ~12,000–14,000 ops/s |
| sequence | ~15,000 ops/s |
| code | ~7,000 ops/s (SVG rendering dominates) |
| word | ~15,000–16,000 ops/s |
| shapes | ~6,500 ops/s (9 tile SVGs per challenge) |
| slider | ~7,400 ops/s (scene + piece SVG) |
| oddone | ~12,000–15,000 ops/s |

Notes:

- Network, TLS, your framework, and Redis round-trips dominate in production —
  these numbers are the *core's* ceiling, not an end-to-end promise.
- Proof-of-work (when enabled) moves cost to the browser: ~2^bits hashes.
  14 bits ≈ 16k hashes ≈ well under a second on desktop, noticeably more on
  low-end mobile. That's the intended trade-off; measure before raising it.
  **Adaptive escalation** raises a failing IP's next challenges by +1 bit per
  failure (cap base+8) — legitimate users are unaffected after a success
  resets their counter.
- TOTP verify is one HMAC-SHA1 — negligible next to password hashing (which
  you should do with a slow KDF in your auth stack regardless).
- Challenge records are tiny (a few hundred bytes; slider adds a short HMAC
  list) and expire in 5 minutes; memory use is bounded by your rate limits × TTL.
