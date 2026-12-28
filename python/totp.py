"""TOTP two-factor authentication (RFC 6238) + recovery codes — Python mirror of src/totp.js.

Secrets are password-grade: store them ENCRYPTED at rest (use `cryptography`'s
Fernet or your cloud KMS — AES-GCM is not in the stdlib), never plaintext,
never logged. See docs/TWO-FACTOR.md.
"""
import base64
import hashlib
import hmac
import secrets as _secrets
import struct
import time
import urllib.parse

_B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"


def encode_base32(buf: bytes) -> str:
    return base64.b32encode(buf).decode().rstrip("=")


def decode_base32(s: str) -> bytes:
    clean = "".join(str(s).upper().split()).replace("-", "").rstrip("=")
    pad = (-len(clean)) % 8
    return base64.b32decode(clean + "=" * pad)


def generate_totp_secret() -> str:
    return encode_base32(_secrets.token_bytes(20))


def _secret_bytes(secret):
    return secret if isinstance(secret, (bytes, bytearray)) else decode_base32(secret)


def hotp(secret, counter: int, digits: int = 6, algo: str = "sha1") -> str:
    digest = hmac.new(_secret_bytes(secret), struct.pack(">Q", counter), getattr(hashlib, algo)).digest()
    offset = digest[-1] & 0x0F
    binary = ((digest[offset] & 0x7F) << 24) | ((digest[offset + 1] & 0xFF) << 16) | \
             ((digest[offset + 2] & 0xFF) << 8) | (digest[offset + 3] & 0xFF)
    return str(binary % (10 ** digits)).zfill(digits)


def totp_code(secret, now=None, step_seconds: int = 30, digits: int = 6, algo: str = "sha1") -> str:
    now = time.time() if now is None else now
    return hotp(secret, int(now // step_seconds), digits, algo)


def verify_totp(secret, code, now=None, step_seconds: int = 30, digits: int = 6,
                algo: str = "sha1", window: int = 1, last_used_step: int = -1):
    """Returns {"ok": True, "step": n} or {"ok": False, "reason": ...}.
    Persist the returned step as the user's last_used_step to block replays."""
    now = time.time() if now is None else now
    given = "".join(str(code or "").split())
    if len(given) != digits or not given.isdigit():
        return {"ok": False, "reason": "invalid_format"}
    current = int(now // step_seconds)
    for step in range(current - window, current + window + 1):
        if step < 0:
            continue
        expected = hotp(secret, step, digits, algo)
        if hmac.compare_digest(given, expected):
            if step <= last_used_step:
                return {"ok": False, "reason": "replayed"}
            return {"ok": True, "step": step}
    return {"ok": False, "reason": "wrong_code"}


def build_otpauth_uri(secret, account, issuer=None, digits: int = 6, period: int = 30, algo: str = "SHA1") -> str:
    label = f"{urllib.parse.quote(issuer)}:{urllib.parse.quote(account)}" if issuer else urllib.parse.quote(account)
    params = {"secret": "".join(str(secret).upper().split()), "digits": str(digits),
              "period": str(period), "algorithm": algo}
    if issuer:
        params["issuer"] = issuer
    return f"otpauth://totp/{label}?" + urllib.parse.urlencode(params)


_RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_recovery_codes(count: int = 8):
    """Plaintext codes — show ONCE at enrollment, store only hashes."""
    codes = []
    for _ in range(count):
        raw = "".join(_secrets.choice(_RECOVERY_ALPHABET) for _ in range(8))
        codes.append(f"{raw[:4]}-{raw[4:]}")
    return codes


def hash_recovery_code(code) -> str:
    normalized = "".join(str(code).upper().split()).replace("-", "")
    return hashlib.sha256(normalized.encode()).hexdigest()


def verify_recovery_code(code, stored_hashes) -> bool:
    given = hash_recovery_code(code)
    return any(hmac.compare_digest(given, str(stored)) for stored in stored_hashes)


# --- At-rest encryption via Fernet (optional `cryptography` dependency) ---
# Key: a Fernet key (44-char base64, 32 bytes) from TOTP_ENCRYPTION_KEY.
# Imported lazily so the stdlib-only core never requires it until used.
def encrypt_totp_secret(secret_b32, fernet_key) -> str:
    try:
        from cryptography.fernet import Fernet
    except ImportError as exc:
        raise RuntimeError(
            "encrypt_totp_secret requires the 'cryptography' package: pip install cryptography"
        ) from exc
    return Fernet(fernet_key).encrypt(str(secret_b32).encode()).decode()


def decrypt_totp_secret(payload, fernet_key) -> str:
    try:
        from cryptography.fernet import Fernet
    except ImportError as exc:
        raise RuntimeError(
            "decrypt_totp_secret requires the 'cryptography' package: pip install cryptography"
        ) from exc
    return Fernet(fernet_key).decrypt(str(payload).encode()).decode()
