"""Flask example integration test (skipped when flask is not installed;
CI installs flask before running the Python suite)."""
import importlib.util
import os
import re
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
os.environ.setdefault("MAPTCHA_SECRET", "test-secret-at-least-32-characters-long!!")

try:
    import flask  # noqa: F401
except ImportError:
    print("flask not installed — skipping flask example test")
    raise SystemExit(0)

spec = importlib.util.spec_from_file_location(
    "flask_example", os.path.join(os.path.dirname(__file__), "..", "examples", "python-flask.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

from maptcha import pow_matches  # noqa: E402


def main():
    client = mod.app.test_client()
    ch = client.post("/api/maptcha/challenge", json={}).get_json()
    assert ch["ok"], ch
    m = re.match(r"(\d+) ([+×−÷]) (\d+)", ch["question"])
    a, op, b = int(m.group(1)), m.group(2), int(m.group(3))
    ans = a + b if op == "+" else a * b if op == "×" else a // b if op == "÷" else a - b
    nonce = 0
    while not pow_matches(ch["challenge_id"], ch["pow"]["salt"], str(nonce), ch["pow"]["bits"]):
        nonce += 1
    time.sleep(2.1)
    res = client.post("/signup", data={
        "email": "a@b.com",
        "maptcha_challenge_id": ch["challenge_id"],
        "maptcha_answer": str(ans),
        "maptcha_pow_nonce": str(nonce),
        "maptcha_website": "",
    })
    assert res.status_code == 200, res.get_json()
    assert res.get_json() == {"ok": True, "email": "a@b.com"}
    print("flask example test passed")


if __name__ == "__main__":
    main()
