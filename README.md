# Maptcha

Self-hosted CAPTCHA that replaces paid/third-party captchas (reCAPTCHA, hCaptcha).
No vendor, no API key to a third party, no user tracking, no external requests.
The server generates a short math question, stores only an **HMAC of the answer**,
and checks it on the server. The answer never reaches the browser.

```
browser ──POST /challenge──▶ server ──question + challengeId──▶ browser
browser ──POST form + answer──▶ server ──verify (single-use, expiring)──▶ accept/reject
```

## For AI agents

This repo is also an [Agent Skill](https://agentskills.io): `SKILL.md` at the root
tells any AI (Claude, Codex, OpenCode, Cursor…) exactly how to install Maptcha into
a project. Clone/copy it into your skills folder, or just point your AI at it:

```bash
git clone https://github.com/<you>/maptcha-skill.git
# Claude Code:  .claude/skills/maptcha/   Codex/OpenCode: .agents/skills/maptcha/
cp -r maptcha-skill <your-skills-dir>/maptcha
```

## Captcha types

Five types, same secure core — **`math` · `sequence` · `code`** (noisy SVG image, answer only as pixels) **· `word`** (pick the word matching a clue) **· `shapes`** (select all matching tiles in an image grid). Full comparison: [`docs/CAPTCHA-TYPES.md`](docs/CAPTCHA-TYPES.md). Not sure which? Run the setup prompt: `node scripts/ask.js` — it asks your stack, type, proof-of-work and IP-binding choices and prints the config. **Runtime dependencies: none** (Node ≥18 / Python ≥3.9 stdlib only — see [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md)).

## Quick start (Node)

```bash
export MAPTCHA_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
```

```js
import { createMaptcha } from 'maptcha';
import { createMemoryStore } from 'maptcha/store-memory';
import { maptchaRoutes, requireMaptcha } from 'maptcha/express';

const captcha = createMaptcha({ store: createMemoryStore() }); // secret from env
app.use('/api/maptcha', await maptchaRoutes(captcha));
app.post('/signup', requireMaptcha(captcha), signupHandler);
```

```html
<link rel="stylesheet" href="/maptcha/widget.css">
<div data-maptcha data-endpoint="/api/maptcha"></div>
<script type="module" src="/maptcha/widget.js"></script>
```

Python is the same shape — see `examples/python-flask.py`. Next.js: `src/next.js`.
Plain `node:http`: `src/node.js`. No-JS forms: `templates/form.html`.

## Security properties

- Answer stored only as `HMAC-SHA256(MAPTCHA_SECRET, challengeId + ":" + answer)`
- 128-bit random challenge ids, 5-minute expiry, **single-use** (consumed on first
  verify attempt — no answer-guessing retries)
- Constant-time comparison, per-IP rate limits on issue + verify (fail closed)
- Honeypot field + minimum-fill-time trap, optional proof-of-work, optional IP binding
- `Cache-Control: no-store` on challenge/verify responses

Read [`docs/SECURITY.md`](docs/SECURITY.md) before production use. Maptcha is
friction against naive bots, not proof of humanity — layer it (rate limits, email
verification, monitoring) on sensitive endpoints.

## Layout

| Path | What |
|---|---|
| `SKILL.md` | Agent Skill: instructions for any AI to install this |
| `src/core.js` | Framework-agnostic issue/verify (Node, zero deps) |
| `src/widget.js` / `.css` | Browser widget (vanilla JS, accessible) |
| `src/express.js`, `src/node.js`, `src/next.js` | Adapters |
| `python/maptcha.py` | Python core (stdlib only) |
| `examples/`, `templates/` | Runnable examples + copy-paste snippets |
| `docs/` | `SECURITY.md`, `API.md`, `INTEGRATION.md` |
| `test/` | `node --test` + python tests |

MIT licensed. No runtime dependencies.
