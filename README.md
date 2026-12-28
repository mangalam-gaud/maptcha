<p align="center">
  <img src="logo.svg" alt="Maptcha logo" width="96" height="96">
</p>

<h1 align="center">Maptcha</h1>

<p align="center">
  <strong>Self-hosted CAPTCHA. Zero dependencies. No vendor, no tracking.</strong><br>
  Five challenge types · server-side verification · installable by any AI agent
</p>

<p align="center">
  <a href="https://github.com/mangalam-gaud/maptcha/actions/workflows/test.yml"><img src="https://github.com/mangalam-gaud/maptcha/actions/workflows/test.yml/badge.svg" alt="tests"></a>
  <img src="https://img.shields.io/badge/runtime%20dependencies-zero-brightgreen" alt="zero runtime dependencies">
  <img src="https://img.shields.io/badge/Node-%E2%89%A518-green" alt="Node 18 or newer">
  <img src="https://img.shields.io/badge/Python-%E2%89%A53.9-blue" alt="Python 3.9 or newer">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license">
</p>

---

Maptcha replaces paid third-party captchas (reCAPTCHA, hCaptcha) with a
challenge that lives entirely on your server. The server generates the
question, stores only an **HMAC of the answer**, and checks it on submit —
the answer never reaches the browser.

```text
browser ──POST /challenge──▶ server ──question + id──▶ browser
browser ──form + answer──▶ server ──consume (single-use) + compare HMAC──▶ accept / reject
```

## Types

| Type | Task | JS needed |
|---|---|---|
| `math` | “17 + 25 = ?” | No |
| `sequence` | “3, 7, 11, 15, ?” | No |
| `code` | Type the noisy SVG code image | No |
| `word` | Pick the word matching a clue | Widget |
| `shapes` | Select all matching tiles | Yes |

All types share expiry (5 min), single-use consumption, per-IP rate limits,
a honeypot field, and a minimum-fill-time trap. Details:
[`docs/CAPTCHA-TYPES.md`](docs/CAPTCHA-TYPES.md).

**Also included: 2FA (TOTP)** — RFC 6238 authenticator codes with encrypted
secret storage, replay protection, and single-use recovery codes
(`src/totp.js` / `python/totp.py`). Guide: [`docs/TWO-FACTOR.md`](docs/TWO-FACTOR.md).

## Quick start

```bash
git clone https://github.com/mangalam-gaud/maptcha.git
cd maptcha
node examples/demo-server.js   # GUI demo → http://localhost:3000
```

```bash
# Server secret (≥32 random chars, server env only — never commit a real value)
export MAPTCHA_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
```

**Node (Express):**

```js
import { createMaptcha } from 'maptcha';
import { createMemoryStore } from 'maptcha/store-memory';
import { maptchaRoutes, requireMaptcha } from 'maptcha/express';

const captcha = createMaptcha({ store: createMemoryStore(), powBits: 14 });
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use('/api/maptcha', maptchaRoutes(captcha, { purpose: 'signup' }));
app.post('/signup', requireMaptcha(captcha, { purpose: 'signup' }), signupHandler); // verify first, then logic
```

**Python:** copy `python/maptcha.py` — `captcha.issue(ip, ctype)` /
`captcha.verify(...)`. Example: [`examples/python-flask.py`](examples/python-flask.py).
Next.js: `src/next.js`. Plain `node:http`: `src/node.js`.

```html
<link rel="stylesheet" href="/maptcha/widget.css">
<div data-maptcha data-type="code" data-endpoint="/api/maptcha"></div>
<script type="module" src="/maptcha/widget.js"></script>
```

## Use with your AI agent

Maptcha ships a skill plus an entrypoint for every major agent. Clone it where
your agent looks for skills, then ask it to add a captcha — it will ask which
type you want first ([`PROMPT.md`](PROMPT.md)).

| Agent | Install |
|---|---|
| Claude Code | `git clone … ~/.claude/skills/maptcha` |
| OpenCode | `git clone … .agents/skills/maptcha` |
| Codex | `git clone … ~/.codex/skills/maptcha` |
| Gemini CLI | `git clone … ~/.muse/skills/maptcha` |
| Cursor · Copilot · ChatGPT · Gemini web | Clone anywhere; point the agent at [`SKILL.md`](SKILL.md) + [`PROMPT.md`](PROMPT.md) |

Full per-agent commands (incl. Windows): see [`AGENTS.md`](AGENTS.md) /
[`CLAUDE.md`](CLAUDE.md) / [`GEMINI.md`](GEMINI.md) in this repo.

Prefer a terminal questionnaire? `node scripts/ask.js` asks stack, type,
proof-of-work and IP-binding, then prints your config.

## Security

- Answer stored only as `HMAC-SHA256(MAPTCHA_SECRET, challengeId + ":" + answer)`
- Single-use (consumed on first verify attempt), 5-minute expiry, timing-safe compare
- Fail-closed: refuses to start with a missing/short secret
- Optional proof-of-work and IP binding for auth endpoints

Maptcha is bot **friction**, not proof of humanity — layer it with rate limits
and email verification. Full model: [`docs/SECURITY.md`](docs/SECURITY.md).

Website: the static site source lives in `webapp/` (git-ignored; deploy that
folder by drag-and-drop to Netlify or `vercel webapp` — see `webapp/guide.html`
after your first deploy). It ships `robots.txt`, `sitemap.xml`, and `llms.txt`
for agents/search engines once hosted.

## Layout

| Path | What |
|---|---|
| `SKILL.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` | Agent skill + per-tool entrypoints |
| `src/` | Node core, 5 generators, SVG font, widget, adapters |
| `python/maptcha.py` | Python core (stdlib only) |
| `examples/` | Runnable examples + GUI demo |
| `docs/` | Security, types, API, integration, dependencies |
| `test/` | `node --test` (35 tests incl. HTTP end-to-end) + Python tests |

## Development

```bash
node --test test/
python test/test_maptcha.py
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`CHANGELOG.md`](CHANGELOG.md) ·
[`SECURITY.md`](SECURITY.md)

## License

MIT — see [`LICENSE`](LICENSE). No runtime dependencies.
