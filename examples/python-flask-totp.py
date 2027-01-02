"""Flask mirror of examples/express-totp-login.js: CAPTCHA + password + TOTP 2FA
with QR enrollment and recovery codes. Users live in memory for demo clarity —
persist user.totp_secret_enc / totp_last_step / recovery_hashes in your DB.

Run: pip install flask qrcode[pil] cryptography &&
     set MAPTCHA_SECRET=... && set TOTP_ENCRYPTION_KEY=... (a Fernet key) &&
     python examples/python-flask-totp.py
"""
import io
import os
import secrets
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
os.environ.setdefault("MAPTCHA_SECRET", "demo-secret-at-least-32-characters-long!!")

import qrcode
from cryptography.fernet import Fernet
from flask import Flask, jsonify, request
from maptcha import Maptcha, MemoryStore
from totp import (build_otpauth_uri, decrypt_totp_secret, encrypt_totp_secret,
                  generate_recovery_codes, generate_totp_secret, hash_recovery_code,
                  verify_recovery_code, verify_totp)

app = Flask(__name__)
captcha = Maptcha(store=MemoryStore(), pow_bits=12)
TOTP_KEY = os.environ.get("TOTP_ENCRYPTION_KEY") or Fernet.generate_key().decode()
users = {}
pending = {}


@app.post("/api/maptcha/challenge")
def challenge():
    result = captcha.issue(ip=request.remote_addr, ctype="math", purpose="login")
    return jsonify(result), (200 if result["ok"] else 429)


@app.post("/register")
def register():
    users[request.form["email"]] = {
        "password": request.form["password"],
        "totp_secret_enc": None, "totp_last_step": -1, "recovery_hashes": [],
    }
    return jsonify(ok=True)


@app.post("/login")
def login():
    if request.form.get("maptcha_website"):
        return jsonify(ok=False, reason="honeypot"), 400
    chk = captcha.verify(request.form.get("maptcha_challenge_id"), request.form.get("maptcha_answer"),
                         ip=request.remote_addr, pow_nonce=request.form.get("maptcha_pow_nonce"),
                         purpose="login")
    if not chk["ok"]:
        return jsonify(chk), 400
    user = users.get(request.form["email"])
    if not user or user["password"] != request.form["password"]:
        return jsonify(ok=False, reason="bad_credentials"), 401
    if not user["totp_secret_enc"]:
        return jsonify(ok=True, session=f"demo-{request.form['email']}")
    token = secrets.token_hex(8)
    pending[token] = request.form["email"]
    return jsonify(ok=True, stepUpRequired=True, pendingToken=token)


@app.post("/2fa/enroll")
def enroll():
    email = request.form["email"]
    if email not in users:
        return jsonify(ok=False, reason="no_user"), 404
    secret = generate_totp_secret()
    uri = build_otpauth_uri(secret, email, issuer="MaptchaDemo")
    qr = qrcode.make(uri)
    buf = io.BytesIO()
    qr.save(buf, format="PNG")
    import base64
    data_url = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    codes = generate_recovery_codes(8)
    pending[f"enroll:{email}"] = {"secret": secret, "codes": codes}
    return jsonify(ok=True, qrCodeDataUrl=data_url, secret=secret, recoveryCodes=codes)


@app.post("/2fa/confirm")
def confirm():
    email = request.form["email"]
    staged = pending.get(f"enroll:{email}")
    user = users.get(email)
    if not staged or not user:
        return jsonify(ok=False, reason="not_enrolling"), 400
    r = verify_totp(staged["secret"], request.form["code"])
    if not r["ok"]:
        return jsonify(r), 400
    user["totp_secret_enc"] = encrypt_totp_secret(staged["secret"], TOTP_KEY)
    user["totp_last_step"] = r["step"]
    user["recovery_hashes"] = [hash_recovery_code(c) for c in staged["codes"]]
    del pending[f"enroll:{email}"]
    return jsonify(ok=True)


@app.post("/2fa/verify")
def verify_2fa():
    email = pending.get(request.form.get("pendingToken", ""))
    user = users.get(email) if email else None
    if not user:
        return jsonify(ok=False, reason="no_pending_login"), 400
    secret = decrypt_totp_secret(user["totp_secret_enc"], TOTP_KEY)
    code = request.form["code"]
    r = verify_totp(secret, code, last_used_step=user["totp_last_step"])
    if not r["ok"]:
        idx = next((i for i, h in enumerate(user["recovery_hashes"]) if verify_recovery_code(code, [h])), -1)
        if idx == -1:
            return jsonify(r), 400
        del user["recovery_hashes"][idx]  # single-use
    else:
        user["totp_last_step"] = r["step"]
    del pending[request.form["pendingToken"]]
    return jsonify(ok=True, session=f"demo-{email}")


if __name__ == "__main__":
    app.run(port=3000)
