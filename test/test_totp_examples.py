"""End-to-end TOTP login flow against the Flask example (skipped without deps)."""
import importlib.util
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
os.environ.setdefault("MAPTCHA_SECRET", "test-secret-at-least-32-characters-long!!")

try:
    import flask, qrcode, cryptography  # noqa: F401
except ImportError:
    print("flask/qrcode/cryptography not installed — skipping totp example test")
    raise SystemExit(0)

spec = importlib.util.spec_from_file_location(
    "flask_totp", os.path.join(os.path.dirname(__file__), "..", "examples", "python-flask-totp.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

from totp import totp_code  # noqa: E402


def main():
    c = mod.app.test_client()
    assert c.post("/register", data={"email": "a@b.com", "password": "pw"}).status_code == 200
    enroll = c.post("/2fa/enroll", data={"email": "a@b.com"}).get_json()
    assert enroll["ok"] and enroll["qrCodeDataUrl"].startswith("data:image/png;base64,")
    assert len(enroll["recoveryCodes"]) == 8
    code = totp_code(enroll["secret"])
    assert c.post("/2fa/confirm", data={"email": "a@b.com", "code": code}).get_json() == {"ok": True}

    # login without 2FA proof → step-up required. Fresh captcha per attempt:
    # a failed verify consumes the challenge AND escalates this IP's PoW, so
    # solves must always target the bits of the challenge just issued.
    import re
    from maptcha import pow_matches

    def fresh_login(ip):
        ch = c.post("/api/maptcha/challenge", json={}, environ_base={"REMOTE_ADDR": ip}).get_json()
        print("CHALLENGE for", ip, ":", {k: ch.get(k) for k in ("ok", "challenge_id", "pow", "type")})
        assert ch["ok"], ch
        m = re.match(r"(\d+) ([+×−÷]) (\d+)", ch["question"])
        a, op, b = int(m.group(1)), m.group(2), int(m.group(3))
        ans = a + b if op == "+" else a * b if op == "×" else a // b if op == "÷" else a - b
        nonce = 0
        while not pow_matches(ch["challenge_id"], ch["pow"]["salt"], str(nonce), ch["pow"]["bits"]):
            nonce += 1
        pass
        time.sleep(2.1)
        return c.post("/login", data={
            "email": "a@b.com", "password": "pw",
            "maptcha_challenge_id": ch["challenge_id"], "maptcha_answer": str(ans),
            "maptcha_pow_nonce": str(nonce), "maptcha_website": "",
        }, environ_base={"REMOTE_ADDR": ip}).get_json()

    login = fresh_login("10.0.0.1")
    assert login["stepUpRequired"], login

    # verify with a current code → session. Confirm already consumed the
    # current step, so wait for the next 30s boundary for a fresh code.
    wait = 31 - (time.time() % 30)
    print(f"waiting {wait:.0f}s for next TOTP step…")
    time.sleep(wait)
    current = totp_code(enroll["secret"])
    v = c.post("/2fa/verify", data={"pendingToken": login["pendingToken"], "code": current})
    assert v.get_json()["ok"], v.get_json()

    # recovery code works once via a second step-up
    login2 = fresh_login("10.0.0.2")
    assert login2["stepUpRequired"], login2
    rec = enroll["recoveryCodes"][0]
    v2 = c.post("/2fa/verify", data={"pendingToken": login2["pendingToken"], "code": rec})
    assert v2.get_json()["ok"], v2.get_json()
    print("flask totp login example test passed")


if __name__ == "__main__":
    main()
