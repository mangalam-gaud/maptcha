// TOTP two-factor authentication (RFC 6238) + recovery codes.
// Framework-agnostic, zero dependencies. Secrets returned here are
// password-grade: store them ENCRYPTED at rest (see encryptTotpSecret
// below / docs/TWO-FACTOR.md), never plaintext, never logged.
import { createHmac, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function encodeBase32(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function decodeBase32(str) {
  const clean = String(str).toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  let bits = 0, value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error(`invalid base32 character: ${ch}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(bytes);
}

/** 20 random bytes (160-bit) base32 — the RFC-recommended TOTP secret size. */
export function generateTotpSecret() {
  return encodeBase32(randomBytes(20));
}

function hotpDigest(secretBuf, counter, algo = 'sha1') {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  return createHmac(algo, secretBuf).update(msg).digest();
}

/** HOTP code (RFC 4226) as a zero-padded string. */
export function hotp(secret, counter, { digits = 6, algo = 'sha1' } = {}) {
  const digest = hotpDigest(Buffer.isBuffer(secret) ? secret : decodeBase32(secret), counter, algo);
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) | ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) | (digest[offset + 3] & 0xff);
  return String(binary % (10 ** digits)).padStart(digits, '0');
}

/** Current TOTP code (RFC 6238). */
export function totpCode(secret, { now = Date.now(), stepSeconds = 30, digits = 6, algo = 'sha1' } = {}) {
  return hotp(secret, Math.floor(now / 1000 / stepSeconds), { digits, algo });
}

/**
 * Verify a TOTP code. Returns { ok, step } on success.
 * `lastUsedStep`: persist the returned step on the user record and pass it
 * back next time — a code (or its step) can then never be replayed.
 */
export function verifyTotp(secret, code, {
  now = Date.now(), stepSeconds = 30, digits = 6, algo = 'sha1', window = 1, lastUsedStep = -1,
} = {}) {
  const given = String(code ?? '').replace(/\s/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(given)) return { ok: false, reason: 'invalid_format' };
  const currentStep = Math.floor(now / 1000 / stepSeconds);
  for (let step = currentStep - window; step <= currentStep + window; step++) {
    if (step < 0) continue;
    const expected = hotp(secret, step, { digits, algo });
    const a = Buffer.from(given), b = Buffer.from(expected);
    if (a.length === b.length && timingSafeEqual(a, b)) {
      if (step <= lastUsedStep) return { ok: false, reason: 'replayed' };
      return { ok: true, step };
    }
  }
  return { ok: false, reason: 'wrong_code' };
}

/** otpauth:// URI for authenticator apps (render as QR server-side or show manually). */
export function buildOtpAuthUri({ secret, account, issuer, digits = 6, period = 30, algo = 'SHA1' }) {
  const label = issuer ? `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}` : encodeURIComponent(account);
  const params = new URLSearchParams({ secret: String(secret).toUpperCase().replace(/\s/g, ''), digits: String(digits), period: String(period), algorithm: algo });
  if (issuer) params.set('issuer', issuer);
  return `otpauth://totp/${label}?${params}`;
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Plaintext recovery codes — show ONCE at enrollment, store only hashes. */
export function generateRecoveryCodes(count = 8) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    const raw = Array.from(randomBytes(8), (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join('');
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

/** SHA-256 hash of a normalized recovery code — this is what you persist. */
export function hashRecoveryCode(code) {
  return createHash('sha256').update(String(code).toUpperCase().replace(/[\s-]/g, '')).digest('hex');
}

export function verifyRecoveryCode(code, storedHashes) {
  const given = Buffer.from(hashRecoveryCode(code), 'hex');
  for (const stored of storedHashes) {
    const b = Buffer.from(String(stored), 'hex');
    if (b.length === given.length && timingSafeEqual(b, given)) return true;
  }
  return false;
}

// --- At-rest encryption for the TOTP secret (AES-256-GCM, Node built-in) ---
// Key: 32 bytes as hex (64 chars) or base64 (44 chars), from an env var
// separate from MAPTCHA_SECRET. Format: base64url(iv).base64url(tag).base64url(ciphertext)
function loadKey(key) {
  const fail = () => { throw new Error('maptcha/totp: encryption key must be 32 bytes (64 hex chars or 44 base64 chars)'); };
  if (Buffer.isBuffer(key)) { if (key.length !== 32) fail(); return key; }
  const s = String(key);
  const buf = /^[0-9a-fA-F]{64}$/.test(s) ? Buffer.from(s, 'hex') : Buffer.from(s, 'base64');
  if (buf.length !== 32) fail();
  return buf;
}

export function encryptTotpSecret(secretBase32, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', loadKey(key), iv);
  const ct = Buffer.concat([cipher.update(String(secretBase32), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ct].map((b) => b.toString('base64url')).join('.');
}

export function decryptTotpSecret(payload, key) {
  const [ivB, tagB, ctB] = String(payload).split('.').map((p) => Buffer.from(p, 'base64url'));
  if (!ivB || !tagB || !ctB) throw new Error('maptcha/totp: malformed encrypted secret');
  const decipher = createDecipheriv('aes-256-gcm', loadKey(key), ivB);
  decipher.setAuthTag(tagB);
  return Buffer.concat([decipher.update(ctB), decipher.final()]).toString('utf8');
}
