// Next.js App Router example (drop into app/api/maptcha/**/route.js).
// Requires the shared captcha instance in lib/captcha.js (module singleton,
// so challenges survive across requests in one server process):
//
// lib/captcha.js:
//   import { createMaptcha } from 'maptcha';
//   import { createMemoryStore } from 'maptcha/store-memory';
//   export const captcha = createMaptcha({ store: createMemoryStore(), powBits: 14 });

import { captcha } from '../lib/captcha.js';
import { maptchaChallenge, maptchaVerify, verifyFromRequest } from '../src/next.js';

// app/api/maptcha/challenge/route.js
export async function POST(req) {
  return maptchaChallenge(captcha, req, { trustProxyIp: true, purpose: 'signup' });
}

// app/api/maptcha/verify/route.js
export async function POST_VERIFY(req) {
  return maptchaVerify(captcha, req, { trustProxyIp: true, purpose: 'signup' });
}

// Protected route/action example — verify before any other logic:
export async function protectedAction(req) {
  const body = await req.json();
  const r = await verifyFromRequest(captcha, req, { trustProxyIp: true, purpose: 'signup' }, body);
  if (!r.ok) return Response.json(r, { status: 400 });
  // ... your logic, using `body`
  return Response.json({ ok: true });
}
