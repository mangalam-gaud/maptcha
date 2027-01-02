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


CHALLENGE_TYPES = ["math", "sequence", "code", "word", "shapes", "slider", "oddone"]
DIFFICULTIES = ["low", "normal", "high"]


def _normalize(answer, ctype="math") -> str:
    raw = str(answer or "")
    if ctype == "slider":
        try:
            return str(min(100, max(0, int(raw.strip()))))
        except ValueError:
            return ""
    if ctype == "code":
        return "".join(raw.split()).upper()
    if ctype == "shapes":
        nums = sorted({int(p) for p in raw.split(",") if p.strip().lstrip("-").isdigit()})
        return ",".join(str(n) for n in nums)
    return "".join(raw.strip().lower().split()).replace(",", "")


# 5x7 bitmap font, unambiguous charset (no 0/O, 1/I) — mirrors src/font.js.
_FONT = {
    'A': '01110/10001/10001/11111/10001/10001/10001', 'B': '11110/10001/10001/11110/10001/10001/11110',
    'C': '01110/10001/10000/10000/10000/10001/01110', 'D': '11100/10010/10001/10001/10001/10010/11100',
    'E': '11111/10000/10000/11110/10000/10000/11111', 'F': '11111/10000/10000/11110/10000/10000/10000',
    'G': '01110/10001/10000/10111/10001/10001/01111', 'H': '10001/10001/11111/10001/10001/10001/10001',
    'J': '00111/00010/00010/00010/00010/10010/01100', 'K': '10001/10010/10100/11000/10100/10010/10001',
    'L': '10000/10000/10000/10000/10000/10000/11111', 'M': '10001/11011/10101/10101/10001/10001/10001',
    'N': '10001/11001/10101/10011/10001/10001/10001', 'P': '11110/10001/10001/11110/10000/10000/10000',
    'Q': '01110/10001/10001/10001/10101/10010/01101', 'R': '11110/10001/10001/11110/10100/10010/10001',
    'S': '01111/10000/10000/01110/00001/00001/11110', 'T': '11111/00100/00100/00100/00100/00100/00100',
    'U': '10001/10001/10001/10001/10001/10001/01110', 'V': '10001/10001/10001/10001/10001/01010/00100',
    'W': '10001/10001/10001/10101/10101/10101/01010', 'X': '10001/01010/00100/00100/00100/01010/10001',
    'Y': '10001/10001/01010/00100/00100/00100/00100', 'Z': '11111/00001/00010/00100/01000/10000/11111',
    '2': '01110/10001/00001/00010/00100/01000/11111', '3': '11111/00010/00100/00010/00001/10001/01110',
    '4': '00010/00110/01010/10010/11111/00010/00010', '5': '11111/10000/11110/00001/00001/10001/01110',
    '6': '00110/01000/10000/11110/10001/10001/01110', '7': '11111/00001/00010/00100/01000/01000/01000',
    '8': '01110/10001/10001/01110/10001/10001/01110', '9': '01110/10001/10001/01111/00001/00001/01110',
}
CODE_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_COLORS = ['#1f2937', '#7f1d1d', '#14532d', '#1e3a8a', '#713f12']


def render_code_svg(code, rng, noise="normal"):
    _noise = {"low": (3, 25, 1, 5), "normal": (5, 40, 2, 8), "high": (9, 90, 4, 12)}[noise]
    n_lines, n_dots, n_fg, rot_max = _noise
    scale, gap, pad = 6, 10, 16
    cell_w, cell_h = 5 * scale, 7 * scale
    width = pad * 2 + len(code) * cell_w + (len(code) - 1) * gap
    height = pad * 2 + cell_h
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
           f'viewBox="0 0 {width} {height}" role="img" aria-label="Security code image">',
           f'<rect width="{width}" height="{height}" fill="#f1f5f9"/>']
    for _ in range(n_lines):
        out.append(f'<line x1="0" y1="{rng.randint(0, height)}" x2="{width}" y2="{rng.randint(0, height)}" stroke="#94a3b8" stroke-width="1.5" opacity="0.7"/>')
    for i, ch in enumerate(code):
        x0 = pad + i * (cell_w + gap)
        y0 = pad + rng.randint(-4, 4)
        rot = rng.randint(-rot_max, rot_max)
        gs = rng.choice([5, 6, 6, 6])
        out.append(f'<g transform="rotate({rot} {x0 + cell_w // 2} {y0 + cell_h // 2})" fill="{rng.choice(_COLORS)}">')
        for y, row in enumerate(_FONT[ch].split('/')):
            for x, bit in enumerate(row):
                if bit == '1':
                    out.append(f'<rect x="{x0 + x * gs}" y="{y0 + y * gs}" width="{gs - 1}" height="{gs - 1}"/>')
        out.append('</g>')
    for _ in range(n_dots):
        out.append(f'<circle cx="{rng.randint(0, width)}" cy="{rng.randint(0, height)}" r="1.5" fill="#64748b" opacity="0.6"/>')
    for _ in range(n_fg):
        out.append(f'<line x1="0" y1="{rng.randint(0, height)}" x2="{width}" y2="{rng.randint(0, height)}" stroke="#475569" stroke-width="1.2" opacity="0.5"/>')
    return "".join(out) + '</svg>'


def _mac(secret: str, challenge_id: str, normalized: str) -> str:
    return hmac.new(secret.encode(), f"{challenge_id}:{normalized}".encode(), hashlib.sha256).hexdigest()


def _slider_macs(secret: str, challenge_id: str, target: int, difficulty: str):
    tol = 2 if difficulty == "high" else 8 if difficulty == "low" else 4
    return [_mac(secret, challenge_id, f"slider:{p}")
            for p in range(max(0, target - tol), min(100, target + tol) + 1)]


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
        else:
            # Partial final byte: remaining < 8, so this byte decides it.
            return (byte >> (8 - remaining)) == 0
    return remaining <= 0


def _gen_math(rng, difficulty="normal"):
    lo, hi = (12, 99) if difficulty == "high" else (2, 19) if difficulty == "low" else (3, 49)
    kind = rng.randint(0, 3)
    if kind == 0:
        a, b = rng.randint(lo, hi), rng.randint(lo, hi)
        return {"prompt": f"{a} + {b} = ?", "answer": str(a + b)}
    if kind == 1:
        a = rng.randint(20, 999 if difficulty == "high" else 99); b = rng.randint(2, a - 1)
        return {"prompt": f"{a} \u2212 {b} = ?", "answer": str(a - b)}
    if kind == 2:
        a, b = rng.randint(3, 99 if difficulty == "high" else 15), rng.randint(3, 19 if difficulty == "high" else 12)
        return {"prompt": f"{a} \u00d7 {b} = ?", "answer": str(a * b)}
    b, ans = rng.randint(3, 19 if difficulty == "high" else 12), rng.randint(3, 49 if difficulty == "high" else 15)
    return {"prompt": f"{b * ans} \u00f7 {b} = ?", "answer": str(ans)}


def _gen_sequence(rng, difficulty="normal"):
    roll = rng.random()
    if difficulty == "high" and roll < 0.4:
        a, b, c = rng.randint(1, 3), rng.randint(1, 9), rng.randint(1, 9)
        f = lambda n: a * n * n + b * n + c
        seq = [f(i) for i in range(4)]
        return {"prompt": f"{', '.join(map(str, seq))}, ?", "answer": str(f(4))}
    if roll < 0.65:
        start, step = rng.randint(1, 20), rng.randint(2, 19 if difficulty == "high" else 9)
        seq = [start + i * step for i in range(4)]
        return {"prompt": f"{', '.join(map(str, seq))}, ?", "answer": str(start + 4 * step)}
    start, factor = rng.randint(1, 5), rng.choice([2, 3])
    seq = [start * factor ** i for i in range(4)]
    return {"prompt": f"{', '.join(map(str, seq))}, ?", "answer": str(start * factor ** 4)}


def _gen_code(rng, difficulty="normal"):
    length = 6 if difficulty == "high" else 4 if difficulty == "low" else 5
    code = "".join(rng.choice(CODE_CHARSET) for _ in range(length))
    return {"prompt": "Type the characters shown in the image", "answer": code,
            "svg": render_code_svg(code, rng, noise=difficulty)}


WORD_SETS = [
    {"clue": "A fruit often said to keep the doctor away", "answer": "APPLE", "options": ["APPLE", "BANANA", "ORANGE", "GRAPE", "PEACH", "PLUM"]},
    {"clue": "The planet closest to the Sun", "answer": "MERCURY", "options": ["MERCURY", "VENUS", "MARS", "JUPITER", "SATURN", "NEPTUNE"]},
    {"clue": "A vehicle with two wheels and pedals", "answer": "BICYCLE", "options": ["BICYCLE", "TRICYCLE", "MOTORBIKE", "SCOOTER", "TRACTOR", "TRAIN"]},
    {"clue": "The chemical symbol for gold", "answer": "AU", "options": ["AU", "AG", "FE", "CU", "ZN", "PB"]},
    {"clue": "A large flightless bird that swims", "answer": "PENGUIN", "options": ["PENGUIN", "OSTRICH", "EAGLE", "SEAGULL", "OWL", "DUCK"]},
    {"clue": "The currency of Japan", "answer": "YEN", "options": ["YEN", "WON", "YUAN", "RUPEE", "FRANC", "PESO"]},
    {"clue": "A shape with three sides", "answer": "TRIANGLE", "options": ["TRIANGLE", "SQUARE", "PENTAGON", "HEXAGON", "OVAL", "CIRCLE"]},
    {"clue": "Water in its solid form", "answer": "ICE", "options": ["ICE", "STEAM", "SNOW", "HAIL", "FROST", "MIST"]},
    {"clue": "The largest planet in the Solar System", "answer": "JUPITER", "options": ["JUPITER", "SATURN", "NEPTUNE", "URANUS", "EARTH", "MARS"]},
    {"clue": "The gas humans need to breathe", "answer": "OXYGEN", "options": ["OXYGEN", "HYDROGEN", "CARBON", "HELIUM", "NITROGEN", "ARGON"]},
    {"clue": "A musical instrument with black and white keys", "answer": "PIANO", "options": ["PIANO", "GUITAR", "VIOLIN", "FLUTE", "DRUM", "CELLO"]},
    {"clue": "The organ that pumps blood through the body", "answer": "HEART", "options": ["HEART", "LIVER", "LUNG", "KIDNEY", "BRAIN", "SPLEEN"]},
    {"clue": "A unit for measuring time, shorter than a minute", "answer": "SECOND", "options": ["SECOND", "MINUTE", "HOUR", "WEEK", "MONTH", "YEAR"]},
    {"clue": "The metal in electrical wires, symbol Cu", "answer": "COPPER", "options": ["COPPER", "IRON", "STEEL", "ALUMINIUM", "SILVER", "TIN"]},
    {"clue": "A baby frog", "answer": "TADPOLE", "options": ["TADPOLE", "LARVA", "PUPA", "CUB", "CALF", "CHICK"]},
    {"clue": "Frozen water falling as flakes", "answer": "SNOW", "options": ["SNOW", "RAIN", "HAIL", "SLEET", "DEW", "FOG"]},
]


def _gen_word(rng, difficulty="normal"):
    s = rng.choice(WORD_SETS)
    opts = list(s["options"]); rng.shuffle(opts)
    return {"prompt": s["clue"], "answer": s["answer"], "options": opts}


SHAPES = ["circle", "square", "triangle", "star", "heart", "diamond"]
_SHAPE_COLORS = ['#b91c1c', '#1d4ed8', '#15803d', '#b45309', '#6d28d9', '#0f766e']
_PATHS = {
    "circle": '<circle cx="32" cy="32" r="22"/>',
    "square": '<rect x="12" y="12" width="40" height="40" rx="4"/>',
    "triangle": '<path d="M32 8 L58 54 L6 54 Z"/>',
    "star": '<path d="M32 6 L39 24 L58 24 L42 36 L48 55 L32 43 L16 55 L22 36 L6 24 L25 24 Z"/>',
    "heart": '<path d="M32 54 C10 36 6 22 16 13 C24 6 32 12 32 20 C32 12 40 6 48 13 C58 22 54 36 32 54 Z"/>',
    "diamond": '<path d="M32 6 L56 32 L32 58 L8 32 Z"/>',
}


def shape_svg(name, color, rng=None, plain=False):
    if plain:
        bodies = {
            "circle": '<ellipse cx="32" cy="32" rx="22" ry="22"/>',
            "square": '<rect x="12" y="12" width="40" height="40" rx="4"/>',
            "triangle": '<polygon points="32,8 58,54 6,54"/>',
            "diamond": '<polygon points="32,6 56,32 32,58 8,32"/>',
            "star": '<polygon points="32,8 39,25 57,25 43,36 48,54 32,43 16,54 21,36 7,25 25,25"/>',
            "heart": _PATHS["heart"],
        }
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="56" height="56" '
                f'fill="{color}" aria-hidden="true">{bodies[name]}</svg>')
    # Per-tile jitter mirrors src/challenges.js (rotation/scale/vertex noise).
    import math as _math
    rng = rng or random.SystemRandom()

    def j(v):
        return round(v + (rng.random() - 0.5) * 5, 1)

    if name == "circle":
        body = f'<ellipse cx="32" cy="32" rx="{j(22)}" ry="{j(22)}"/>'
    elif name == "square":
        body = f'<polygon points="{j(12)},{j(12)} {j(52)},{j(12)} {j(52)},{j(52)} {j(12)},{j(52)}"/>'
    elif name == "triangle":
        body = f'<polygon points="{j(32)},{j(8)} {j(58)},{j(54)} {j(6)},{j(54)}"/>'
    elif name == "diamond":
        body = f'<polygon points="{j(32)},{j(6)} {j(56)},{j(32)} {j(32)},{j(58)} {j(8)},{j(32)}"/>'
    elif name == "star":
        pts = []
        for i in range(10):
            r = 24 if i % 2 == 0 else 10
            a = (_math.pi / 5) * i - _math.pi / 2
            pts.append(f"{j(32 + r * _math.cos(a))},{j(32 + r * _math.sin(a))}")
        body = f'<polygon points="{" ".join(pts)}"/>'
    else:
        body = _PATHS[name]
    rot = round((rng.random() - 0.5) * 40, 1)
    scale = round(0.85 + rng.random() * 0.3, 2)
    off = round((1 - scale) * 32 / scale, 1)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="56" height="56" fill="{color}" aria-hidden="true">'
            f'<g transform="rotate({rot} 32 32) scale({scale}) translate({off} {off})">{body}</g></svg>')


def _gen_shapes(rng, difficulty="normal"):
    grid = 4 if difficulty == "high" else 3
    total = grid * grid
    target = rng.choice(SHAPES)
    others = [s for s in SHAPES if s != target]
    tiles = [{"shape": rng.choice(others), "target": False} for _ in range(total)]
    lo, hi = (4, 6) if difficulty == "high" else (2, 3) if difficulty == "low" else (2, 4)
    spots = rng.sample(range(total), rng.randint(lo, hi))
    for i in spots:
        tiles[i] = {"shape": target, "target": True}
    answer = ",".join(str(i) for i, t in enumerate(tiles) if t["target"])
    return {"prompt": f"Select all {target}s", "answer": answer, "grid": grid,
            "tiles": [{"svg": shape_svg(t["shape"], rng.choice(_SHAPE_COLORS), rng)} for t in tiles]}


def _gen_slider(rng, difficulty="normal"):
    target = rng.randint(35, 80)
    tolerance = 2 if difficulty == "high" else 8 if difficulty == "low" else 4
    piece = rng.choice(SHAPES)
    color = rng.choice(_SHAPE_COLORS)
    x = round((target / 100) * 356)
    bg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 180" width="400" height="180" aria-hidden="true">'
          '<rect width="400" height="180" fill="#e0f2fe"/>'
          '<circle cx="330" cy="38" r="22" fill="#facc15"/>'
          '<path d="M0 180 L0 120 Q100 70 200 115 T400 105 L400 180 Z" fill="#86efac"/>'
          f'<rect x="{x}" y="52" width="44" height="76" rx="8" fill="none" stroke="#0f172a" stroke-width="3" stroke-dasharray="7 6"/></svg>')
    return {"prompt": "Drag the piece into the dashed frame", "answer": str(target),
            # tolerance deliberately omitted from the public payload; the
            # server record derives it from difficulty (see Maptcha.issue).
            "slider": {"startPct": 0, "bgSvg": bg,
                       "pieceSvg": shape_svg(piece, color, rng, plain=True)}}


def _gen_oddone(rng, difficulty="normal"):
    grid = 4 if difficulty == "high" else 3
    total = grid * grid
    shape = rng.choice(SHAPES)
    base = rng.choice(_SHAPE_COLORS)
    odd_color = rng.choice([c for c in _SHAPE_COLORS if c != base])
    odd = rng.randint(0, total - 1)
    tiles = [{"svg": shape_svg(shape, odd_color if i == odd else base, rng, plain=True)} for i in range(total)]
    return {"prompt": "Select the tile that is different", "answer": str(odd), "grid": grid, "tiles": tiles}


_GENERATORS = {"math": _gen_math, "sequence": _gen_sequence, "code": _gen_code, "word": _gen_word,
               "shapes": _gen_shapes, "slider": _gen_slider, "oddone": _gen_oddone}


def generate_challenge(ctype="math", rng=None, difficulty="normal"):
    rng = rng or random.SystemRandom()
    gen = _GENERATORS.get(ctype, _gen_math)
    return {"type": ctype if ctype in _GENERATORS else "math", "difficulty": difficulty, **gen(rng, difficulty)}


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


class RedisStore:
    """Multi-instance store over a redis-py client (your dependency).
    Mirrors src/store-redis.js: SET with PX expiry, GETDEL when available."""

    def __init__(self, client, key_prefix="maptcha:", clock=time.time):
        self.client, self.key_prefix, self._clock = client, key_prefix, clock

    def _key(self, cid):
        return f"{self.key_prefix}{cid}"

    def set(self, cid, record):
        import json as _json
        ttl_ms = max(1, int((record["expires_at"] - self._clock()) * 1000))
        self.client.set(self._key(cid), _json.dumps(record), px=ttl_ms)

    def consume(self, cid):
        import json as _json
        getdel = getattr(self.client, "getdel", None)
        if getdel is None:
            raise RuntimeError("redis client needs getdel (Redis ≥6.2) for atomic consume")
        raw = getdel(self._key(cid))
        return _json.loads(raw) if raw else None


class RedisRateLimiter:
    """Shared rate limiter over Redis (atomic INCR+PEXPIRE via Lua).
    check(key) -> bool. Pass as issue_limiter=/verify_limiter= to Maptcha."""

    def __init__(self, client, limit, window_s, key_prefix="maptcha:rl:"):
        self.client, self.limit, self.window_s = client, limit, window_s
        self.key_prefix = key_prefix

    def check(self, key) -> bool:
        script = "local c=redis.call('INCR',KEYS[1]); if c==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return c"
        count = int(self.client.eval(script, 1, f"{self.key_prefix}{key}", int(self.window_s * 1000)))
        return count <= self.limit


class RedisFailureTracker:
    """Shared adaptive-escalation tracker over Redis (atomic INCR+PEXPIRE).
    Pass as failure_tracker= to Maptcha for multi-instance escalation."""

    def __init__(self, client, window_s=600, key_prefix="maptcha:fail:"):
        self.client, self.window_s, self.key_prefix = client, window_s, key_prefix

    def count(self, ip):
        if not ip:
            return 0
        v = self.client.get(f"{self.key_prefix}{ip}")
        return int(v) if v else 0

    def record(self, ip):
        if not ip:
            return
        script = "local c=redis.call('INCR',KEYS[1]); if c==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return c"
        self.client.eval(script, 1, f"{self.key_prefix}{ip}", int(self.window_s * 1000))

    def reset(self, ip):
        if ip:
            self.client.delete(f"{self.key_prefix}{ip}")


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
                 window_s=60, rng=None, clock=time.time, allowed_types=None,
                 issue_limiter=None, verify_limiter=None, failure_tracker=None):
        self.secret = secret if secret is not None else os.environ.get("MAPTCHA_SECRET", "")
        if len(self.secret) < 32:
            raise ValueError("MAPTCHA_SECRET must be set and at least 32 characters")
        if len(set(self.secret)) < 12:
            raise ValueError("MAPTCHA_SECRET looks low-entropy (fewer than 12 distinct characters); generate 32 random bytes instead")
        for p in range(1, 17):
            pat = self.secret[:p]
            if (pat * (len(self.secret) // p + 1))[:len(self.secret)] == self.secret:
                raise ValueError("MAPTCHA_SECRET is a repeating pattern; generate 32 random bytes instead")
        if store is None:
            raise ValueError("a store is required (see MemoryStore in this module)")
        self.store, self.ttl_s, self.min_fill_s = store, ttl_s, min_fill_s
        self.pow_bits, self.bind_ip = pow_bits, bind_ip
        self.allowed_types = allowed_types or CHALLENGE_TYPES
        self._clock = clock
        self._rng = rng or random.SystemRandom()
        self._issue_lim = issue_limiter or _RateLimiter(issue_limit, window_s)
        self._verify_lim = verify_limiter or _RateLimiter(verify_limit, window_s)
        self._failures = {}
        self._failure_tracker = failure_tracker

    def _ip_mac(self, ip) -> str:
        return hmac.new(self.secret.encode(), f"ip:{ip or ''}".encode(), hashlib.sha256).hexdigest()

    def _fail_count(self, ip):
        if self._failure_tracker is not None:
            return self._failure_tracker.count(ip)
        entry = self._failures.get(ip) if ip else None
        if entry is None or entry[1] <= self._clock():
            self._failures.pop(ip, None)
            return 0
        return entry[0]

    def _record_failure(self, ip):
        if not ip:
            return
        if self._failure_tracker is not None:
            self._failure_tracker.record(ip)
            return
        now = self._clock()
        entry = self._failures.get(ip)
        if entry is None or entry[1] <= now:
            self._failures[ip] = [1, now + 600]
        else:
            entry[0] += 1

    def _reset_failure(self, ip):
        if not ip:
            return
        if self._failure_tracker is not None:
            self._failure_tracker.reset(ip)
            return
        self._failures.pop(ip, None)

    def issue(self, ip=None, ctype="math", purpose=None, difficulty="normal"):
        if ctype not in self.allowed_types:
            return {"ok": False, "reason": "type_not_allowed"}
        if difficulty not in DIFFICULTIES:
            return {"ok": False, "reason": "invalid_difficulty"}
        if ip and not self._issue_lim.check(f"issue:{ip}"):
            return {"ok": False, "reason": "rate_limited"}
        cid = secrets.token_hex(16)
        now = self._clock()
        generated = generate_challenge(ctype, self._rng, difficulty)
        answer = generated.pop("answer")  # never leaves the server
        eff_pow = min(self.pow_bits + self._fail_count(ip), self.pow_bits + 8) if self.pow_bits > 0 else 0
        pow_salt = secrets.token_hex(8) if eff_pow > 0 else None
        record = {
            "type": generated["type"],
            "difficulty": difficulty,
            "purpose": purpose or None,
            "answer_mac": _mac(self.secret, cid, _normalize(answer, generated["type"])),
            "issued_at": now,
            "expires_at": now + self.ttl_s,
            "ip_mac": self._ip_mac(ip) if self.bind_ip else None,
            "pow_salt": pow_salt,
            "pow_bits": eff_pow,
            "slider_macs": _slider_macs(self.secret, cid, int(answer), difficulty) if generated["type"] == "slider" else None,
        }
        self.store.set(cid, record)
        return {
            "ok": True, "challenge_id": cid, **generated,
            "question": generated["prompt"],
            "issued_at": now, "expires_at": record["expires_at"],
            "pow": {"salt": pow_salt, "bits": eff_pow} if pow_salt else None,
        }

    def verify(self, challenge_id, answer, ip=None, pow_nonce=None, purpose=None):
        if not challenge_id or not isinstance(challenge_id, str):
            return {"ok": False, "reason": "invalid"}
        if ip and not self._verify_lim.check(f"verify:{ip}"):
            return {"ok": False, "reason": "rate_limited"}
        record = self.store.consume(challenge_id)  # consume first: single-use
        if record is None:
            return {"ok": False, "reason": "not_found"}
        def fail(reason):
            self._record_failure(ip)
            return {"ok": False, "reason": reason}

        now = self._clock()
        if now > record["expires_at"]:
            return fail("expired")
        if record.get("purpose") and record["purpose"] != purpose:
            return fail("purpose_mismatch")
        if record["ip_mac"] and not hmac.compare_digest(self._ip_mac(ip), record["ip_mac"]):
            return fail("ip_mismatch")
        if now - record["issued_at"] < self.min_fill_s:
            return fail("too_fast")
        if record["pow_salt"] and not pow_matches(
            challenge_id, record["pow_salt"], str(pow_nonce), record["pow_bits"]
        ):
            return fail("pow_failed")
        if record.get("type", "math") == "slider":
            try:
                given_pos = int(_normalize(answer, "slider"))
            except (TypeError, ValueError):
                return fail("wrong_answer")
            # Constant-work membership check over the stored HMAC set:
            # the target/tolerance are never persisted in plaintext.
            given_mac = _mac(self.secret, challenge_id, f"slider:{given_pos}")
            accepted = False
            for stored in record.get("slider_macs") or []:
                accepted = hmac.compare_digest(given_mac, stored) or accepted
            if not accepted:
                return fail("wrong_answer")
            self._reset_failure(ip)
            return {"ok": True}
        given = _mac(self.secret, challenge_id, _normalize(answer, record.get("type", "math")))
        if not hmac.compare_digest(given, record["answer_mac"]):
            return fail("wrong_answer")
        self._reset_failure(ip)
        return {"ok": True}
