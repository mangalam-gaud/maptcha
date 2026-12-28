# Contributing

Zero runtime dependencies — keep it that way (Node ≥18 / Python ≥3.9 stdlib only).

```bash
git clone https://github.com/mangalam-gaud/maptcha.git
cd maptcha
node --test test/            # JS suite (23 tests incl. HTTP end-to-end)
python test/test_maptcha.py  # Python suite
node examples/demo-server.js # GUI demo at http://localhost:3000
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
