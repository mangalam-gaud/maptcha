"""Maptcha core for Python (stdlib only). Mirrors src/core.js.

Usage:
    import os
    from maptcha import Maptcha, MemoryStore
    captcha = Maptcha(secret=os.environ["MAPTCHA_SECRET"], store=MemoryStore())
    ch = captcha.issue(ip=request.remote_addr)          # dict or {"ok": False, ...}
    result = captcha.verify(challenge_id, answer, ip)  # {"ok": True} / {"ok": False, "reason": ...}
"""
import hashlib
import hmac
import os
import random
import secrets
import threading
import time


def _normalize(answer) -> str:
    return "".join(str(answer or "").strip().lower().split()).replace(",", "")


def _mac(secret: str, challenge_id: str, normalized: str) -> str:
    return hmac.new(secret.encode(), f"{challenge_id}:{normalized}".encode(), hashlib.sha256).hexdigest()


def pow_matches(challenge_id: str, salt: str, nonce, bits: int) -> bool:
    digest = hmac.new(challenge_id.encode(), f"{salt}:{nonce}".encode(), hashlib.sha256).digest()
    remaining = bits
    for byte in digest:
        if remaining <= 0:
            return True
        if remaining >= 8:
            if byte != 0:
                return False
            remaining -= 8
        elif byte >> (8 - remaining) != 0:
            return False
    return remaining <= 0


def _make_question(rng: random.Random):
    kind = rng.randint(0, 3)
    if kind == 0:
        a, b = rng.randint(3, 49), rng.randint(3, 49)
        return f"{a} + {b} = ?", str(a + b)
    if kind == 1:
        a, b = rng.randint(10, 99), 0
        b = rng.randint(2, a - 1)
        return f"{a} \u2212 {b} = ?", str(a - b)
    if kind == 2:
        a, b = rng.randint(3, 15), rng.randint(3, 12)
        return f"{a} \u00d7 {b} = ?", str(a * b)
    b, ans = rng.randint(3, 12), rng.randint(3, 15)
    return f"{b * ans} \u00f7 {b} = ?", str(ans)


class MemoryStore:
    """Single-process store. For multi-instance production, back set/consume
    with Redis (SET PX expiry; consume = atomic DEL)."""

    def __init__(self):
        self._records = {}
        self._lock = threading.Lock()

    def set(self, cid, record):
        with self._lock:
            now = time.time()
            for key in [k for k, v in self._records.items() if v["expires_at"] < now]:
                del self._records[key]
            self._records[cid] = record

    def consume(self, cid):
        with self._lock:  # atomic pop = single-use
            return self._records.pop(cid, None)


class _RateLimiter:
    def __init__(self, limit, window_s):
        self.limit, self.window_s = limit, window_s
        self._hits, self._lock = {}, threading.Lock()

    def check(self, key) -> bool:
        with self._lock:
            now = time.time()
            entry = self._hits.get(key)
            if entry is None or entry[1] <= now:
                self._hits[key] = [1, now + self.window_s]
                return True
            entry[0] += 1
            return entry[0] <= self.limit


class Maptcha:
    def __init__(self, secret=None, store=None, ttl_s=300, min_fill_s=2.0,
                 pow_bits=0, bind_ip=False, issue_limit=20, verify_limit=30,
                 window_s=60, rng=None, clock=time.time):
        self.secret = secret if secret is not None else os.environ.get("MAPTCHA_SECRET", "")
        if len(self.secret) < 32:
            raise ValueError("MAPTCHA_SECRET must be set and at least 32 characters")
        if store is None:
            raise ValueError("a store is required (see MemoryStore in this module)")
        self.store, self.ttl_s, self.min_fill_s = store, ttl_s, min_fill_s
        self.pow_bits, self.bind_ip = pow_bits, bind_ip
        self._clock = clock
        self._rng = rng or random.SystemRandom()
        self._issue_lim = _RateLimiter(issue_limit, window_s)
        self._verify_lim = _RateLimiter(verify_limit, window_s)

    def _ip_mac(self, ip) -> str:
        return hmac.new(self.secret.encode(), f"ip:{ip or ''}".encode(), hashlib.sha256).hexdigest()

    def issue(self, ip=None):
        if ip and not self._issue_lim.check(f"issue:{ip}"):
            return {"ok": False, "reason": "rate_limited"}
        cid = secrets.token_hex(16)
        now = self._clock()
        question, answer = _make_question(self._rng)
        pow_salt = secrets.token_hex(8) if self.pow_bits > 0 else None
        record = {
            "answer_mac": _mac(self.secret, cid, _normalize(answer)),
            "issued_at": now,
            "expires_at": now + self.ttl_s,
            "ip_mac": self._ip_mac(ip) if self.bind_ip else None,
            "pow_salt": pow_salt,
            "pow_bits": self.pow_bits,
        }
        self.store.set(cid, record)
        return {
            "ok": True, "challenge_id": cid, "question": question,
            "issued_at": now, "expires_at": record["expires_at"],
            "pow": {"salt": pow_salt, "bits": self.pow_bits} if pow_salt else None,
        }

    def verify(self, challenge_id, answer, ip=None, pow_nonce=None):
        if not challenge_id or not isinstance(challenge_id, str):
            return {"ok": False, "reason": "invalid"}
        if ip and not self._verify_lim.check(f"verify:{ip}"):
            return {"ok": False, "reason": "rate_limited"}
        record = self.store.consume(challenge_id)  # consume first: single-use
        if record is None:
            return {"ok": False, "reason": "not_found"}
        now = self._clock()
        if now > record["expires_at"]:
            return {"ok": False, "reason": "expired"}
        if record["ip_mac"] and not hmac.compare_digest(self._ip_mac(ip), record["ip_mac"]):
            return {"ok": False, "reason": "ip_mismatch"}
        if now - record["issued_at"] < self.min_fill_s:
            return {"ok": False, "reason": "too_fast"}
        if record["pow_salt"] and not pow_matches(
            challenge_id, record["pow_salt"], str(pow_nonce), record["pow_bits"]
        ):
            return {"ok": False, "reason": "pow_failed"}
        given = _mac(self.secret, challenge_id, _normalize(answer))
        if not hmac.compare_digest(given, record["answer_mac"]):
            return {"ok": False, "reason": "wrong_answer"}
        return {"ok": True}
