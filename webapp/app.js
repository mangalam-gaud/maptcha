// Maptcha site: playground simulation (frontend only) + tabs + copy buttons.
// The real product verifies server-side — see Quick start / GitHub.
'use strict';
(function () {
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(([, v]) => v);

const WORD_SETS = [
  { clue: 'A fruit often said to keep the doctor away', answer: 'APPLE', options: ['APPLE', 'BANANA', 'ORANGE', 'GRAPE', 'PEACH', 'PLUM'] },
  { clue: 'The planet closest to the Sun', answer: 'MERCURY', options: ['MERCURY', 'VENUS', 'MARS', 'JUPITER', 'SATURN', 'NEPTUNE'] },
  { clue: 'The chemical symbol for gold', answer: 'AU', options: ['AU', 'AG', 'FE', 'CU', 'ZN', 'PB'] },
  { clue: 'The currency of Japan', answer: 'YEN', options: ['YEN', 'WON', 'YUAN', 'RUPEE', 'FRANC', 'PESO'] },
];
const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond'];
const SHAPE_PATHS = {
  circle: '<circle cx="32" cy="32" r="22"/>',
  square: '<rect x="12" y="12" width="40" height="40" rx="4"/>',
  triangle: '<path d="M32 8 L58 54 L6 54 Z"/>',
  star: '<path d="M32 6 L39 24 L58 24 L42 36 L48 55 L32 43 L16 55 L22 36 L6 24 L25 24 Z"/>',
  heart: '<path d="M32 54 C10 36 6 22 16 13 C24 6 32 12 32 20 C32 12 40 6 48 13 C58 22 54 36 32 54 Z"/>',
  diamond: '<path d="M32 6 L56 32 L32 58 L8 32 Z"/>',
};
const SHAPE_COLORS = ['#B3261E', '#1D4ED8', '#15803D', '#B45309', '#6D28D9', '#0F766E'];
const shapeSvg = (name, color) =>
  `<svg viewBox="0 0 64 64" width="56" height="56" fill="${color}" aria-hidden="true">${SHAPE_PATHS[name]}</svg>`;

let currentType = 'math';
let answer = '';
let shapeAnswer = '';
let sliderTolTarget = 0;
let startedAt = Date.now();
let timerId = null;

const promptEl = $('#play-prompt'), visualEl = $('#play-visual'), inputEl = $('#play-input');
const resultEl = $('#play-result'), timerEl = $('#play-timer');

function startTimer() {
  clearInterval(timerId);
  startedAt = Date.now();
  timerId = setInterval(() => { timerEl.textContent = ((Date.now() - startedAt) / 1000).toFixed(1) + 's'; }, 100);
}
function textField() {
  inputEl.innerHTML = '<label class="skip" for="play-answer">Your answer</label>' +
    '<input id="play-answer" type="text" autocomplete="off" autocapitalize="characters" required>';
  $('#play-answer').focus({ preventScroll: true });
}
function drawCode(code) {
  const c = document.createElement('canvas');
  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', 'Security code image. If you cannot read it, pick the Math tab instead.');
  c.width = 280; c.height = 90;
  const ctx = c.getContext('2d');
  if (!ctx) { visualEl.appendChild(c); return; }
  ctx.fillStyle = '#F8FAF8'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#94A3B8'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(0, rnd(0, 90)); ctx.lineTo(280, rnd(0, 90)); ctx.stroke(); }
  ctx.font = 'bold 40px ui-monospace, monospace'; ctx.textBaseline = 'middle';
  [...code].forEach((ch, i) => {
    ctx.save();
    ctx.fillStyle = pick(['#1F2937', '#7F1D1D', '#14532D', '#1E3A8A']);
    ctx.translate(35 + i * 52, 45 + rnd(-6, 6));
    ctx.rotate((rnd(-14, 14) * Math.PI) / 180);
    ctx.fillText(ch, -12, 0);
    ctx.restore();
  });
  for (let i = 0; i < 50; i++) { ctx.fillStyle = '#64748B'; ctx.fillRect(rnd(0, 280), rnd(0, 90), 2, 2); }
  visualEl.appendChild(c);
}

function newChallenge(type = currentType) {
  currentType = type;
  $$('[data-type]').forEach((b) => {
    const on = b.dataset.type === type;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  const panel = $('#play-panel');
  if (panel) panel.setAttribute('aria-labelledby', `tab-${type}`);
  visualEl.innerHTML = ''; inputEl.innerHTML = '';
  resultEl.textContent = ''; resultEl.className = 'play-result';
  if (type === 'math') {
    const a = rnd(3, 49), b = rnd(3, 49), op = pick(['+', '×', '−']);
    answer = String(op === '+' ? a + b : op === '×' ? a * b : a - b);
    promptEl.textContent = `What is ${a} ${op} ${b} = ?`;
    textField();
  } else if (type === 'sequence') {
    const start = rnd(1, 20), step = rnd(2, 9);
    const seq = [0, 1, 2, 3].map((i) => start + i * step);
    answer = String(start + 4 * step);
    promptEl.textContent = `Next number: ${seq.join(', ')}, ?`;
    textField();
  } else if (type === 'code') {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    answer = Array.from({ length: 5 }, () => pick([...chars])).join('');
    promptEl.textContent = 'Type the characters in the image';
    drawCode(answer);
    textField();
  } else if (type === 'word') {
    const set = pick(WORD_SETS);
    answer = set.answer;
    promptEl.textContent = `Select: ${set.clue}`;
    inputEl.innerHTML = shuffle(set.options).map((o) =>
      `<label class="wp-option"><input type="radio" name="word-pick" value="${o}" required>${o}</label>`).join('');
  } else if (type === 'shapes') {
    const target = pick(SHAPES);
    const others = SHAPES.filter((s) => s !== target);
    const tiles = Array.from({ length: 9 }, () => ({ shape: pick(others), target: false }));
    shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, rnd(2, 4)).forEach((i) => { tiles[i] = { shape: target, target: true }; });
    answer = tiles.map((t, i) => (t.target ? i : -1)).filter((i) => i >= 0).join(',');
    promptEl.textContent = `Select all ${target}s`;
    const selected = new Set();
    inputEl.innerHTML = '<div class="shape-grid" role="group" aria-label="' + promptEl.textContent + '">' +
      tiles.map((t, i) => `<button type="button" data-tile="${i}" aria-pressed="false" aria-label="Image ${i + 1}">${shapeSvg(t.shape, pick(SHAPE_COLORS))}</button>`).join('') + '</div>';
    $$('[data-tile]', inputEl).forEach((btn) => btn.addEventListener('click', () => {
      const i = Number(btn.dataset.tile);
      selected.has(i) ? selected.delete(i) : selected.add(i);
      btn.setAttribute('aria-pressed', String(selected.has(i)));
      shapeAnswer = [...selected].sort((a, b) => a - b).join(',');
    }));
    shapeAnswer = '';
  } else if (type === 'oddone') {
    const shape = pick(SHAPES);
    const base = pick(SHAPE_COLORS);
    const oddColor = pick(SHAPE_COLORS.filter((c) => c !== base));
    const odd = rnd(0, 8);
    answer = String(odd);
    promptEl.textContent = 'Select the tile that is different';
    inputEl.innerHTML = '<div class="shape-grid" role="group" aria-label="Select the tile that is different">' +
      Array.from({ length: 9 }, (_, i) => `<button type="button" data-tile="${i}" aria-pressed="false" aria-label="Image ${i + 1}">${shapeSvg(shape, i === odd ? oddColor : base)}</button>`).join('') + '</div>';
    $$('[data-tile]', inputEl).forEach((btn) => btn.addEventListener('click', () => {
      $$('[data-tile]', inputEl).forEach((b) => { b.setAttribute('aria-pressed', 'false'); b.classList.remove('is-selected'); });
      btn.setAttribute('aria-pressed', 'true');
      btn.classList.add('is-selected');
      shapeAnswer = btn.dataset.tile;
    }));
    shapeAnswer = '';
  } else if (type === 'slider') {
    const target = rnd(35, 80);
    answer = String(target);
    promptEl.textContent = 'Drag the piece into the dashed frame';
    const x = Math.round((target / 100) * 356);
    visualEl.innerHTML = `<div class="maptcha-slider" style="position:relative;width:min(400px,100%)">` +
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 180" width="400" height="180" aria-hidden="true" style="display:block;width:100%;height:auto"><rect width="400" height="180" fill="#e0f2fe"/><circle cx="330" cy="38" r="22" fill="#facc15"/><path d="M0 180 L0 120 Q100 70 200 115 T400 105 L400 180 Z" fill="#86efac"/><rect x="${x}" y="52" width="44" height="76" rx="8" fill="none" stroke="#0f172a" stroke-width="3" stroke-dasharray="7 6"/></svg>` +
      `<div data-piece style="position:absolute;top:50%;left:0;width:11%;transform:translateY(-50%);pointer-events:none">${shapeSvg(pick(SHAPES), pick(SHAPE_COLORS))}</div></div>`;
    const piece = visualEl.querySelector('[data-piece]');
    inputEl.innerHTML = '<input id="play-answer" type="range" min="0" max="100" step="1" value="0" aria-label="Position" style="width:min(400px,90vw);accent-color:#2563eb">';
    const range = inputEl.querySelector('#play-answer');
    range.addEventListener('input', () => { piece.style.left = `${range.value}%`; });
    sliderTolTarget = target;
  }
  startTimer();
}

function givenAnswer() {
  if (currentType === 'word') return $('input[name="word-pick"]:checked', inputEl)?.value || '';
  if (currentType === 'shapes' || currentType === 'oddone') return shapeAnswer;
  return ($('#play-answer')?.value || '').trim();
}

$('#play-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const elapsed = Date.now() - startedAt;
  if ((currentType === 'shapes' || currentType === 'oddone') && !shapeAnswer) {
    resultEl.textContent = 'Select at least one image, then verify.';
    resultEl.className = 'play-result bad';
    return;
  }
  const given = givenAnswer();
  const norm = (s) => (currentType === 'code' ? String(s).toUpperCase().replace(/\s/g, '') : String(s).trim().toLowerCase().replace(/[,\s]/g, ''));
  const ok = currentType === 'slider'
    ? given !== '' && Math.abs(Number(given) - sliderTolTarget) <= 4
    : currentType === 'shapes'
      ? given === answer
      : given !== '' && norm(given) === norm(answer);
  // newChallenge() clears the result area, so set the message AFTER issuing.
  if (!ok) {
    newChallenge();
    resultEl.textContent = 'Not quite — that challenge is consumed. A new one is ready above.';
    resultEl.className = 'play-result bad';
    return;
  }
  if (elapsed < 2000) {
    newChallenge();
    resultEl.textContent = 'Correct answer, but too fast — a human needs ~2s (the real server rejects this). New challenge issued.';
    resultEl.className = 'play-result bad';
    return;
  }
  resultEl.textContent = `Verified in ${((elapsed) / 1000).toFixed(1)}s. In production this check happens on your server.`;
  resultEl.className = 'play-result ok';
  clearInterval(timerId);
});
$('#play-new').addEventListener('click', () => newChallenge());
$$('[data-type]').forEach((b) => b.addEventListener('click', () => newChallenge(b.dataset.type)));
newChallenge('math');

// Stack tabs (Node / Python quickstart)
$$('[data-stack]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-stack]').forEach((x) => { x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
  $('#pane-node').hidden = b.dataset.stack !== 'node';
  $('#pane-python').hidden = b.dataset.stack !== 'python';
}));

// Tablist keyboard pattern (arrows/Home/End) for both tab groups.
$$('[role="tablist"]').forEach((list) => {
  list.addEventListener('keydown', (e) => {
    const tabs = $$('[role="tab"]', list);
    const i = tabs.indexOf(document.activeElement);
    if (i === -1) return;
    let j = null;
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = tabs.length - 1;
    if (j === null) return;
    e.preventDefault();
    tabs[j].focus();
    tabs[j].click();
  });
});

// --- TOTP 2FA demo (browser simulation; real secrets live server-side) ---
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32encode(bytes) {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) { value = (value << 8) | b; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function b32decode(str) {
  let bits = 0, value = 0; const bytes = [];
  for (const ch of str.toUpperCase().replace(/[\s-]/g, '')) {
    value = (value << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return new Uint8Array(bytes);
}
async function hotp(secretBytes, counter) {
  const msg = new DataView(new ArrayBuffer(8));
  msg.setUint32(0, Math.floor(counter / 2 ** 32)); msg.setUint32(4, counter >>> 0);
  const key = await crypto.subtle.importKey('raw', secretBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg.buffer));
  const o = digest[digest.length - 1] & 0x0f;
  const bin = ((digest[o] & 0x7f) << 24) | ((digest[o + 1] & 0xff) << 16) | ((digest[o + 2] & 0xff) << 8) | (digest[o + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, '0');
}
let totpSecretB32 = '', totpLastStep = -1;
async function totpTick() {
  if (!totpSecretB32 || !crypto?.subtle) return;
  const now = Math.floor(Date.now() / 1000);
  const step = Math.floor(now / 30);
  $('#totp-now').textContent = await hotp(b32decode(totpSecretB32), step);
  $('#totp-countdown').textContent = `refreshes in ${30 - (now % 30)}s`;
}
function totpNewSecret() {
  totpLastStep = -1;
  totpSecretB32 = b32encode(crypto.getRandomValues(new Uint8Array(20)));
  $('#totp-secret').textContent = totpSecretB32.replace(/(.{4})/g, '$1 ').trim();
  $('#totp-result').textContent = ''; $('#totp-result').className = 'play-result';
  $('#totp-input').value = '';
  totpTick();
}
$('#totp-new')?.addEventListener('click', totpNewSecret);
$('#totp-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('#totp-result');
  if (!crypto?.subtle) {
    out.textContent = 'WebCrypto is unavailable in this browser context (needs HTTPS or localhost). The code above is still live.';
    out.className = 'play-result bad';
    return;
  }
  const given = $('#totp-input').value.replace(/\s/g, '');
  const secretBytes = b32decode(totpSecretB32);
  const step = Math.floor(Date.now() / 1000 / 30);
  for (const s of [step - 1, step, step + 1]) {
    if (s >= 0 && (await hotp(secretBytes, s)) === given) {
      if (s <= totpLastStep) { out.textContent = 'That code was already used (replay blocked). Wait for a new code.'; out.className = 'play-result bad'; return; }
      totpLastStep = s;
      out.textContent = 'Verified — on a real server this step is stored on your account so the code can never be reused.';
      out.className = 'play-result ok';
      return;
    }
  }
  out.textContent = 'Wrong code. Check the 6 digits and try again (real servers rate-limit this).';
  out.className = 'play-result bad';
});
if ($('#totp-secret')) { totpNewSecret(); setInterval(totpTick, 1000); }

// PWA: register the service worker (HTTPS or localhost only; silent otherwise).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// Copy buttons
$$('[data-copy]').forEach((btn) => btn.addEventListener('click', async () => {
  const target = document.getElementById(btn.dataset.copy);
  const text = target.textContent.trim();
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    // Clipboard API unavailable (non-secure context): select the text so the
    // user can copy it manually, and say so honestly if even that fails.
    try {
      const range = document.createRange();
      range.selectNodeContents(target);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      btn.textContent = document.execCommand?.('copy') ? 'Copied' : 'Selected — press Ctrl+C';
    } catch { btn.textContent = 'Copy manually'; }
  }
  setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
}));
})();
