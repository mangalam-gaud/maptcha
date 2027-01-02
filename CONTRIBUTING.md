# Contributing

Zero runtime dependencies — keep it that way (Node ≥18 / Python ≥3.9 stdlib only).

```bash
git clone https://github.com/mangalam-gaud/maptcha.git
cd maptcha
npm test                      # JS suite (51 tests incl. HTTP end-to-end + docs guard)
python test/test_maptcha.py   # Python captcha suite
python test/test_totp.py      # Python 2FA suite
python test/test_flask_example.py && python test/test_fastapi_example.py
node examples/demo-server.js  # GUI demo at http://localhost:3000
node scripts/bench.mjs        # performance reference numbers
```

## Releasing

1. Bump `version` in `package.json`, update `CHANGELOG.md`, run all suites + the GUI demo end-to-end.
2. `git tag -a vX.Y.Z -m "Maptcha vX.Y.Z" && git push origin vX.Y.Z` — never move an existing tag; patch problems with a new version.
3. Create the GitHub Release for the tag (API or web UI) with notes from the changelog.
4. npm: the name `maptcha` is currently unclaimed and package metadata is complete. To publish: `npm login && npm publish` (one-time account step; cannot be automated from CI without a token secret). Until then distribution is git/clone + copy `src/` or `python/maptcha.py`.

Rules: Node and Python cores must stay in parity (same types, same wire format);
new challenge types go in `src/challenges.js` **and** `python/maptcha.py` with
tests on both sides; never weaken a security check to get a test green; keep the
answer server-only. Security issues: see `SECURITY.md`.
