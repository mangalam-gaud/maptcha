// Next.js App Router helpers. No `next` import needed: return values are
// plain Response objects your route handlers return directly.
//
// app/api/maptcha/challenge/route.js:
//   export async function POST(req) { return maptchaChallenge(captcha, req); }
// app/api/maptcha/verify/route.js:
//   export async function POST(req) { return maptchaVerify(captcha, req); }
// Protected server action / route: const r = await verifyFromRequest(captcha, req);
//   if (!r.ok) return Response.json(r, { status: 400 });

function clientIp(req) {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    ''
  );
}

const NO_STORE = { 'cache-control': 'no-store' };

export async function maptchaChallenge(captcha, req) {
  const body = await (req.clone ? req.clone() : req).json().catch(() => ({}));
  const result = await captcha.issue({ ip: clientIp(req), type: body?.type || 'math' });
  if (!result.ok) return Response.json(result, { status: result.reason === 'rate_limited' ? 429 : 400, headers: NO_STORE });
  const { ok, ...fields } = result;
  return Response.json({ ok: true, ...fields }, { headers: NO_STORE });
}

export async function verifyFromRequest(captcha, req, parsedBody) {
  // parsedBody: pass your already-read JSON body to avoid reading req twice.
  const body = parsedBody ?? await (req.clone ? req.clone() : req).json().catch(() => ({}));
  if (body.maptcha_website) return { ok: false, reason: 'honeypot' };
  return captcha.verify({
    challengeId: body.maptcha_challenge_id ?? body.challengeId,
    answer: body.maptcha_answer ?? body.answer,
    ip: clientIp(req),
    powNonce: body.maptcha_pow_nonce ?? body.powNonce,
  });
}

export async function maptchaVerify(captcha, req) {
  const result = await verifyFromRequest(captcha, req);
  return Response.json(result, { status: result.ok ? 200 : 400, headers: NO_STORE });
}
