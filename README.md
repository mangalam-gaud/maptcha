<p align="center">
  <img src="logo.svg" alt="Maptcha logo" width="96" height="96">
</p>

<h1 align="center">Maptcha</h1>

<p align="center">
  <strong>Self-hosted CAPTCHA + 2FA. Zero dependencies. No vendor, no tracking.</strong><br>
  Seven captcha types · TOTP two-factor login · any AI agent can install it
</p>

<p align="center">
  <a href="https://github.com/mangalam-gaud/maptcha/actions/workflows/test.yml"><img src="https://github.com/mangalam-gaud/maptcha/actions/workflows/test.yml/badge.svg" alt="tests"></a>
  <img src="https://img.shields.io/badge/runtime%20dependencies-zero-brightgreen" alt="zero runtime dependencies">
  <img src="https://img.shields.io/badge/Node-%E2%89%A518-green" alt="Node 18 or newer">
  <img src="https://img.shields.io/badge/Python-%E2%89%A53.9-blue" alt="Python 3.9 or newer">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license">
</p>

---

<p align="center">
  <img src="assets/screenshot.png" alt="Maptcha demo form with a math challenge" width="720">
</p>

Maptcha replaces paid third-party captchas (reCAPTCHA, hCaptcha) with a
challenge that lives entirely on your server, and adds authenticator-app
two-factor login (TOTP) on the same zero-dependency cores.

## Try it (30 seconds)

```bash
git clone https://github.com/mangalam-gaud/maptcha.git
cd maptcha
node examples/demo-server.js   # GUI demo → http://localhost:3000  (all 7 captcha types)
```

Setup questionnaire instead? `node scripts/ask.js` asks stack, type,
proof-of-work and 2FA choices, then prints your config.

## Use it with your AI agent

Copy this prompt into your agent (Claude Code, Codex, OpenCode, Gemini CLI,
Cursor, Copilot — or any chat agent with this repo linked):

```text
Use the Maptcha skill in this repo (SKILL.md). Ask me the setup questions in
PROMPT.md first (stack, captcha type, proof-of-work, IP binding, 2FA yes/no),
then install Maptcha following SKILL.md + docs/INTEGRATION.md exactly.
Do not invent APIs that are not listed in docs/API.md.
```

Per-agent clone commands, Windows variants, and the universal fallback:
see the **Guides** below (`AGENTS.md` / `CLAUDE.md` / `GEMINI.md` in this repo
are picked up automatically by their respective tools).

## Quick start (manual)

```bash
export MAPTCHA_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
```

```js
import { createMaptcha } from 'maptcha';
import { createMemoryStore } from 'maptcha/store-memory';
import { maptchaRoutes, requireMaptcha } from 'maptcha/express';

const captcha = createMaptcha({ store: createMemoryStore(), powBits: 14 });
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use('/api/maptcha', maptchaRoutes(captcha, { purpose: 'signup' }));
app.post('/signup', requireMaptcha(captcha, { purpose: 'signup' }), signupHandler);
```

```html
<link rel="stylesheet" href="/maptcha/widget.css">
<div data-maptcha data-type="code" data-endpoint="/api/maptcha"></div>
<script type="module" src="/maptcha/widget.js"></script>
```

Python, Next.js, plain `node:http`, FastAPI: exact steps in the guides below.

## Guides

| Guide | Covers |
|---|---|
| [`docs/INTEGRATION.md`](docs/INTEGRATION.md) | Step-by-step setup per stack (Express, Next.js, node:http, Flask, FastAPI), widget, Redis, troubleshooting |
| [`docs/TWO-FACTOR.md`](docs/TWO-FACTOR.md) | 2FA/TOTP: required components, enrollment + login flows, recovery codes, security rules |
| [`docs/API.md`](docs/API.md) | Wire contract and exact JS/Python function signatures |
| [`docs/CAPTCHA-TYPES.md`](docs/CAPTCHA-TYPES.md) | The seven types compared — pick by surface |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Threat model, honest limits, production checklist |
| [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) | Measured throughput per type + how to reproduce |
| [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md) | What you install (nothing at runtime) and what stays in your project |
| [`SKILL.md`](SKILL.md) | The agent skill — the full instructions an AI follows |
| [`PROMPT.md`](PROMPT.md) | The copy-paste prompt shown above, with the setup questions |
| [`docs/LAUNCH.md`](docs/LAUNCH.md) | Launch kit: ready-to-post announcements and contribution targets |

Website source lives in `webapp/` (tracked in this repo; root `netlify.toml` points Netlify at it):
`scripts/deploy-netlify.ps1` / `.sh` deploy it in one command after a one-time
`netlify login`.

## Development

```bash
npm test                          # JS suite
python test/test_maptcha.py       # Python captcha suite
python test/test_totp.py          # Python 2FA suite
```

[`CONTRIBUTING.md`](CONTRIBUTING.md) · [`CHANGELOG.md`](CHANGELOG.md) ·
[`SECURITY.md`](SECURITY.md)

## License

MIT — see [`LICENSE`](LICENSE). No runtime dependencies.
