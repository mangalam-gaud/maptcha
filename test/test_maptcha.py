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
    captcha = Maptcha(secret=SECRET, store=MemoryStore(), min_fill_s=0,
                      rng=FixedRng(), clock=lambda: t[0], **kw)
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


if __name__ == "__main__":
    test_short_secret_rejected()
    test_issue_verify_and_replay()
    test_wrong_answer_and_expiry()
    print("python maptcha tests passed")
