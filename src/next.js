// Next.js App Router helpers. No `next` import needed: return values are
// plain Response objects your route handlers return directly.
//
// app/api/maptcha/challenge/route.js:
//   export async function POST(req) { return maptchaChallenge(captcha, req, { trustProxyIp: true }); }
// app/api/maptcha/verify/route.js:
//   export async function POST(req) { return maptchaVerify(captcha, req, { trustProxyIp: true }); }
// Protected route/action: const r = await verifyFromRequest(captcha, req, { purpose: 'signup' }, body);
//   if (!r.ok) return Response.json(r, { status: 400 });
//
// trustProxyIp: enable ONLY on platforms that overwrite/strip client-supplied
// X-Forwarded-For (Vercel, Netlify, Cloudflare). Self-hosted without a trusted
// proxy: leave it false — forwarded headers would let attackers spoof IPs and
// bypass rate limits / IP binding. With it false, ip is '' (core skips
// per-IP limits and IP binding rather than trusting a spoofable header).

let warnedNoIp = false;
function clientIp(req, trustProxyIp) {
  if (!trustProxyIp) {
    if (!warnedNoIp) {
      warnedNoIp = true;
      console.warn('maptcha/next: no trusted client IP (trustProxyIp=false) — per-IP rate limits and IP binding are DISABLED. Pass { trustProxyIp: true } only on platforms that overwrite X-Forwarded-For (Vercel/Netlify/Cloudflare).');
    }
    return '';
  }
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    ''
  );
}

const NO_STORE = { 'cache-control': 'no-store' };

export async function maptchaChallenge(captcha, req, { trustProxyIp = false, purpose = null } = {}) {
  const body = await (req.clone ? req.clone() : req).json().catch(() => ({}));
  const result = await captcha.issue({ ip: clientIp(req, trustProxyIp), type: body?.type || 'math', purpose, difficulty: body?.difficulty || 'normal' });
  if (!result.ok) return Response.json(result, { status: result.reason === 'rate_limited' ? 429 : 400, headers: NO_STORE });
  const { ok, ...fields } = result;
  return Response.json({ ok: true, ...fields }, { headers: NO_STORE });
}

export async function verifyFromRequest(captcha, req, { trustProxyIp = false, purpose = null } = {}, parsedBody) {
  // parsedBody: pass your already-read JSON body to avoid reading req twice.
  const body = parsedBody ?? await (req.clone ? req.clone() : req).json().catch(() => ({}));
  if (body.maptcha_website) return { ok: false, reason: 'honeypot' };
  return captcha.verify({
    challengeId: body.maptcha_challenge_id ?? body.challengeId,
    answer: body.maptcha_answer ?? body.answer,
    ip: clientIp(req, trustProxyIp),
    powNonce: body.maptcha_pow_nonce ?? body.powNonce,
    purpose,
  });
}

export async function maptchaVerify(captcha, req, opts = {}) {
  const result = await verifyFromRequest(captcha, req, opts);
  return Response.json(result, { status: result.ok ? 200 : 400, headers: NO_STORE });
}
