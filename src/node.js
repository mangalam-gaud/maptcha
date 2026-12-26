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

// Minimal multipart parser for text fields (what browsers send for FormData
// without file uploads). File parts are ignored by design: maptcha fields are text.
function parseMultipart(raw, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/.exec(contentType);
  if (!match) return {};
  const boundary = `--${match[1] || match[2]}`;
  const fields = {};
  for (const part of raw.split(boundary)) {
    const nameMatch = /name="([^"]+)"/.exec(part);
    if (!nameMatch) continue;
    const splitAt = part.indexOf('\r\n\r\n');
    if (splitAt === -1) continue;
    // Strip trailing CRLF that precedes the next boundary.
    fields[nameMatch[1]] = part.slice(splitAt + 4).replace(/\r?\n$/, '');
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
  const raw = Buffer.concat(chunks).toString('utf8');
  const type = req.headers['content-type'] || '';
  if (type.includes('application/json')) return raw ? JSON.parse(raw) : {};
  if (type.includes('multipart/form-data')) return parseMultipart(raw, type);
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
        const result = await captcha.issue({ ip: clientIp(req), type: body.type || 'math', purpose });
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
