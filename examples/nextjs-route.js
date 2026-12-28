// Next.js App Router example. IMPORTANT: in a real Next project these are
// THREE SEPARATE FILES — this file collects their exact contents for
// reference. Do not paste it into one route.js as-is.
//
// ── lib/captcha.js (shared singleton; copy src/ next to your app or install
//    from the repo path instead of '../src/') ──────────────────────────────
//   import { createMaptcha } from '../src/core.js';
//   import { createMemoryStore } from '../src/store-memory.js';
//   export const captcha = createMaptcha({ store: createMemoryStore(), powBits: 14 });
//
// ── app/api/maptcha/challenge/route.js ─────────────────────────────────────
//   import { captcha } from '../../../../lib/captcha.js';
//   import { maptchaChallenge } from '../../../../src/next.js';
//   export async function POST(req) {
//     return maptchaChallenge(captcha, req, { trustProxyIp: true, purpose: 'signup' });
//   }
//
// ── app/api/maptcha/verify/route.js ────────────────────────────────────────
//   import { captcha } from '../../../../lib/captcha.js';
//   import { maptchaVerify } from '../../../../src/next.js';
//   export async function POST(req) {
//     return maptchaVerify(captcha, req, { trustProxyIp: true, purpose: 'signup' });
//   }
//
// Below: the protected-action pattern (verify BEFORE any other logic).
// `verified` is awaited — forgetting `await` makes r a Promise and r.ok
// always undefined (silent always-reject). Pass your already-parsed body
// as the 4th argument so the request is not read twice.

import { captcha } from '../lib/captcha.js';
import { verifyFromRequest } from '../src/next.js';

export async function protectedAction(req) {
  const body = await req.json();
  const verified = await verifyFromRequest(
    captcha, req, { trustProxyIp: true, purpose: 'signup' }, body,
  );
  if (!verified.ok) return Response.json(verified, { status: 400 });
  // ... your logic, using `body`
  return Response.json({ ok: true });
}
