"""FastAPI example integration test (skipped when fastapi/httpx absent; CI installs them)."""
import importlib.util
import os
import re
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
os.environ.setdefault("MAPTCHA_SECRET", "test-secret-at-least-32-characters-long!!")

try:
    import fastapi, httpx  # noqa: F401
except ImportError:
    print("fastapi/httpx not installed — skipping fastapi example test")
    raise SystemExit(0)

spec = importlib.util.spec_from_file_location(
    "fastapi_example", os.path.join(os.path.dirname(__file__), "..", "examples", "python-fastapi.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

from fastapi.testclient import TestClient  # noqa: E402
from maptcha import pow_matches  # noqa: E402


def main():
    client = TestClient(mod.app)
    ch = client.post("/api/maptcha/challenge", json={}).json()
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
    assert res.status_code == 200, res.text
    assert res.json() == {"ok": True, "email": "a@b.com"}
    print("fastapi example test passed")


if __name__ == "__main__":
    main()
