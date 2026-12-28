# Copy-paste prompt

Paste this to any AI (Claude, ChatGPT, Codex, OpenCode, Cursor…) with this repo
cloned or its URL. The AI must ask you the setup questions first, then integrate.

```text
Use the Maptcha skill in this repo (SKILL.md). Do NOT add a paid/third-party
captcha and do NOT install a captcha dependency — Maptcha is self-hosted.
Before writing code, ask me these questions (one message, numbered options):
  1. Which stack? (Express / Next.js / plain Node http / Flask / FastAPI)
  2. Which captcha type? (math, sequence, code-image, word-pick, shapes-grid,
     or allow several — see docs/CAPTCHA-TYPES.md)
  3. Proof-of-work on? (recommended 14 bits for login/signup)
  4. Bind challenges to the issuing IP? (yes/no)
  5. Single instance or multi-instance? (multi-instance needs a Redis store)
  6. Also add 2FA (TOTP authenticator codes + recovery codes)? (yes/no)
Then: wire the widget, add server-side verification BEFORE any other logic on
the protected route, set MAPTCHA_SECRET from the environment (never hardcode),
run the tests in test/, and walk me through docs/SECURITY.md's checklist.
If I said yes to 2FA: follow docs/TWO-FACTOR.md — TOTP secret generated
server-side, encrypted at rest (separate TOTP_ENCRYPTION_KEY), recovery codes
hashed, lastUsedStep persisted to block replay, attempts rate-limited.
```

## Or run the interactive wizard

```bash
node scripts/ask.js            # prints config
node scripts/ask.js --write    # also writes maptcha.config.json
```
