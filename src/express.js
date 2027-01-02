// Express adapter (requires `express`, peer dep). Body must be parsed
// (express.json() / urlencoded) before use.
// Mount: app.use('/api/maptcha', maptchaRoutes(captcha)) and guard with requireMaptcha(captcha).
import express from 'express';

let warnedNoPurpose = false;
function warnNoPurpose() {
  if (warnedNoPurpose) return;
  warnedNoPurpose = true;
  console.warn("maptcha/express: purpose binding is OFF (purpose=null) — challenges are valid for any route using this captcha. Pass { purpose: 'signup' } to both maptchaRoutes and requireMaptcha.");
}

export function maptchaRoutes(captcha, { trustProxyIp = false, purpose = null } = {}) {
  if (!purpose) warnNoPurpose();
  const r = express.Router();

    r.post('/challenge', async (req, res) => {
      res.set('cache-control', 'no-store');
      const result = await captcha.issue({ ip: clientIp(req, trustProxyIp), type: req.body?.type || 'math', purpose, difficulty: req.body?.difficulty || 'normal' });
      if (!result.ok) return res.status(result.reason === 'rate_limited' ? 429 : 400).json({ ok: false, reason: result.reason });
      res.json({
        ok: true,
        challengeId: result.challengeId,
        question: result.question,
        expiresAt: result.expiresAt,
        pow: result.pow,
      });
    });

    r.post('/verify', async (req, res) => {
      res.set('cache-control', 'no-store');
      const result = await captcha.verify({
        challengeId: req.body?.maptcha_challenge_id ?? req.body?.challengeId,
        answer: req.body?.maptcha_answer ?? req.body?.answer,
        ip: clientIp(req, trustProxyIp),
        powNonce: req.body?.maptcha_pow_nonce ?? req.body?.powNonce,
        purpose,
      });
      res.status(result.ok ? 200 : 400).json(result);
    });

  return r;
}

function clientIp(req, trustProxyIp) {
  if (trustProxyIp && req.headers['x-forwarded-for']) {
    return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
}

/** 400 with { ok:false, reason } unless the submitted challenge verifies. */
export function requireMaptcha(captcha, { trustProxyIp = false, purpose = null } = {}) {
  if (!purpose) warnNoPurpose();
  return async (req, res, next) => {
    res.set('cache-control', 'no-store');
    if (req.body?.maptcha_website) return res.status(400).json({ ok: false, reason: 'honeypot' });
    const result = await captcha.verify({
      challengeId: req.body?.maptcha_challenge_id ?? req.body?.challengeId,
      answer: req.body?.maptcha_answer ?? req.body?.answer,
      ip: clientIp(req, trustProxyIp),
      powNonce: req.body?.maptcha_pow_nonce ?? req.body?.powNonce,
      purpose,
    });
    if (!result.ok) return res.status(400).json({ ok: false, reason: result.reason });
    next();
  };
}
