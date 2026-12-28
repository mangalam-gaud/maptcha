# CLAUDE.md

To install Maptcha as a captcha in a project, follow **`SKILL.md`** in this repo
(also auto-loadable as a skill from `.claude/skills/maptcha/`).

Read `SKILL.md` **fully** before writing any maptcha code, and use only APIs
listed in `docs/API.md` / `docs/TWO-FACTOR.md` — if a needed function is not
listed there, it does not exist: stop and ask instead of inventing it.

Short version: ask the user for stack + captcha type (`math | sequence | code |
word | shapes`) + proof-of-work + IP binding + optional 2FA TOTP first (`PROMPT.md`), read
`docs/SECURITY.md`, copy the adapter for their stack (`src/express.js`,
`src/next.js`, `src/node.js`, or `python/maptcha.py`), add the widget
(`src/widget.js`), verify on the server before anything else, and set
`MAPTCHA_SECRET` (≥32 random chars) in the server environment only.
