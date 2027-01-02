import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
from maptcha import Maptcha, MemoryStore

SECRET = "test-secret-at-least-32-characters-long!!"


class FixedRng:
    def randint(self, a, b):
        return a


def make(**kw):
    t = [1000.0]
    kw.setdefault("rng", FixedRng())
    captcha = Maptcha(secret=SECRET, store=MemoryStore(), min_fill_s=0,
                      clock=lambda: t[0], **kw)
    return captcha, t


def test_short_secret_rejected():
    try:
        Maptcha(secret="short", store=MemoryStore())
        raise AssertionError("should have raised")
    except ValueError:
        pass


def test_issue_verify_and_replay():
    captcha, _ = make()
    ch = captcha.issue(ip="1.2.3.4")
    assert ch["ok"] and ch["question"] == "3 + 3 = ?", ch
    assert "answer" not in ch
    assert captcha.verify(ch["challenge_id"], "6", ip="1.2.3.4") == {"ok": True}
    assert captcha.verify(ch["challenge_id"], "6", ip="1.2.3.4")["ok"] is False  # replay


def test_wrong_answer_and_expiry():
    captcha, t = make(ttl_s=10)
    ch = captcha.issue(ip="1.2.3.4")
    assert captcha.verify(ch["challenge_id"], "7", ip="1.2.3.4")["reason"] == "wrong_answer"
    ch2 = captcha.issue(ip="1.2.3.4")
    t[0] += 11
    assert captcha.verify(ch2["challenge_id"], "6", ip="1.2.3.4")["reason"] == "expired"


class SeededRng:
    """random.Random wrapper with randint/choice/sample/shuffle/random API."""
    def __init__(self, seed):
        import random as _r
        self._r = _r.Random(seed)

    def randint(self, a, b):
        return self._r.randint(a, b)

    def choice(self, seq):
        return self._r.choice(seq)

    def sample(self, seq, k):
        return self._r.sample(seq, k)

    def shuffle(self, seq):
        self._r.shuffle(seq)

    def random(self):
        return self._r.random()


def test_all_types_generate_and_roundtrip():
    from maptcha import generate_challenge, CHALLENGE_TYPES
    assert CHALLENGE_TYPES == ["math", "sequence", "code", "word", "shapes", "slider", "oddone"]
    for ctype in CHALLENGE_TYPES:
        g = generate_challenge(ctype, SeededRng(99))
        assert g["answer"], ctype
        if ctype == "code":
            assert "<svg" in g["svg"] and f">{g['answer']}<" not in g["svg"]
        if ctype == "word":
            assert g["answer"] in g["options"]
        if ctype == "shapes":
            assert len(g["tiles"]) == 9
        if ctype == "slider":
            assert "target" not in g["slider"] and "<svg" in g["slider"]["bgSvg"]
        if ctype == "oddone":
            assert len(g["tiles"]) == 9
            svgs = [t["svg"] for t in g["tiles"]]
            assert len(set(svgs)) == 2  # eight identical + one different
        # round-trip through a fresh instance seeded identically
        captcha, _ = make(rng=SeededRng(99))
        issued = captcha.issue(ip="2.2.2.2", ctype=ctype)
        assert issued["ok"] and issued["type"] == ctype and "answer" not in issued, (ctype, issued)
        assert captcha.verify(issued["challenge_id"], g["answer"], ip="2.2.2.2") == {"ok": True}, ctype


def test_allowed_types():
    captcha, _ = make(allowed_types=["math"])
    assert captcha.issue(ip="1.1.1.1", ctype="code") == {"ok": False, "reason": "type_not_allowed"}


def test_purpose_and_entropy():
    captcha, _ = make()
    ch = captcha.issue(ip="1.1.1.1", ctype="math", purpose="signup")
    assert captcha.verify(ch["challenge_id"], "6", ip="1.1.1.1", purpose="login")["reason"] == "purpose_mismatch"
    try:
        Maptcha(secret="a" * 40, store=MemoryStore())
        raise AssertionError("should have raised")
    except ValueError:
        pass
    try:
        Maptcha(secret="abcd1234wxyz" * 3, store=MemoryStore())
        raise AssertionError("should have raised")
    except ValueError:
        pass


def test_redis_store():
    from maptcha import RedisStore

    class Fake:
        def __init__(self):
            self.data = {}

        def set(self, k, v, px=None):
            self.data[k] = (v, px)

        def getdel(self, k):
            v, _ = self.data.pop(k, (None, None))
            return v

        def get(self, k):
            entry = self.data.get(k)
            return entry[0] if entry else None

        def delete(self, k):
            self.data.pop(k, None)

    import time as _t
    client = Fake()
    store = RedisStore(client)
    rec = {"answer_mac": "x", "expires_at": _t.time() + 60}
    store.set("cid1", rec)
    assert client.data["maptcha:cid1"][1] > 0  # PX set
    assert store.consume("cid1")["answer_mac"] == "x"
    assert store.consume("cid1") is None


def test_pow_non_byte_multiple_bits():
    # Regression: bits=12 must be satisfiable (partial-byte branch).
    from maptcha import pow_matches
    cid, salt = "ab" * 16, "cd" * 8
    nonce = next(n for n in range(100000) if pow_matches(cid, salt, str(n), 12))
    assert pow_matches(cid, salt, str(nonce), 12)
    assert not pow_matches(cid, salt, str(nonce), 256)


def test_difficulty_and_adaptive_pow():
    captcha, _ = make(rng=SeededRng(99), pow_bits=4)
    assert captcha.issue(ip="9.9.9.9", ctype="math", difficulty="extreme") == {"ok": False, "reason": "invalid_difficulty"}
    first = captcha.issue(ip="9.9.9.9", ctype="math")
    assert first["pow"]["bits"] == 4
    captcha.verify(first["challenge_id"], "wrong", ip="9.9.9.9")
    second = captcha.issue(ip="9.9.9.9", ctype="math")
    assert second["pow"]["bits"] == 5  # one failure escalates +1 bit for this IP
    # slider tolerance via round-trip with off-by-3 answer
    from maptcha import generate_challenge as gc
    expected = gc("slider", SeededRng(99))
    c2, _ = make(rng=SeededRng(99))
    issued = c2.issue(ip="7.7.7.7", ctype="slider")
    assert c2.verify(issued["challenge_id"], str(int(expected["answer"]) + 3), ip="7.7.7.7") == {"ok": True}


if __name__ == "__main__":
    test_short_secret_rejected()
    test_issue_verify_and_replay()
    test_wrong_answer_and_expiry()
    test_all_types_generate_and_roundtrip()
    test_allowed_types()
    test_purpose_and_entropy()
    test_redis_store()
    test_difficulty_and_adaptive_pow()
    test_pow_non_byte_multiple_bits()
    print("python maptcha tests passed")
