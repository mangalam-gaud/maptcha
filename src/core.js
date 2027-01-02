// Maptcha core: framework-agnostic challenge issue/verify.
// The answer is never sent to the client. Only an HMAC of it is stored,
// server-side, keyed by a random challenge id, for ttlMs, single-use.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { generateChallenge, normalizeAnswer, CHALLENGE_TYPES } from './challenges.js';

export { CHALLENGE_TYPES };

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

function normalize(answer, type = 'math') {
  return normalizeAnswer(type, answer);
}

function mac(secret, challengeId, normalizedAnswer) {
  return createHmac('sha256', secret)
    .update(`${challengeId}:${normalizedAnswer}`)
    .digest('hex');
}

function ipHash(secret, ip) {
  return createHmac('sha256', secret).update(`ip:${ip ?? ''}`).digest('hex');
}

// Slider verification without storing the target: persist the HMAC set for
// every integer position inside tolerance, then compare the submitted
// position's MAC. The tolerance itself is never sent to the client.
function sliderToleranceFor(difficulty) {
  return difficulty === 'high' ? 2 : difficulty === 'low' ? 8 : 4;
}
function sliderMacsFor(secret, challengeId, generated) {
  if (generated.type !== 'slider') return null;
  const target = parseInt(generated.answer, 10);
  const tol = sliderToleranceFor(generated.difficulty || 'normal');
  const macs = [];
  for (let p = Math.max(0, target - tol); p <= Math.min(100, target + tol); p++) {
    macs.push(mac(secret, challengeId, `slider:${p}`));
  }
  return macs;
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
    allowedTypes = CHALLENGE_TYPES,
  } = options;
  if (!store) throw new Error('maptcha: a store is required (see src/store-memory.js)');
  if (!secret || String(secret).length < 32) {
    throw new Error('maptcha: MAPTCHA_SECRET must be set and at least 32 characters');
  }
  if (new Set(String(secret)).size < 12) {
    throw new Error('maptcha: MAPTCHA_SECRET looks low-entropy (fewer than 12 distinct characters); generate 32 random bytes instead');
  }
  const secretStr = String(secret);
  for (let p = 1; p <= 16; p++) {
    if (secretStr === secretStr.slice(0, p).repeat(Math.ceil(secretStr.length / p)).slice(0, secretStr.length)) {
      throw new Error('maptcha: MAPTCHA_SECRET is a repeating pattern; generate 32 random bytes instead');
    }
  }
  // Injectable limiters ({ check(key) -> bool|Promise<bool> }) for shared
  // (e.g. Redis) limiting across instances; defaults are per-process.
  const issueLimiter = options.issueLimiter ?? createRateLimiter({ limit: options.issueLimit ?? DEFAULTS.issueLimit, windowMs: DEFAULTS.issueWindowMs, now });
  const verifyLimiter = options.verifyLimiter ?? createRateLimiter({ limit: options.verifyLimit ?? DEFAULTS.verifyLimit, windowMs: DEFAULTS.verifyWindowMs, now });

  // Adaptive escalation: repeated verify failures from an IP raise the
  // proof-of-work required of its next challenges (OWASP-style layered
  // friction). Cap: +8 bits over the configured base. Default tracker is
  // per-process; inject options.failureTracker (e.g. the Redis one in
  // store-redis.js) for shared multi-instance escalation.
  const localFailures = new Map(); // ip -> { count, resetAt }
  const injectedTracker = options.failureTracker || null;
  async function failCount(ip) {
    if (injectedTracker) return injectedTracker.count(ip);
    const e = localFailures.get(ip);
    if (!e || e.resetAt <= now()) { localFailures.delete(ip); return 0; }
    return e.count;
  }
  async function recordFailure(ip) {
    if (!ip) return;
    if (injectedTracker) { await injectedTracker.record(ip); return; }
    const t = now();
    const e = localFailures.get(ip);
    if (!e || e.resetAt <= t) localFailures.set(ip, { count: 1, resetAt: t + 10 * 60 * 1000 });
    else e.count += 1;
  }
  async function resetFailure(ip) {
    if (!ip) return;
    if (injectedTracker) { await injectedTracker.reset?.(ip); return; }
    localFailures.delete(ip);
  }

  async function issue({ ip, type = 'math', purpose = null, difficulty = 'normal' } = {}) {
    if (!allowedTypes.includes(type)) return { ok: false, reason: 'type_not_allowed' };
    if (!['low', 'normal', 'high'].includes(difficulty)) return { ok: false, reason: 'invalid_difficulty' };
    if (ip && !(await issueLimiter.check(`issue:${ip}`))) {
      return { ok: false, reason: 'rate_limited' };
    }
    const challengeId = randomBytes(16).toString('hex');
    const issuedAt = now();
    const generated = generateChallenge(type, rng, difficulty);
    const effPowBits = powBits > 0 ? Math.min(powBits + await failCount(ip), powBits + 8) : 0;
    const record = {
      type: generated.type,
      difficulty,
      purpose: purpose || null,
      answerMac: mac(secret, challengeId, normalize(generated.answer, generated.type)),
      issuedAt,
      expiresAt: issuedAt + ttlMs,
      ipMac: bindIp ? ipHash(secret, ip) : null,
      powSalt: effPowBits > 0 ? randomBytes(8).toString('hex') : null,
      powBits: effPowBits,
      sliderMacs: sliderMacsFor(secret, challengeId, generated),
    };
    await store.set(challengeId, record);
    const { answer, ...publicFields } = generated; // answer never leaves the server
    return {
      ok: true,
      challengeId,
      ...publicFields,
      question: generated.prompt,
      issuedAt,
      expiresAt: record.expiresAt,
      pow: record.powSalt ? { salt: record.powSalt, bits: effPowBits } : null,
    };
  }

  async function verify({ challengeId, answer, ip, powNonce, purpose = null } = {}) {
    if (!challengeId || typeof challengeId !== 'string') return { ok: false, reason: 'invalid' };
    if (ip && !(await verifyLimiter.check(`verify:${ip}`))) return { ok: false, reason: 'rate_limited' };
    // Consume first: single-use even on failure, so answers cannot be brute-forced.
    const record = await store.consume(challengeId);
    if (!record) return { ok: false, reason: 'not_found' };
    const fail = async (reason) => { await recordFailure(ip); return { ok: false, reason }; };
    const t = now();
    if (t > record.expiresAt) return await fail('expired');
    if (record.purpose && record.purpose !== purpose) return await fail('purpose_mismatch');
    if (record.ipMac) {
      const a = Buffer.from(ipHash(secret, ip), 'hex');
      const b = Buffer.from(record.ipMac, 'hex');
      if (a.length !== b.length || !timingSafeEqual(a, b)) return await fail('ip_mismatch');
    }
    if (t - record.issuedAt < minFillMs) return await fail('too_fast');
    if (record.powSalt) {
      if (powNonce === undefined || !powValid(challengeId, record.powSalt, String(powNonce), record.powBits)) {
        return await fail('pow_failed');
      }
    }
    if ((record.type || 'math') === 'slider') {
      const given = parseInt(normalize(answer, 'slider'), 10);
      const accepted = Number.isInteger(given)
        && Array.isArray(record.sliderMacs)
        && record.sliderMacs.includes(mac(secret, challengeId, `slider:${given}`));
      if (!accepted) return await fail('wrong_answer');
      await resetFailure(ip);
      return { ok: true };
    }
    const given = Buffer.from(mac(secret, challengeId, normalize(answer, record.type || 'math')), 'hex');
    const stored = Buffer.from(record.answerMac, 'hex');
    if (given.length !== stored.length || !timingSafeEqual(given, stored)) {
      return await fail('wrong_answer');
    }
    await resetFailure(ip);
    return { ok: true };
  }

  return { issue, verify };
}
