// Complete login example: password (placeholder check) + CAPTCHA + TOTP 2FA
// with QR enrollment and recovery codes. Run:
//   npm i express qrcode && MAPTCHA_SECRET=… TOTP_ENCRYPTION_KEY=<64 hex> node examples/express-totp-login.js
// Users are stored in memory to keep the example dependency-light — in a real
// app persist users.totp_secret_enc, users.totp_last_step, users.recovery_hashes.
import express from 'express';
import QRCode from 'qrcode';
import { createMaptcha } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
import { maptchaRoutes, requireMaptcha } from '../src/express.js';
import {
  generateTotpSecret, buildOtpAuthUri, verifyTotp,
  generateRecoveryCodes, hashRecoveryCode, verifyRecoveryCode,
  encryptTotpSecret, decryptTotpSecret,
} from '../src/totp.js';

const CAPTCHA_KEY = process.env.MAPTCHA_SECRET || 'demo-secret-at-least-32-characters-long!!';
const TOTP_KEY = process.env.TOTP_ENCRYPTION_KEY || 'cd'.repeat(32); // demo only — set a real one
const captcha = createMaptcha({ secret: CAPTCHA_KEY, store: createMemoryStore(), powBits: 12 });
const users = new Map(); // email -> { password, totpSecretEnc|null, totpLastStep, recoveryHashes[] }
const pending = new Map(); // session token -> email (password OK, awaiting code)

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use('/api/maptcha', maptchaRoutes(captcha, { purpose: 'login' }));

app.post('/register', (req, res) => {
  users.set(req.body.email, { password: req.body.password, totpSecretEnc: null, totpLastStep: -1, recoveryHashes: [] });
  res.json({ ok: true });
});

app.post('/login', requireMaptcha(captcha, { purpose: 'login' }), (req, res) => {
  const user = users.get(req.body.email);
  if (!user || user.password !== req.body.password) return res.status(401).json({ ok: false, reason: 'bad_credentials' });
  if (!user.totpSecretEnc) return res.json({ ok: true, session: `demo-${req.body.email}` });
  const token = Math.random().toString(36).slice(2);
  pending.set(token, req.body.email);
  res.json({ ok: true, stepUpRequired: true, pendingToken: token });
});

app.post('/2fa/enroll', async (req, res) => {
  const user = users.get(req.body.email);
  if (!user) return res.status(404).json({ ok: false, reason: 'no_user' });
  const secret = generateTotpSecret();
  const uri = buildOtpAuthUri({ secret, account: req.body.email, issuer: 'MaptchaDemo' });
  const qr = await QRCode.toDataURL(uri);
  const codes = generateRecoveryCodes(8);
  pending.set(`enroll:${req.body.email}`, { secret, codes }); // confirm via /2fa/confirm
  res.json({ ok: true, qrCodeDataUrl: qr, secret, recoveryCodes: codes }); // shown ONCE
});

app.post('/2fa/confirm', (req, res) => {
  const staged = pending.get(`enroll:${req.body.email}`);
  const user = users.get(req.body.email);
  if (!staged || !user) return res.status(400).json({ ok: false, reason: 'not_enrolling' });
  const r = verifyTotp(staged.secret, req.body.code);
  if (!r.ok) return res.status(400).json({ ok: false, reason: r.reason });
  user.totpSecretEnc = encryptTotpSecret(staged.secret, TOTP_KEY);
  user.totpLastStep = r.step;
  user.recoveryHashes = staged.codes.map(hashRecoveryCode);
  pending.delete(`enroll:${req.body.email}`);
  res.json({ ok: true });
});

app.post('/2fa/verify', (req, res) => {
  const email = pending.get(req.body.pendingToken);
  const user = users.get(email);
  if (!user) return res.status(400).json({ ok: false, reason: 'no_pending_login' });
  const chosen = req.body.code;
  const secret = decryptTotpSecret(user.totpSecretEnc, TOTP_KEY);
  const r = verifyTotp(secret, chosen, { lastUsedStep: user.totpLastStep });
  if (!r.ok) {
    // Recovery-code fallback (single-use: hash is deleted on success).
    const idx = user.recoveryHashes.findIndex((h) => verifyRecoveryCode(chosen, [h]));
    if (idx === -1) return res.status(400).json({ ok: false, reason: r.reason });
    user.recoveryHashes.splice(idx, 1);
  } else {
    user.totpLastStep = r.step; // persist — blocks replay
  }
  pending.delete(req.body.pendingToken);
  res.json({ ok: true, session: `demo-${email}` });
});

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  app.listen(3000, () => console.log('TOTP login demo: http://localhost:3000 (POST /register, /login, /2fa/*)'));
}
export { app, users };
