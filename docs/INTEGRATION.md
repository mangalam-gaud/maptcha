# Integration guide

Exact, copy-pasteable steps for every supported stack. If a function, file, or
option is not named here or in `docs/API.md`, it does not exist — do not invent it.

## 0. Before you start

1. **Secret:** generate once per environment, server-side only:
   `openssl rand -hex 32` (or the Node one-liner in `README.md`). ≥32 chars,
   ≥12 distinct characters, non-periodic. Set as `MAPTCHA_SECRET`.
   The server throws at startup without it — that is intentional.
2. **Copy the files for your stack** (exact lists in `SKILL.md` §Step 2).
   JS cores are ESM (`core.js` → `challenges.js` → `font.js`); keep them
   together. Python is single-file (`python/maptcha.py`; add `python/totp.py`
   only for 2FA).
3. **Pick options deliberately:** `allowedTypes` per surface, `purpose`
   (recommended: same string on issue + verify, e.g. `'signup'`),
   `powBits` 12–16 on auth endpoints (0 = off), `bindIp` only with stable IPs.

## 1. Express (complete, runnable — see `examples/express-server.js`)

```js
import express from 'express';
import { createMaptcha } from './maptcha/core.js';
import { createMemoryStore } from './maptcha/store-memory.js';
import { maptchaRoutes, requireMaptcha } from './maptcha/express.js';

const captcha = createMaptcha({ store: createMemoryStore(), powBits: 14 });
const app = express();
app.use(express.json());                                  // REQUIRED, before maptcha routes
app.use(express.urlencoded({ extended: false }));         // REQUIRED for form posts
app.use('/api/maptcha', maptchaRoutes(captcha, { purpose: 'signup' }));
app.use('/maptcha', express.static('./maptcha'));         // serves widget.js / widget.css
app.post('/signup', requireMaptcha(captcha, { purpose: 'signup' }), signupHandler);
```

Omitting the body parsers is the #1 integration bug: `req.body` stays
`undefined` and every verify returns `invalid`. Behind a trusted proxy only:
`maptchaRoutes(captcha, { trustProxyIp: true, purpose: 'signup' })`.

## 2. Next.js App Router

Shared instance first — `lib/captcha.ts|js` (module singleton so challenges
survive across requests in one process):

```js
import { createMaptcha } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
export const captcha = createMaptcha({ store: createMemoryStore(), powBits: 14 });
```

`app/api/maptcha/challenge/route.js`:

```js
import { captcha } from '../../../../lib/captcha.js';
import { maptchaChallenge } from '../../../../src/next.js';
export async function POST(req) {
  return maptchaChallenge(captcha, req, { trustProxyIp: true, purpose: 'signup' });
}
```

`app/api/maptcha/verify/route.js`: same shape with `maptchaVerify`.
Protected route/action: `const r = await verifyFromRequest(captcha, req, { trustProxyIp: true, purpose: 'signup' }, parsedBody)` — pass your already-read JSON body as the 4th arg to avoid reading the request twice.
`trustProxyIp` default is **false** (no IP → rate limits/IP-binding off, with a
one-time console warning). Enable only on Vercel/Netlify/Cloudflare-style
platforms that overwrite `X-Forwarded-For`. Copy `widget.js`/`widget.css`
into `public/` (adjust the import paths above to your layout). Full example:
`examples/nextjs-route.js`.

## 3. Plain Node `node:http` / Fastify

```js
import { createServer } from 'node:http';
import { createMaptchaHandler, verifyRequest } from './maptcha/node.js';

const handler = createMaptchaHandler(captcha, { purpose: 'signup' });
createServer(async (req, res) => {
  if (req.url.startsWith('/api/maptcha/')) return handler(req, res);
  if (req.url === '/signup') {
    const r = await verifyRequest(req, captcha, { purpose: 'signup' });
    if (!r.ok) { res.writeHead(400, {'content-type':'application/json'}); return res.end(JSON.stringify(r)); }
    // ... business logic (body now cached on req._maptchaBody)
  }
}).listen(3000);
```

The handler parses JSON, urlencoded, and multipart form bodies (text fields
only). For Fastify, register equivalent routes calling `captcha.issue/verify`
directly — there is no Fastify-specific adapter; do not invent one.

## 4. Flask (see `examples/python-flask.py`)

```python
import os
from maptcha import Maptcha, MemoryStore

captcha = Maptcha(secret=os.environ["MAPTCHA_SECRET"], store=MemoryStore(), pow_bits=14)

@app.post("/api/maptcha/challenge")
def challenge():
    result = captcha.issue(ip=request.remote_addr, purpose="signup")
    return jsonify(result), (200 if result["ok"] else 429)

@app.post("/signup")
def signup():
    if request.form.get("maptcha_website"):
        return jsonify(ok=False, reason="honeypot"), 400
    result = captcha.verify(request.form.get("maptcha_challenge_id"),
                            request.form.get("maptcha_answer"),
                            ip=request.remote_addr, purpose="signup")
    ...
```

Serve `widget.js`/`widget.css` from Flask `static/`. Run:
`flask --app examples/python-flask.py run`.

## 5. FastAPI (see `examples/python_fastapi.py`)

Same core calls inside your routes (`captcha.issue(ip=..., purpose="signup")`);
form fields declared with `Form(...)`. Requires `python-multipart` for form
parsing (pip install fastapi httpx python-multipart in dev). Run:
`uvicorn python_fastapi:app --app-dir examples`.

## 6. Multi-instance (Redis)

JS: `createRedisStore({ client })` from `src/store-redis.js` with your
`redis`/`ioredis` client, plus `createRedisRateLimiter({ client, limit, windowMs })`
passed as `{ issueLimiter, verifyLimiter }` for shared limits, and
`createRedisFailureTracker({ client })` passed as `{ failureTracker }` so
adaptive PoW escalation is shared too.
Python: `RedisStore(client)` + `RedisRateLimiter(client, limit, window_s)`
(passed as `issue_limiter=`/`verify_limiter=`) + `RedisFailureTracker(client)`
(passed as `failure_tracker=`) (`getdel` required — Redis ≥6.2; the store
fails closed otherwise). The in-memory store and rate limiters are
per-process: without Redis, challenges don't survive across instances,
limits multiply per instance, and escalation resets per instance. Client
contract is integration-tested against a real Redis in CI
(`test/redis-live.test.js`, `test/test_redis_live.py`).

## 7. Form side (all stacks, identical contract)

Widget (recommended): `<div data-maptcha data-type="code" data-endpoint="/api/maptcha">`
+ `widget.js`/`widget.css` served statically. It submits hidden fields
`maptcha_challenge_id`, `maptcha_answer`, `maptcha_pow_nonce`, honeypot
`maptcha_website`, and shows a small “Secured by Maptcha” line
(`data-attribution="false"` hides it).
No-JS: server-render `templates/form.html` — call `issue()` during render,
embed the returned id/prompt/svg/options/tiles, call `verify()` on submit.
PoW, `shapes`, `slider`, and `oddone` need the JS widget.

## 8. Options reference

| Option | JS | Python | Default | Guidance |
|---|---|---|---|---|
| TTL | `ttlMs` | `ttl_s` | 5 min | Longer = worse security |
| Min fill | `minFillMs` | `min_fill_s` | 2000 ms / 2 s | Don't exceed ~3 s (accessibility) |
| Proof-of-work | `powBits` | `pow_bits` | 0 | 12–16 on auth endpoints |
| IP binding | `bindIp` | `bind_ip` | false | Breaks on mobile IP rotation |
| Allowed types | `allowedTypes` | `allowed_types` | all seven | Restrict per surface |
| Difficulty | `difficulty` on issue / `data-difficulty` | `difficulty=` on issue | `normal` | `low|normal|high` per challenge |
| Adaptive escalation | `failureTracker` | `failure_tracker=` | in-memory | Inject Redis tracker for shared escalation |
| Purpose | `purpose` | `purpose` | null (unbound) | Set the same value issue+verify |
| Shared limiters | `issueLimiter`/`verifyLimiter` | `issue_limiter=`/`verify_limiter=` | in-memory | Inject Redis limiters for multi-instance |
| Rate limits | `issueLimit`/`verifyLimit` | `issue_limit`/`verify_limit` | 20 / 30 per min/IP | Tune per endpoint sensitivity |

## 9. Verify your integration

Success once, replay fails, wrong answer fails *and* consumes, submit <2 s
fails `too_fast`. Then record the integration in your project's
`metadata.json` (`"maptcha"` section — template `templates/metadata.json`,
wizard `node scripts/ask.js --write` merges it, preserving other keys).
Then run this repo's suites:
`npm test` (incl. real-browser E2E), `python test/test_maptcha.py`,
`python test/test_totp.py`, `python test/test_flask_example.py`,
`python test/test_fastapi_example.py`, `python test/test_totp_examples.py`.

## 9b. Complete login example (captcha + 2FA)

`examples/express-totp-login.js` and `examples/python-flask-totp.py` show the
composed flow: register → login (captcha verified first, then password) →
TOTP step-up with QR enrollment and single-use recovery codes. Copy whichever
matches your stack; persist the encrypted secret, last-used step, and hashes.

## 10. Troubleshooting (reason → cause → fix)

| Reason | Cause | Fix |
|---|---|---|
| `invalid` on every submit | Body parser missing (Express) or field names wrong | Register parsers first; use exact field names above |
| `not_found` | Reused/consumed challenge, or multi-instance without Redis | Fetch fresh challenge per attempt; use Redis store |
| `too_fast` | Submitted in <2 s | Fetch fresh challenge; wait |
| `purpose_mismatch` | Issue/verify purpose differ (or one side missing) | Same `purpose` string both sides |
| `pow_failed` | PoW unsolved/expired nonce (widget does this automatically) | Use the JS widget; don't hand-roll |
| `type_not_allowed` | Type not in `allowedTypes` | исполнительного Allow the type server-side or change `data-type` |
| Startup throw | `MAPTCHA_SECRET` missing/short/repeating | Set a generated ≥32-char secret |
