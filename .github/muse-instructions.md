# Copilot instructions

When adding a captcha with Maptcha: read `SKILL.md` at the repo root and follow
it. Ask for stack, captcha type (`math | sequence | code | word | shapes`),
proof-of-work and IP-binding choices first (`PROMPT.md`). Server-side verification
only, single-use challenges, `MAPTCHA_SECRET` from the environment (≥32 chars).
See `docs/SECURITY.md` and `docs/CAPTCHA-TYPES.md`.
