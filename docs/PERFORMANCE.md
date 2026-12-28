# Performance

Reference numbers from `scripts/bench.mjs` (2,000 issue+verify pairs per type,
in-memory store, no network, wrong-answer verify — identical cost path to a
correct verify: consume + HMAC compute + timing-safe compare). Machine
dependent; re-run `node scripts/bench.mjs` on your hardware.

| Type | Pair throughput (reference machine) |
|---|---|
| math | ~31,000 ops/s |
| sequence | ~41,000 ops/s |
| code | ~14,000 ops/s (SVG rendering dominates) |
| word | ~38,000 ops/s |
| shapes | ~12,000 ops/s (9 tile SVGs per challenge) |

Notes:

- Network, TLS, your framework, and Redis round-trips dominate in production —
  these numbers are the *core's* ceiling, not an end-to-end promise.
- Proof-of-work (when enabled) moves cost to the browser: ~2^bits hashes.
  14 bits ≈ 16k hashes ≈ well under a second on desktop, noticeably more on
  low-end mobile. That's the intended trade-off; measure before raising it.
- TOTP verify is one HMAC-SHA1 — negligible next to password hashing (which
  you should do with a slow KDF in your auth stack regardless).
- Challenge records are tiny (a few hundred bytes) and expire in 5 minutes;
  memory use is bounded by your rate limits × TTL.
