# Maptcha

[![tests](https://github.com/mangalam-gaud/maptcha/actions/workflows/test.yml/badge.svg)](https://github.com/mangalam-gaud/maptcha/actions/workflows/test.yml)
![runtime deps](https://img.shields.io/badge/runtime%20dependencies-zero-brightgreen)
![Node](https://img.shields.io/badge/Node-%E2%89%A518-green)
![Python](https://img.shields.io/badge/Python-%E2%89%A53.9-blue)
![license](https://img.shields.io/badge/license-MIT-blue)

A **self-hosted CAPTCHA** that replaces paid/third-party captchas (reCAPTCHA,
hCaptcha) — no vendor, no third-party API key, no user tracking, no external
requests. The server generates a challenge, stores only an **HMAC of the answer**,
and verifies it server-side. The answer never reaches the browser.

This repo is three things in one:

1. **A library** — zero-dependency Node and Python cores + a vanilla-JS widget.
2. **An Agent Skill** — any AI agent (Claude Code, Codex, OpenCode, Gemini CLI,
   Cursor, Copilot, ChatGPT…) can install it into your project by reading `SKILL.md`.
3. **A GUI demo** — `node examples/demo-server.js` → interactive type picker at
   `http://localhost:3000`.

## Table of contents

- [Captcha types](#captcha-types)
- [Try the GUI demo](#try-the-gui-demo-30-seconds)
- [Use with your AI agent](#use-with-your-ai-agent-claude-codex-gemini-opencode-cursor-copilot-chatgpt)
- [Quick start (manual, no AI)](#quick-start-manual-no-ai)
- [How it works](#how-it-works)
- [Security](#security)
- [Configuration](#configuration)
- [API](#api)
- [Repository layout](#repository-layout)
- [Development](#development)
- [License](#license)

## Captcha types

| Type | Human task | Needs JS | Best for |
|---|---|---|---|
| `math` | "17 + 25 = ?" | No | Default forms, comments, contact |
| `sequence` | "3, 7, 11, 15, ?" | No | Same as math, no-JS friendly |
| `code` | Type the 5 characters in a noisy SVG image | No | Login / signup / password reset |
| `word` | "Select: the planet closest to the Sun" → MERCURY | Widget | Mobile (tap, don't type) |
| `shapes` | "Select all circles" in a 3×3 image grid | Yes | Visual, tap-based flows |

All types share the same server-side machinery (single-use, expiring,
HMAC-stored answers, rate limits, honeypot, timing trap, optional
proof-of-work). Restrict issuance per route with `allowedTypes` so attackers
can't downgrade to the weakest type. Comparison + honest weaknesses:
[`docs/CAPTCHA-TYPES.md`](docs/CAPTCHA-TYPES.md).

## Try the GUI demo (30 seconds)

```bash
git clone https://github.com/mangalam-gaud/maptcha.git
cd maptcha
node examples/demo-server.js   # http://localhost:3000
```

Pick a type, solve the challenge (wait ~2s — that's the timing trap), submit.
No install, no secret setup (an ephemeral demo secret is generated).

Interactive terminal setup instead: `node scripts/ask.js` asks stack, captcha
type, proof-of-work and IP-binding choices, then prints the exact config.

## Use with your AI agent (Claude, Codex, Gemini, OpenCode, Cursor, Copilot, ChatGPT)

Maptcha ships entrypoints for every major agent. Pick yours:

### Universal (works with every agent, including web chat)

1. Clone the repo anywhere: `git clone https://github.com/mangalam-gaud/maptcha.git`
2. In **your project**, tell the agent:

   > Use the Maptcha skill at `<path-to-clone>/SKILL.md`. Ask me the setup
   > questions in `PROMPT.md` first, then install the captcha type I choose.

   Web agents (ChatGPT, Gemini web, claude.ai): paste the repo URL plus the
   contents of [`PROMPT.md`](PROMPT.md), and attach/copy `SKILL.md` + the
   adapter file for your stack (`src/express.js` / `src/next.js` /
   `src/node.js` / `python/maptcha.py`).

### Claude Code

```bash
# global (all projects)
git clone https://github.com/mangalam-gaud/maptcha.git ~/.claude/skills/maptcha
# …or per-project
git clone https://github.com/mangalam-gaud/maptcha.git .claude/skills/maptcha
```

Then in Claude Code just say: *"Add a maptcha captcha to the signup form."*
It triggers from the skill description; Claude also reads this repo's
`CLAUDE.md` automatically when working inside it.

### OpenCode

```bash
git clone https://github.com/mangalam-gaud/maptcha.git .agents/skills/maptcha   # per-project
git clone https://github.com/mangalam-gaud/maptcha.git ~/.config/opencode/skills/maptcha  # global
```

OpenCode also reads the repo-root `AGENTS.md`, so cloning Maptcha alongside
your project and saying *"use maptcha to add a captcha"* works as-is.

### Codex

```bash
git clone https://github.com/mangalam-gaud/maptcha.git ~/.codex/skills/maptcha  # global
git clone https://github.com/mangalam-gaud/maptcha.git .agents/skills/maptcha   # per-project
```

Codex reads `AGENTS.md` at the repo root — the instructions there tell it to
ask your choices first, then follow `SKILL.md`.

### Gemini CLI

```bash
git clone https://github.com/mangalam-gaud/maptcha.git ~/.muse/skills/maptcha  # global
git clone https://github.com/mangalam-gaud/maptcha.git .muse/skills/maptcha   # per-project
```

Gemini CLI also loads `GEMINI.md` from the repo root as project context.

### Cursor

Open this repo's `.cursor/rules/maptcha.mdc` is already wired: clone Maptcha
next to your project, then ask Cursor to follow the `maptcha` rule
(`@maptcha`): *"Add a captcha using the maptcha rule."*

### GitHub Copilot

`.github/muse-instructions.md` is included — clone Maptcha into your
workspace and Copilot picks up the instructions automatically.

### Windows (PowerShell) equivalents

```powershell
git clone https://github.com/mangalam-gaud/maptcha.git $HOME\.claude\skills\maptcha    # Claude Code
git clone https://github.com/mangalam-gaud/maptcha.git $HOME\.codex\skills\maptcha     # Codex
git clone https://github.com/mangalam-gaud/maptcha.git .\.agents\skills\maptcha        # OpenCode / Codex, per-project
```

> The agent must **ask you** stack + type + proof-of-work + IP-binding before
> writing code (`PROMPT.md`). If it doesn't, paste `PROMPT.md` at it — it
> contains the full copy-paste prompt.

## Quick start (manual, no AI)

**Runtime dependencies: none.** Node ≥18 / Python ≥3.9, stdlib only
(details: [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md)).

```bash
# 1. Secret — server environment only, ≥32 random chars, never commit a real value
export MAPTCHA_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
# Windows PowerShell:  $env:MAPTCHA_SECRET = -join ((1..64) | % { '{0:x}' -f (Get-Random -Max 16) })
```

Node / Express:

```js
import { createMaptcha } from 'maptcha';
import { createMemoryStore } from 'maptcha/store-memory';
import { maptchaRoutes, requireMaptcha } from 'maptcha/express';

const captcha = createMaptcha({ store: createMemoryStore(), powBits: 14 });
app.use('/api/maptcha', maptchaRoutes(captcha));
app.post('/signup', requireMaptcha(captcha), signupHandler);  // verify first, then logic
```

```html
<link rel="stylesheet" href="/maptcha/widget.css">
<div data-maptcha data-type="code" data-endpoint="/api/maptcha"></div>
<script type="module" src="/maptcha/widget.js"></script>
```

Python (Flask/FastAPI/plain): copy `python/maptcha.py`, `captcha.issue(ip, ctype)`
+ `captcha.verify(...)` — runnable example in `examples/python-flask.py`.
Next.js: `src/next.js`. Plain `node:http`: `src/node.js`. No-JS forms:
`templates/form.html`. Full walkthrough: [`docs/INTEGRATION.md`](docs/INTEGRATION.md).

## How it works

```
browser ──POST /api/maptcha/challenge {type}──▶ server ──question/image + challengeId──▶ browser
browser ──POST form + answer──▶ server ──consume challenge, compare HMAC (timing-safe)──▶ accept / reject
```

- Answer stored only as `HMAC-SHA256(MAPTCHA_SECRET, challengeId + ":" + answer)`
- 128-bit random challenge IDs, 5-minute expiry, **single-use**: consumed on the
  first verify attempt, so answers can't be brute-forced by retrying
- Per-IP rate limits on issue + verify, honeypot field, minimum-fill-time trap,
  optional proof-of-work and IP binding, `Cache-Control: no-store`, fail-closed
  on a missing/short secret

## Security

Read [`docs/SECURITY.md`](docs/SECURITY.md) before production (threat model,
per-type weaknesses, Redis/multi-instance notes, checklist). Honest scope:
Maptcha is bot **friction**, not proof of humanity — layer it with rate limits,
email verification, and monitoring on auth endpoints.

## Configuration

```js
createMaptcha({
  secret: process.env.MAPTCHA_SECRET, // required, ≥32 chars
  store: createMemoryStore(),          // Redis adapter for multi-instance (docs/SECURITY.md)
  allowedTypes: ['math', 'sequence', 'code', 'word', 'shapes'], // per surface
  ttlMs: 5 * 60 * 1000, powBits: 14,   // proof-of-work bits for auth endpoints
  bindIp: false, minFillMs: 2000,
})
```

## API

`POST /api/maptcha/challenge` `{type}` → `{ok, challengeId, type, question, expiresAt, pow}` (+ `svg`/`options`/`tiles` per type).
`POST /api/maptcha/verify` (or inline on your form) with `maptcha_challenge_id`,
`maptcha_answer`, `maptcha_pow_nonce` → `{ok:true}` or `{ok:false, reason}`.
Full contract: [`docs/API.md`](docs/API.md).

## Repository layout

| Path | What |
|---|---|
| `SKILL.md` | The Agent Skill (any AI) |
| `AGENTS.md` · `CLAUDE.md` · `GEMINI.md` · `.github/muse-instructions.md` · `.cursor/rules/` | Per-agent entrypoints |
| `.agents/skills/maptcha/` · `.claude/` · `.gemini/` · `.opencode/` | Skill-dir pointers for each ecosystem |
| `PROMPT.md` · `scripts/ask.js` | Copy-paste prompt + interactive setup wizard |
| `src/core.js` · `src/challenges.js` · `src/font.js` | Engine, 5 generators, SVG pixel font |
| `src/widget.js/.css` | Browser widget (all types) |
| `src/express.js` · `src/node.js` · `src/next.js` · `python/maptcha.py` | Adapters (zero deps) |
| `examples/demo-server.js` | Interactive GUI demo |
| `examples/` · `templates/` · `assets/` | Stack examples, no-JS snippet, SVG icons |
| `docs/` | `SECURITY.md` · `CAPTCHA-TYPES.md` · `API.md` · `INTEGRATION.md` · `DEPENDENCIES.md` |
| `test/` | Node (`node --test`, 17 tests) + Python suites |

## Development

```bash
node --test test/
python test/test_maptcha.py
node examples/demo-server.js   # GUI
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CHANGELOG.md`](CHANGELOG.md).
Report vulnerabilities privately per [`SECURITY.md`](SECURITY.md).

## License

MIT — see [`LICENSE`](LICENSE). No runtime dependencies.
