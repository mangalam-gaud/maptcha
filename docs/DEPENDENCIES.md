# Dependencies

**Runtime dependencies: none.** Everything in `src/` (Node ≥18) and
`python/maptcha.py` (Python ≥3.9) uses only the standard library.

| Component | Needs | Why |
|---|---|---|
| Node core, widget, node/next adapters | Node ≥18 built-ins (`node:crypto`) | HMAC, randomness, timing-safe compare |
| Python core | Python ≥3.9 stdlib (`hmac`, `hashlib`, `secrets`) | Same primitives |
| Express adapter (`src/express.js`) | `express` (peer, only if you use it) | Router mounting |
| Examples only | `express` / `flask` | Runnable demos in `examples/` — not imported by the core |

Everything else a project needs is in this repo: widget JS/CSS, SVG icons
(`assets/icons/*.svg`), a sample code-image (`assets/examples/code-sample.svg`),
the 5×7 pixel font (`src/font.js`), word/shape datasets (`src/challenges.js`),
setup wizard (`scripts/ask.js`), and tests (`test/`).

Install nothing: copy `src/` (or `python/maptcha.py`) into your project, set
`MAPTCHA_SECRET`, done. For multi-instance production a Redis client is needed
for the shared store — see `docs/SECURITY.md` (interface documented there).
