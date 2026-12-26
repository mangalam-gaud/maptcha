// Interactive GUI demo — zero dependencies. Run: node examples/demo-server.js
// Open http://localhost:3000, pick a captcha type, solve it, submit the form.
// MAPTCHA_SECRET is taken from the env; if unset, an ephemeral demo secret is
// generated (fine for trying the GUI — never for production).
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createMaptcha } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
import { createMaptchaHandler, verifyRequest } from '../src/node.js';

const secret = process.env.MAPTCHA_SECRET || randomBytes(32).toString('hex');
if (!process.env.MAPTCHA_SECRET) console.log('Demo mode: ephemeral MAPTCHA_SECRET generated.');
const captcha = createMaptcha({ secret, store: createMemoryStore(), powBits: 12 });
const handler = createMaptchaHandler(captcha, { purpose: 'demo-signup' });

const PAGE = `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maptcha GUI demo</title>
<link rel="stylesheet" href="/widget.css">
<style>
 body{font-family:system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem;line-height:1.5}
 .types{display:flex;flex-wrap:wrap;gap:.4rem;margin:1rem 0}
 .types button{font:inherit;padding:.4rem .8rem;border-radius:999px;border:1px solid #334155;background:#fff;cursor:pointer}
 .types button[aria-pressed=true]{background:#1d4ed8;color:#fff;border-color:#1d4ed8}
 form{display:grid;gap:.8rem;border:1px solid #cbd5e1;border-radius:.75rem;padding:1.2rem}
 input[type=email]{font:inherit;padding:.5rem}
 #result{font-weight:600} .ok{color:#15803d} .bad{color:#b91c1c}
</style>
<h1>Maptcha GUI demo</h1>
<p>Pick a type, solve the challenge (wait ~2s — the timing trap), submit.</p>
<div class="types" role="group" aria-label="Captcha type">
 ${['math','sequence','code','word','shapes'].map((t,i)=>`<button type="button" data-type="${t}" aria-pressed="${i===0}">${t}</button>`).join('')}
</div>
<form id="demo">
 <label>Email <input type="email" name="email" required placeholder="you@example.com"></label>
 <div id="slot"></div>
 <button type="submit">Submit (protected route)</button>
 <p id="result" role="status"></p>
</form>
<script type="module">
 import { mountMaptcha } from '/widget.js';
 const slot = document.getElementById('slot');
 let widget;
 function loadType(type){
   slot.innerHTML = '<div data-maptcha data-type="'+type+'" data-endpoint="/api/maptcha"></div>';
   widget = mountMaptcha(slot)[0];
 }
 document.querySelectorAll('[data-type]').forEach(b=>b.addEventListener('click',()=>{
   document.querySelectorAll('[data-type]').forEach(x=>x.setAttribute('aria-pressed', String(x===b)));
   loadType(b.dataset.type);
 }));
 loadType('math');
 document.getElementById('demo').addEventListener('submit', async (e)=>{
   e.preventDefault();
   const out = document.getElementById('result');
   const res = await fetch('/demo-signup', {method:'POST', body:new FormData(e.target)});
   const data = await res.json().catch(()=>({ok:false,reason:'bad response'}));
   out.textContent = data.ok ? 'PASS — captcha verified, signup accepted.' : 'FAIL — '+data.reason+' (fetch a new question and retry)';
   out.className = data.ok ? 'ok' : 'bad';
   widget?.reload(); // challenges are single-use
 });
</script>`;

export const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE);
    }
    if (req.method === 'GET' && (url.pathname === '/widget.js' || url.pathname === '/widget.css')) {
      const file = await readFile(new URL(`../src${url.pathname}`, import.meta.url));
      res.writeHead(200, { 'content-type': url.pathname.endsWith('.js') ? 'text/javascript' : 'text/css' });
      return res.end(file);
    }
    if (url.pathname.startsWith('/api/maptcha/')) return handler(req, res);
    if (req.method === 'POST' && url.pathname === '/demo-signup') {
      const result = await verifyRequest(req, captcha, { purpose: 'demo-signup' });
      res.writeHead(result.ok ? 200 : 400, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(result));
    }
    res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"ok":false,"reason":"not_found"}');
  } catch { res.writeHead(500); res.end('{"ok":false,"reason":"server_error"}'); }
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  server.listen(3000, () => console.log('GUI demo: http://localhost:3000'));
}
