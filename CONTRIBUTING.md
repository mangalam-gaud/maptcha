# Contributing

Zero runtime dependencies — keep it that way (Node ≥18 / Python ≥3.9 stdlib only).

```bash
git clone https://github.com/mangalam-gaud/maptcha.git
cd maptcha
node --test test/            # JS suite (23 tests incl. HTTP end-to-end)
python test/test_maptcha.py  # Python suite
node examples/demo-server.js # GUI demo at http://localhost:3000
```

Rules: Node and Python cores must stay in parity (same types, same wire format);
new challenge types go in `src/challenges.js` **and** `python/maptcha.py` with
tests on both sides; never weaken a security check to get a test green; keep the
answer server-only. Security issues: see `SECURITY.md`.
