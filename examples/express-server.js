// Minimal Express example. Run: npm i express && MAPTCHA_SECRET=… node examples/express-server.js
import express from 'express';
import { fileURLToPath } from 'node:url';
import { createMaptcha } from '../src/core.js';
import { createMemoryStore } from '../src/store-memory.js';
import { maptchaRoutes, requireMaptcha } from '../src/express.js';

const captcha = createMaptcha({ store: createMemoryStore(), powBits: 12 });
const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use('/api/maptcha', maptchaRoutes(captcha, { purpose: 'signup' }));
app.use('/static', express.static(fileURLToPath(new URL('../src', import.meta.url))));

const TYPES = ['math', 'sequence', 'code', 'word', 'shapes'];
app.get('/', (req, res) => {
  const type = TYPES.includes(req.query.type) ? req.query.type : 'math';
  res.type('html').send(`<!doctype html>
<link rel="stylesheet" href="/static/widget.css">
<p>Try a type: ${TYPES.map((t) => `<a href="/?type=${t}">${t}</a>`).join(' · ')}</p>
<form method="post" action="/signup">
  <input name="email" type="email" required placeholder="you@example.com">
  <div data-maptcha data-type="${type}" data-endpoint="/api/maptcha"></div>
  <button>Sign up</button>
</form>
<script type="module" src="/static/widget.js"></script>`);
});

app.post('/signup', requireMaptcha(captcha, { purpose: 'signup' }), (req, res) => {
  res.json({ ok: true, email: req.body.email });
});

app.listen(3000, () => console.log('http://localhost:3000'));
