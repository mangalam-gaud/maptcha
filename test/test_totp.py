import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "python"))
from totp import (
    build_otpauth_uri, decode_base32, encode_base32, generate_recovery_codes,
    generate_totp_secret, hash_recovery_code, hotp, totp_code,
    verify_recovery_code, verify_totp,
)

RFC = encode_base32(b"12345678901234567890")
VECTORS = [(59, "94287082"), (1111111109, "07081804"), (1111111111, "14050471"),
           (1234567890, "89005924"), (2000000000, "69279037"), (20000000000, "65353130")]


def test_rfc6238_vectors():
    assert RFC == "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
    assert decode_base32(RFC) == b"12345678901234567890"
    for t, expected in VECTORS:
        assert totp_code(RFC, now=t, digits=8) == expected, t
        assert totp_code(RFC, now=t) == expected[-6:], t


def test_verify_window_and_replay():
    secret = generate_totp_secret()
    now = 1_700_000_000
    code = totp_code(secret, now=now)
    r = verify_totp(secret, code, now=now)
    assert r["ok"], r
    assert verify_totp(secret, code, now=now, last_used_step=r["step"])["reason"] == "replayed"
    assert verify_totp(secret, hotp(secret, r["step"] - 1), now=now)["ok"]
    assert not verify_totp(secret, "000000", now=now)["ok"]
    assert verify_totp(secret, "12x456", now=now)["reason"] == "invalid_format"


def test_uri_and_recovery():
    uri = build_otpauth_uri(RFC, "a@b.com", issuer="Maptcha")
    assert uri.startswith("otpauth://totp/Maptcha:a%40b.com?")
    assert "secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" in uri
    codes = generate_recovery_codes(8)
    assert len(codes) == 8 and codes[0][4] == "-"
    hashes = [hash_recovery_code(c) for c in codes]
    assert verify_recovery_code(codes[1].lower(), hashes)
    assert not verify_recovery_code("XXXX-XXXX", hashes)


def test_fernet_roundtrip():
    from totp import decrypt_totp_secret, encrypt_totp_secret
    try:
        from cryptography.fernet import Fernet
    except ImportError:
        print("cryptography not installed — skipping fernet test")
        return
    key = Fernet.generate_key()
    secret = generate_totp_secret()
    payload = encrypt_totp_secret(secret, key)
    assert decrypt_totp_secret(payload, key) == secret
    assert secret not in payload


if __name__ == "__main__":
    test_rfc6238_vectors()
    test_verify_window_and_replay()
    test_uri_and_recovery()
    test_fernet_roundtrip()
    print("python totp tests passed")
