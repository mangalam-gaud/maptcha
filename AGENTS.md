# AGENTS.md — instructions for AI coding agents (Codex, OpenCode, and any AGENTS.md-aware tool)

This repo **is** the Maptcha skill + library. When a user asks to add a captcha
with Maptcha in *any* project using this repo:

1. Read `SKILL.md` (root) and follow it exactly.
2. **Ask the user first**: stack, captcha type (`math | sequence | code | word | shapes`),
   proof-of-work bits, IP binding, single/multi-instance store. See `PROMPT.md`.
3. Then read `docs/SECURITY.md` and `docs/CAPTCHA-TYPES.md`, copy the matching
   adapter from `src/` or `python/maptcha.py`, wire the widget, verify server-side
   before any other logic, set `MAPTCHA_SECRET` from the environment (≥32 chars,
   never hardcode/commit a real value), and run the tests in `test/`.

Hard rules: never send the answer to the browser; verification is single-use and
server-side only; never weaken the checks in `docs/SECURITY.md` to get green.
Read `SKILL.md` **fully** before writing any maptcha code, and use only APIs
listed in `docs/API.md` / `docs/TWO-FACTOR.md` — if a needed function is not
listed there, it does not exist: stop and ask instead of inventing it.
Universal equivalent lives in `CLAUDE.md` / `GEMINI.md` — same content, tool-specific entry.
