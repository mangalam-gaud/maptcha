# Dependencies

**Runtime dependencies: none.** Everything in `src/` (Node ≥18) and
`python/maptcha.py` + `python/totp.py` (Python ≥3.9) uses only the standard
library. Python's optional TOTP encryption helper lazy-imports `cryptography`
(Fernet) only when called — the core never requires it.

| Component | Needs | Why |
|---|---|---|
| Node core, widget, node/next adapters, TOTP | Node ≥18 built-ins (`node:crypto`, Web Crypto in browser) | HMAC, randomness, timing-safe compare, AES-GCM |
| Python core + TOTP | Python ≥3.9 stdlib (`hmac`, `hashlib`, `secrets`) | Same primitives |
| Python TOTP encryption helper (optional) | `cryptography` (your install) | Fernet at-rest encryption; stdlib has no AES |
| Express adapter (`src/express.js`) | `express` (peer, only if you use it) | Router mounting |
| Redis store + shared limiter | Your `redis`/`ioredis` (JS) or `redis-py` (Python) client | Multi-instance state; never bundled |
| Examples only | `express`, `flask`, `fastapi`, `uvicorn`, `python-multipart`, `httpx` | Runnable demos in `examples/` — not imported by the core |
| Tests/CI only (devDependencies) | `express`, `jsdom@24` (pinned for Node 18–22), `redis` | Adapter/DOM/live-Redis tests; never shipped at runtime |

Everything else a project needs is in this repo: widget JS/CSS, SVG icons
(`assets/icons/*.svg`), a sample code-image (`assets/examples/code-sample.svg`),
the 5×7 pixel font (`src/font.js`), word/shape datasets (`src/challenges.js`),
setup wizard (`scripts/ask.js`), benchmark (`scripts/bench.mjs`), launch kit
(`docs/LAUNCH.md`), and tests (`test/`).

Install nothing at runtime: copy `src/` (or `python/maptcha.py` + optionally
`python/totp.py`) into your project, set `MAPTCHA_SECRET`, done.
