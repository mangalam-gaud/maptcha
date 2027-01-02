# Changelog

## 1.4.1
- Slider records store only an HMAC set of in-tolerance positions (no
  plaintext target/tolerance anywhere, server or wire).
- Adaptive escalation is shared-capable: `createRedisFailureTracker` /
  `RedisFailureTracker` injection points in both cores.
- Real-browser E2E in CI (Chromium drives the actual widget + demo server,
  incl. proof-of-work).
- Complete TOTP login examples (Express + Flask, QR enrollment, recovery
  codes) with end-to-end tests; `scripts/check-metadata.mjs` validator;
  PWA worker v3 with per-page offline fallback. v1.4.0 superseded.

## 1.4.0
- Harder, adaptive challenges (researched against OWASP Bot Management guidance):
  difficulty tiers (`low|normal|high` — bigger math operands, quadratic
  sequences, longer/noisier codes, 4×4 grids, tighter slider tolerance) and
  adaptive proof-of-work escalation (+1 bit per failed verify per IP, cap
  base+8, shared-capable via `failureTracker`/`failure_tracker`).
- New types: `slider` (drag piece into frame; target/tolerance never leave
  the server) and `oddone` (select the different tile). Seven types total,
  both languages, widget + demo + webapp playground covered.
- PWA: service worker (`webapp/sw.js`, cache-first statics, offline fallback),
  installable manifest fields, offline page; registration is HTTPS/localhost-gated.
- `metadata.json` recording flow: `templates/metadata.json` + wizard
  (`scripts/ask.js --write`) merges a `"maptcha"` section into the consuming
  project's `metadata.json` (preserving other keys, refusing malformed JSON).
- Skill/docs synced (API, INTEGRATION, CAPTCHA-TYPES, SECURITY, SKILL) with
  anti-drift tests extended to the new files and APIs.

## 1.3.0
- Webapp motion layer (`webapp/motion.js`, GSAP + ScrollTrigger via CDN,
  fully guarded): hero intro timeline, pointer-tracked 3D tilt on the
  screenshot frame, scrub parallax (copy vs. frame counter-drift), staged
  scroll reveals per section, reading-progress bar on home + guide.
  Skipped entirely under `prefers-reduced-motion`; page is fully visible
  if the CDN scripts fail (all tweens are `from()`).

## 1.2.6
- Webapp: fix mobile hero overflow (`minmax(0,1fr)` tracks + `overflow-x:clip`
  guard), smaller heading under 640px; `<noscript>` states for playground and
  TOTP demo; TOTP reload warning; segmented tabs no longer wrap awkwardly;
  guide back-to-top. DOM tests now cover word/shapes/code/TOTP/copy paths.

## 1.2.5
- Webapp: `scroll-margin-top` for anchored sections under the sticky header;
  mobile nav wraps instead of disappearing; type table scrolls horizontally
  on small screens instead of hiding columns; guide gains an on-page TOC.
- Playground: shapes empty-submit is friendly validation (not a consumed
  failure); TOTP demo submits on Enter with graceful WebCrypto-unavailable
  handling; copy buttons actually select text when the Clipboard API fails.
- Hero screenshot cropped to the demo form and relabeled (no localhost text);
  DOM tests now cover word/shapes/code/TOTP/copy paths in jsdom.

## 1.2.4
- Webapp premium polish: restrained product UI (system sans, slate palette,
  rectangular controls), real demo screenshot in a browser frame in the hero,
  simplified deploy instructions.

## Unreleased
- `webapp/` is now tracked in git (removed from `.gitignore` at owner request)
  with a root `netlify.toml` for git-based Netlify deploys. `.gitignore` will
  only be revisited after the site is confirmed hosted.

## 1.2.3
- Widget: fix WebCrypto `importKey` algorithm form for Chrome/Edge (PoW
  could never complete there); PoW errors no longer erase the rendered
  challenge. Standard-form widget styling; word options are plain radio rows.
- README demo media is now a real screenshot of the running demo
  (`assets/screenshot.png`), replacing the synthetic GIF.

## 1.2.2
- README demo GIF; launch kit (`docs/LAUNCH.md`); npm-ready package metadata
  (`private` removed — publishing needs only `npm login && npm publish`).

## 1.2.1
- Redis Lua eval now supports both node-redis (object form) and ioredis
  (positional form); caught by the live-Redis CI job. v1.2.0 superseded.

## 1.2.0
- Shared Redis rate limiters (`createRedisRateLimiter` / `RedisRateLimiter`)
  with injectable limiters in both cores; live-Redis integration tests in CI
  (real Redis service) for store + limiter.
- Python Fernet helpers for TOTP secret encryption (`encrypt_totp_secret`).
- Widget accessibility fallback: code/shapes challenges offer "Use a math
  question instead".
- `scripts/bench.mjs` + `docs/PERFORMANCE.md` (measured reference numbers);
  one-command Netlify deploy scripts; npm package metadata completed
  (still `private` until the owner claims the name with `npm publish`).

## 1.1.1
- Guide rewrite for AI agents: complete `SKILL.md` (exact copy lists incl.
  `challenges.js`/`font.js`, signature tables, error-reason map, "invent
  nothing" rule), per-stack `docs/INTEGRATION.md` with runnable snippets,
  expanded `docs/API.md`. Fixed Next example (missing `await`, invented
  export), Windows static path in Express example, FastAPI example filename
  (`python_fastapi.py`, uvicorn-importable). Anti-drift docs test added.

## 1.1.0
- TOTP two-factor authentication: `src/totp.js` + `python/totp.py` (RFC 6238,
  verified against Appendix B vectors), recovery codes, AES-256-GCM secret
  encryption helper, full guide in `docs/TWO-FACTOR.md`.
- Widget gains a small “Secured by Maptcha” attribution line (opt out with
  `data-attribution="false"`).

## 1.0.5
- CI: install python-multipart (FastAPI forms); pin jsdom 24. No runtime changes since 1.0.4.

## 1.0.4
- Playground DOM test skips cleanly in CI checkouts (webapp/ is git-ignored by owner decision); runs locally.

## 1.0.3
- CI: pin jsdom 24 (latest jsdom's ESM-only transitive dep breaks Node 18/20/22 test runs).

## 1.0.2
- Tested Express 4 (CI job), real Next.js `NextRequest`, FastAPI example; playground now browser-tested via jsdom.
- Widget PoW partial-byte fix (same bug as Python in 1.0.1); periodic-secret rejection; PNG logo redrawn to match SVG.

## 1.0.1
- Python/widget proof-of-work: partial-byte bug made non-multiple-of-8
  difficulties (e.g. 12 bits) unsatisfiable — fixed in both, regression-tested.
- Tested Express and Next adapters + Flask example in CI; Python 3.9 job restored.
- Purpose binding on in all examples; Next forwarded-IP trust warns when off.

## Unreleased
- Purpose-bound challenges (`purpose` on issue/verify), shipped Redis stores
  (`src/store-redis.js`, Python `RedisStore`), multipart form parsing in the
  `node:http` adapter, per-tile shape randomization, per-glyph code jitter,
  secret low-entropy rejection, Next.js forwarded-IP trust now opt-in.
- Agent entrypoints for every tool: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`,
  `.github/muse-instructions.md`, `.cursor/rules/maptcha.mdc`, and skill
  pointers in `.agents/`, `.claude/`, `.gemini/`, `.opencode/` skill dirs.
- Interactive GUI demo (`examples/demo-server.js`, zero deps).
- CI workflow (Node 18/20/22 × Python 3.9/3.12).

## 1.0.0
- ⚠️ Superseded by 1.0.1: Python/widget proof-of-work could never verify at non-multiple-of-8 difficulties. Do not deploy v1.0.0.
- Five captcha types: `math`, `sequence`, `code` (noisy SVG), `word`, `shapes`.
- Node + Python cores, zero runtime dependencies; Express/Next/plain-http adapters.
- Setup wizard (`scripts/ask.js`), agent skill (`SKILL.md`), proof-of-work,
  IP binding, honeypot + timing trap, single-use HMAC challenges.
