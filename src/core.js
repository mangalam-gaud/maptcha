// Maptcha core: framework-agnostic challenge issue/verify.
// The answer is never sent to the client. Only an HMAC of it is stored,
// server-side, keyed by a random challenge id, for ttlMs, single-use.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const DEFAULTS = {
  ttlMs: 5 * 60 * 1000,       // challenge lifetime
  minFillMs: 2000,            // honeypot timing trap: reject faster-than-human submits
  powBits: 0,                 // 0 = proof-of-work off; 12-16 recommended for auth endpoints
  bindIp: false,              // true: challenge only verifiable from the issuing IP (hash)
  issueLimit: 20,             // per IP per window (in-memory; see docs/SECURITY.md for Redis)
  issueWindowMs: 60 * 1000,
  verifyLimit: 30,
  verifyWindowMs: 60 * 1000,
};

function normalize(answer) {
  return String(answer ?? '')
    .trim().toLowerCase().replace(/[,\s]/g, '');
}

function mac(secret, challengeId, normalizedAnswer) {
  return createHmac('sha256', secret)
    .update(`${challengeId}:${normalizedAnswer}`)
    .digest('hex');
}

function ipHash(secret, ip) {
  return createHmac('sha256', secret).update(`ip:${ip ?? ''}`).digest('hex');
}

// True if sha256(challengeId:salt:nonce) has `bits` leading zero bits.
export function powValid(challengeId, salt, nonce, bits) {
  const digest = createHmac('sha256', challengeId).update(`${salt}:${nonce}`).digest();
  let remaining = bits;
  for (const byte of digest) {
    if (remaining <= 0) return true;
    if (remaining >= 8) {
      if (byte !== 0) return false;
      remaining -= 8;
    } else {
      return byte >> (8 - remaining) === 0;
    }
  }
  return remaining <= 0;
}

function makeQuestion(rng) {
  const int = (min, max) => min + Math.floor(rng() * (max - min + 1));
  const kind = int(0, 3);
  if (kind === 0) { const a = int(3, 49), b = int(3, 49); return { question: `${a} + ${b} = ?`, answer: String(a + b) }; }
  if (kind === 1) { const a = int(10, 99), b = int(2, a - 1); return { question: `${a} − ${b} = ?`, answer: String(a - b) }; }
  if (kind === 2) { const a = int(3, 15), b = int(3, 12); return { question: `${a} × ${b} = ?`, answer: String(a * b) }; }
  const b = int(3, 12), ans = int(3, 15); return { question: `${b * ans} ÷ ${b} = ?`, answer: String(ans) };
}

/** Fixed-window in-memory rate limiter. For multi-instance production use a shared store. */
export function createRateLimiter({ limit, windowMs, now = () => Date.now() }) {
  const hits = new Map(); // key -> { count, resetAt }
  return {
    check(key) {
      const t = now();
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= t) {
        hits.set(key, { count: 1, resetAt: t + windowMs });
        return true;
      }
      entry.count += 1;
      return entry.count <= limit;
    },
  };
}

/**
 * Store interface (async): set(id, record), consume(id) -> record | null.
 * consume() must atomically remove and return the record (single-use).
 */
export function createMaptcha(options = {}) {
  const {
    secret = process.env.MAPTCHA_SECRET,
    store,
    ttlMs = DEFAULTS.ttlMs,
    minFillMs = DEFAULTS.minFillMs,
    powBits = DEFAULTS.powBits,
    bindIp = DEFAULTS.bindIp,
    now = () => Date.now(),
    rng = Math.random,
  } = options;
  if (!store) throw new Error('maptcha: a store is required (see src/store-memory.js)');
  if (!secret || String(secret).length < 32) {
    throw new Error('maptcha: MAPTCHA_SECRET must be set and at least 32 characters');
  }
  const issueLimiter = createRateLimiter({ limit: options.issueLimit ?? DEFAULTS.issueLimit, windowMs: DEFAULTS.issueWindowMs, now });
  const verifyLimiter = createRateLimiter({ limit: options.verifyLimit ?? DEFAULTS.verifyLimit, windowMs: DEFAULTS.verifyWindowMs, now });

  async function issue({ ip } = {}) {
    if (ip && !issueLimiter.check(`issue:${ip}`)) {
      return { ok: false, reason: 'rate_limited' };
    }
    const challengeId = randomBytes(16).toString('hex');
    const issuedAt = now();
    const { question, answer } = makeQuestion(rng);
    const record = {
      answerMac: mac(secret, challengeId, normalize(answer)),
      issuedAt,
      expiresAt: issuedAt + ttlMs,
      ipMac: bindIp ? ipHash(secret, ip) : null,
      powSalt: powBits > 0 ? randomBytes(8).toString('hex') : null,
      powBits,
    };
    await store.set(challengeId, record);
    return {
      ok: true,
      challengeId,
      question,
      issuedAt,
      expiresAt: record.expiresAt,
      pow: record.powSalt ? { salt: record.powSalt, bits: powBits } : null,
    };
  }

  async function verify({ challengeId, answer, ip, powNonce } = {}) {
    if (!challengeId || typeof challengeId !== 'string') return { ok: false, reason: 'invalid' };
    if (ip && !verifyLimiter.check(`verify:${ip}`)) return { ok: false, reason: 'rate_limited' };
    // Consume first: single-use even on failure, so answers cannot be brute-forced.
    const record = await store.consume(challengeId);
    if (!record) return { ok: false, reason: 'not_found' };
    const t = now();
    if (t > record.expiresAt) return { ok: false, reason: 'expired' };
    if (record.ipMac && ipHash(secret, ip) !== record.ipMac) return { ok: false, reason: 'ip_mismatch' };
    if (t - record.issuedAt < minFillMs) return { ok: false, reason: 'too_fast' };
    if (record.powSalt) {
      if (powNonce === undefined || !powValid(challengeId, record.powSalt, String(powNonce), record.powBits)) {
        return { ok: false, reason: 'pow_failed' };
      }
    }
    const given = Buffer.from(mac(secret, challengeId, normalize(answer)), 'hex');
    const stored = Buffer.from(record.answerMac, 'hex');
    if (given.length !== stored.length || !timingSafeEqual(given, stored)) {
      return { ok: false, reason: 'wrong_answer' };
    }
    return { ok: true };
  }

  return { issue, verify };
}
