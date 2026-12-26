"""Minimal Flask example. Run: pip install flask && set MAPTCHA_SECRET=… && python examples/python-flask.py"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
from flask import Flask, jsonify, request
from maptcha import Maptcha, MemoryStore

captcha = Maptcha(store=MemoryStore(), pow_bits=12)
app = Flask(__name__)


@app.post("/api/maptcha/challenge")
def challenge():
    result = captcha.issue(ip=request.remote_addr, purpose="signup")
    return jsonify(result), (200 if result["ok"] else 429)


@app.post("/signup")
def signup():
    form = request.form
    if form.get("maptcha_website"):  # honeypot
        return jsonify(ok=False, reason="honeypot"), 400
    result = captcha.verify(
        form.get("maptcha_challenge_id"),
        form.get("maptcha_answer"),
        ip=request.remote_addr,
        pow_nonce=form.get("maptcha_pow_nonce"),
        purpose="signup",
    )
    if not result["ok"]:
        return jsonify(result), 400
    return jsonify(ok=True, email=form.get("email"))


if __name__ == "__main__":
    app.run(port=3000)
