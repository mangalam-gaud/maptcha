// Plain node:http adapter (works under Fastify/Next custom server too).
// createMaptchaHandler(captcha) -> async (req, res) for POST /challenge and /verify,
// or mount it under your own router. IP = socket address; behind a proxy,
// terminate there and pass the real IP via req.headers['x-maptcha-ip'] only
// if your proxy strips client-supplied values.
import { powValid } from './core.js';

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

// Buffer-based multipart parser for text fields (what browsers send for
// FormData without file uploads). File parts are ignored by design: maptcha
// fields are text. Splitting on the boundary *bytes* keeps values intact
// except for the single framing CRLF that precedes each boundary.
function parseMultipart(buf, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
  if (!match) return {};
  const boundary = Buffer.from(`--${(match[1] || match[2]).trim()}`);
  const fields = {};
  const parts = [];
  let start = 0;
  for (;;) {
    const idx = buf.indexOf(boundary, start);
    if (idx === -1) break;
    parts.push(buf.subarray(start, idx));
    start = idx + boundary.length;
  }
  for (const part of parts) {
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;
    const headers = part.subarray(0, headerEnd).toString('utf8');
    if (/filename=/i.test(headers)) continue; // file part: ignore
    const nameMatch = /name="([^"]+)"/.exec(headers);
    if (!nameMatch) continue;
    let value = part.subarray(headerEnd + 4);
    if (value.length >= 2 && value[value.length - 2] === 13 && value[value.length - 1] === 10) {
      value = value.subarray(0, value.length - 2); // framing CRLF only
    }
    fields[nameMatch[1]] = value.toString('utf8');
  }
  return fields;
}

function clientIp(req) {
  return req.headers['x-maptcha-ip'] || req.socket?.remoteAddress || '';
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
    if (chunks.reduce((n, c) => n + c.length, 0) > 16_384) throw new Error('body too large');
  }
  const buf = Buffer.concat(chunks);
  const type = req.headers['content-type'] || '';
  if (type.includes('multipart/form-data')) return parseMultipart(buf, type);
  const raw = buf.toString('utf8');
  if (type.includes('application/json')) return raw ? JSON.parse(raw) : {};
  return Object.fromEntries(new URLSearchParams(raw));
}

export function createMaptchaHandler(captcha, { purpose = null } = {}) {
  return async (req, res) => {
   const url = new URL(req.url, 'http://localhost');
    if (req.method !== 'POST' || !/\/(challenge|verify)$/.test(url.pathname)) {
      return sendJson(res, 404, { ok: false, reason: 'not_found' });
    }
    try {
      const body = await readBody(req);
      if (url.pathname.endsWith('/challenge')) {
        const result = await captcha.issue({ ip: clientIp(req), type: body.type || 'math', purpose, difficulty: body.difficulty || 'normal' });
        if (!result.ok) return sendJson(res, result.reason === 'rate_limited' ? 429 : 400, { ok: false, reason: result.reason });
        const { ok, ...publicFields } = result;
        return sendJson(res, 200, { ok: true, ...publicFields });
      }
      if (body.maptcha_website) return sendJson(res, 400, { ok: false, reason: 'honeypot' });
      const result = await captcha.verify({
        challengeId: body.maptcha_challenge_id ?? body.challengeId,
        answer: body.maptcha_answer ?? body.answer,
        ip: clientIp(req),
        powNonce: body.maptcha_pow_nonce ?? body.powNonce,
        purpose,
      });
      return sendJson(res, result.ok ? 200 : 400, result);
    } catch {
      return sendJson(res, 500, { ok: false, reason: 'server_error' });
    }
  };
}

// Guard a plain node:http handler: await requireMaptcha(req, captcha) inside your handler.
export async function verifyRequest(req, captcha, { purpose = null } = {}) {
  const body = req._maptchaBody ??= await readBody(req);
  if (body.maptcha_website) return { ok: false, reason: 'honeypot' };
  return captcha.verify({
    challengeId: body.maptcha_challenge_id ?? body.challengeId,
    answer: body.maptcha_answer ?? body.answer,
    ip: clientIp(req),
    powNonce: body.maptcha_pow_nonce ?? body.powNonce,
    purpose,
  });
}

export { powValid };
