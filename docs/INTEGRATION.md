# Integration guide

## 1. Secret

```bash
# Node/Python: generate once per environment, server-side env only
openssl rand -hex 32   # or: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
export MAPTCHA_SECRET=…   # ≥32 chars; app refuses to start without it
```

## 2. Server

Express / Fastify (`node:http` handler) / Next.js / Flask / FastAPI — copy the
adapter for your stack from `examples/` and keep `src/core.js` (or
`python/maptcha.py`) as-is. Multi-instance? Swap `createMemoryStore()` for a
Redis store with the same `set`/`consume` methods; `consume` must be atomic
(Redis `GETDEL`).

## 3. Form (pick one)

- **JS widget** (recommended): `<div data-maptcha>` + `widget.js`/`widget.css`.
  Submits hidden `maptcha_challenge_id`, `maptcha_answer`, `maptcha_pow_nonce`,
  and the honeypot field with your form.
- **No-JS**: server-render `templates/form.html` fields; on submit call
  `captcha.verify(...)` in your handler.

## 4. Protect the route

Verify first, then do business logic. On failure return the reason (400) and stop.

```js
const r = await captcha.verify({ challengeId, answer, ip, powNonce });
if (!r.ok) return res.status(400).json(r);
```

## 5. Options worth knowing

| Option | Default | Notes |
|---|---|---|
| `ttlMs` / `ttl_s` | 5 min | Longer = worse security, easier for slow typists |
| `minFillMs` / `min_fill_s` | 2 s | Timing trap; don't raise above ~3 s (accessibility) |
| `powBits` / `pow_bits` | 0 (off) | 12–16 on login/signup/reset; costs ~0.1–1 s browser CPU |
| `bindIp` / `bind_ip` | false | On if clients have stable IPs; breaks mobile IP rotation mid-challenge |
| `issueLimit`/`verifyLimit` | 20 / 30 per min/IP | Tune per endpoint sensitivity |

## 6. Copy into an existing AI-built project

Point your AI at this repo's `SKILL.md` and say: *"Use the maptcha skill to add a
captcha to the signup form."* It will pick the adapter matching your stack, wire
the widget, and run `docs/SECURITY.md`'s checklist.
