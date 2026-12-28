"""Minimal FastAPI example. Run: pip install fastapi uvicorn python-multipart && \
set MAPTCHA_SECRET=… && uvicorn python_fastapi:app --app-dir examples --port 3000
(Windows PowerShell: $env:MAPTCHA_SECRET='…' instead of set.)"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
from fastapi import FastAPI, Form, Request
from fastapi.responses import JSONResponse
from maptcha import Maptcha, MemoryStore

captcha = Maptcha(store=MemoryStore(), pow_bits=12)
app = FastAPI()


@app.post("/api/maptcha/challenge")
async def challenge(request: Request):
    try:
        body = await request.json()
    except Exception:
        body = {}
    result = captcha.issue(ip=request.client.host if request.client else None,
                           ctype=body.get("type", "math"), purpose="signup")
    return JSONResponse(result, status_code=200 if result["ok"] else 429)


@app.post("/signup")
async def signup(request: Request,
                 email: str = Form(...),
                 maptcha_challenge_id: str = Form(...),
                 maptcha_answer: str = Form(...),
                 maptcha_pow_nonce: str = Form(""),
                 maptcha_website: str = Form("")):
    if maptcha_website:  # honeypot
        return JSONResponse({"ok": False, "reason": "honeypot"}, status_code=400)
    result = captcha.verify(
        maptcha_challenge_id, maptcha_answer,
        ip=request.client.host if request.client else None,
        pow_nonce=maptcha_pow_nonce, purpose="signup",
    )
    if not result["ok"]:
        return JSONResponse(result, status_code=400)
    return {"ok": True, "email": email}
