# Changelog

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
- Five captcha types: `math`, `sequence`, `code` (noisy SVG), `word`, `shapes`.
- Node + Python cores, zero runtime dependencies; Express/Next/plain-http adapters.
- Setup wizard (`scripts/ask.js`), agent skill (`SKILL.md`), proof-of-work,
  IP binding, honeypot + timing trap, single-use HMAC challenges.
