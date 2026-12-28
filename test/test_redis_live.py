"""Live-Redis integration test (skipped unless MAPTCHA_TEST_REDIS_URL set; CI provides Redis)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
os.environ.setdefault("MAPTCHA_SECRET", "test-secret-at-least-32-characters-long!!")
URL = os.environ.get("MAPTCHA_TEST_REDIS_URL")

if not URL:
    print("MAPTCHA_TEST_REDIS_URL not set — skipping live redis test")
    raise SystemExit(0)

try:
    import redis
except ImportError:
    print("redis-py not installed — skipping live redis test")
    raise SystemExit(0)

from maptcha import Maptcha, RedisRateLimiter, RedisStore  # noqa: E402


class FixedRng:
    def randint(self, a, b):
        return a


def main():
    client = redis.Redis.from_url(URL)
    client.flushdb()
    store = RedisStore(client, key_prefix="maptcha:test:")
    limiter = RedisRateLimiter(client, limit=2, window_s=60, key_prefix="maptcha:test:rl:")
    captcha = Maptcha(store=store, issue_limiter=limiter, min_fill_s=0, rng=FixedRng())
    a = captcha.issue(ip="10.0.0.1")
    b = captcha.issue(ip="10.0.0.1")
    c = captcha.issue(ip="10.0.0.1")
    assert a["ok"] and b["ok"], (a, b)
    assert c == {"ok": False, "reason": "rate_limited"}, c
    # FixedRng => math is always "3 + 3 = ?" → answer 6, single-use across the shared store.
    assert captcha.verify(a["challenge_id"], "6", ip="10.0.0.1") == {"ok": True}
    assert not captcha.verify(a["challenge_id"], "6", ip="10.0.0.1")["ok"]
    print("live redis python test passed")


if __name__ == "__main__":
    main()
