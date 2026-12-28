import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeBase32, decodeBase32, generateTotpSecret, hotp, totpCode, verifyTotp,
  buildOtpAuthUri, generateRecoveryCodes, hashRecoveryCode, verifyRecoveryCode,
  encryptTotpSecret, decryptTotpSecret,
} from '../src/totp.js';

// RFC 6238 Appendix B SHA-1 vectors (secret = ASCII "12345678901234567890", 8 digits).
const RFC_SECRET_B32 = encodeBase32(Buffer.from('12345678901234567890', 'ascii'));
const VECTORS = [
  [59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'],
  [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130'],
];

test('base32 round-trip', () => {
  const buf = Buffer.from([0, 1, 127, 128, 255, 42]);
  assert.deepEqual(decodeBase32(encodeBase32(buf)), buf);
  assert.equal(encodeBase32(Buffer.from('12345678901234567890', 'ascii')), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
});

test('RFC 6238 SHA-1 vectors (8-digit)', () => {
  for (const [t, expected] of VECTORS) {
    assert.equal(totpCode(RFC_SECRET_B32, { now: t * 1000, digits: 8 }), expected, `t=${t}`);
  }
});

test('6-digit codes are truncations of the 8-digit vectors', () => {
  for (const [t, expected8] of VECTORS) {
    assert.equal(totpCode(RFC_SECRET_B32, { now: t * 1000 }), expected8.slice(-6));
  }
});

test('verify: window ±1 accepts neighbor step, rejects replay via lastUsedStep', () => {
  const secret = generateTotpSecret();
  const now = 1_700_000_000_000;
  const code = totpCode(secret, { now });
  const r = verifyTotp(secret, code, { now });
  assert.equal(r.ok, true);
  // Same code again with step recorded → replayed (never acceptable twice).
  assert.deepEqual(verifyTotp(secret, code, { now, lastUsedStep: r.step }), { ok: false, reason: 'replayed' });
  // Previous-step code still accepted within window (clock skew tolerance).
  const prev = hotp(secret, r.step - 1);
  assert.equal(verifyTotp(secret, prev, { now }).ok, true);
  // Garbage rejected.
  assert.equal(verifyTotp(secret, '000000', { now }).ok, false);
  assert.equal(verifyTotp(secret, '12x456', { now }).reason, 'invalid_format');
});

test('otpauth URI shape', () => {
  const uri = buildOtpAuthUri({ secret: RFC_SECRET_B32, account: 'a@b.com', issuer: 'Maptcha' });
  assert.match(uri, /^otpauth:\/\/totp\/Maptcha:a%40b\.com\?/);
  assert.match(uri, /secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ/);
  assert.match(uri, /issuer=Maptcha/);
});

test('recovery codes: generate, hash, verify, wrong code fails', () => {
  const codes = generateRecoveryCodes(8);
  assert.equal(codes.length, 8);
  assert.match(codes[0], /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const hashes = codes.map(hashRecoveryCode);
  assert.equal(verifyRecoveryCode(codes[0].toLowerCase(), hashes), true);
  assert.equal(verifyRecoveryCode('XXXX-XXXX', hashes), false);
});

test('secret encryption round-trip (AES-256-GCM), wrong key fails', () => {
  const key = 'ab'.repeat(32); // 64 hex chars = 32 bytes (test-only key)
  const secret = generateTotpSecret();
  const payload = encryptTotpSecret(secret, key);
  assert.equal(decryptTotpSecret(payload, key), secret);
  assert.throws(() => decryptTotpSecret(payload, 'cd'.repeat(32)));
  assert.throws(() => encryptTotpSecret(secret, 'short'), /32 bytes/);
});
