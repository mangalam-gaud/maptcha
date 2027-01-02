// Maptcha browser widget. Vanilla JS, no dependencies.
// Usage: <div data-maptcha data-endpoint="/api/maptcha" data-type="code"></div>
// Types: math | sequence | code (SVG image) | word (pick the word) | shapes (image grid)
// Submits named fields: maptcha_challenge_id, maptcha_answer, maptcha_pow_nonce, maptcha_website (honeypot)

async function solvePow(challengeId, salt, bits) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(challengeId), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  for (let nonce = 0; ; nonce++) {
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${salt}:${nonce}`)));
    let remaining = bits, ok = true;
    for (const byte of sig) {
      if (remaining <= 0) break;
      if (remaining >= 8) { if (byte !== 0) { ok = false; break; } remaining -= 8; }
      else { ok = (byte >> (8 - remaining)) === 0; break; } // partial final byte decides
    }
    if (ok) return String(nonce);
  }
}

function build(root) {
  let currentType = root.dataset.type || 'math';
  root.innerHTML = `
    <div class="maptcha" data-type="${currentType}">
      <p class="maptcha-prompt" data-prompt>Loading security question…</p>
      <div data-visual></div>
      <div data-input></div>
      <button type="button" data-refresh>New question</button>
      <button type="button" data-fallback hidden>Use a math question instead</button>
      <p data-error role="alert" hidden></p>
      ${root.dataset.attribution === 'false' ? '' : '<p class="maptcha-brand">Secured by <a href="https://github.com/mangalam-gaud/maptcha" target="_blank" rel="noopener">Maptcha</a></p>'}
      <input name="maptcha_challenge_id" data-id type="hidden">
      <input name="maptcha_pow_nonce" data-pow type="hidden">
      <input name="maptcha_answer" data-answer type="hidden">
      <input name="maptcha_website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" class="maptcha-honeypot">
    </div>`;
  const promptEl = root.querySelector('[data-prompt]');
  const visual = root.querySelector('[data-visual]');
  const inputWrap = root.querySelector('[data-input]');
  const idInput = root.querySelector('[data-id]');
  const powInput = root.querySelector('[data-pow]');
  const answerHidden = root.querySelector('[data-answer]');
  const error = root.querySelector('[data-error]');
  const fallbackBtn = root.querySelector('[data-fallback]');
  fallbackBtn.addEventListener('click', () => { currentType = 'math'; load(); });

  async function load() {
    error.hidden = true;
    visual.innerHTML = '';
    inputWrap.innerHTML = '';
    answerHidden.value = '';
    powInput.value = '';
    idInput.value = '';
    try {
      const res = await fetch(`${root.dataset.endpoint || '/api/maptcha'}/challenge`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: currentType, difficulty: root.dataset.difficulty || 'normal' }),
        credentials: 'same-origin',
      });
      if (!res.ok) throw new Error('challenge failed');
      const data = await res.json();
      promptEl.textContent = data.question || data.prompt || '';
      idInput.value = data.challengeId;
      render(data); // show input immediately; solving PoW must not block the UI
      if (data.pow) {
        try {
          powInput.value = await solvePow(data.challengeId, data.pow.salt, data.pow.bits);
        } catch {
          error.textContent = 'Proof-of-work could not be completed in this browser. Use “New question” to retry.';
          error.hidden = false;
        }
      }
    } catch {
      promptEl.textContent = 'Security question unavailable.';
      error.textContent = 'Could not load the security question. Use “New question” to retry.';
      error.hidden = false;
    }
  }

  function textInput(mode) {
    const id = `maptcha-${Math.random().toString(36).slice(2, 8)}`;
    inputWrap.innerHTML = `<label for="${id}" class="maptcha-sr">Your answer</label>
      <input id="${id}" data-text type="text" inputmode="${mode}" autocomplete="off" autocapitalize="characters" required>`;
    const input = inputWrap.querySelector('[data-text]');
    input.addEventListener('input', () => { answerHidden.value = input.value; });
    input.focus({ preventScroll: true });
  }

  function render(data) {
    // Accessibility fallback: visual-only types always offer a text alternative.
    fallbackBtn.hidden = !['code', 'shapes', 'slider', 'oddone'].includes(data.type);
    if (data.type === 'code' && data.svg) {
      visual.innerHTML = data.svg; // SVG pixels only; answer is not in the DOM text
      textInput('text');
    } else if (data.type === 'word' && data.options) {
      promptEl.textContent = `Select: ${promptEl.textContent}`;
      inputWrap.innerHTML = data.options.map((o) =>
        `<label class="maptcha-option"><input type="radio" name="maptcha-word-pick" value="${o}" required>${o}</label>`).join('');
      inputWrap.querySelectorAll('input').forEach((r) =>
        r.addEventListener('change', () => { answerHidden.value = r.value; }));
    } else if (data.type === 'shapes' && data.tiles) {
      const selected = new Set();
      inputWrap.innerHTML = `<div class="maptcha-grid" role="group" aria-label="${data.prompt || data.question}">${data.tiles.map((t, i) =>
        `<button type="button" data-tile="${i}" aria-pressed="false" aria-label="Image ${i + 1}">${t.svg}</button>`).join('')}</div>`;
      inputWrap.querySelectorAll('[data-tile]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.tile);
          const on = !selected.has(i);
          on ? selected.add(i) : selected.delete(i);
          btn.setAttribute('aria-pressed', String(on));
          btn.classList.toggle('is-selected', on);
          answerHidden.value = [...selected].sort((a, b) => a - b).join(',');
        });
      });
      // keep required-validation off the hidden field for this type
      answerHidden.removeAttribute('required');
      const grid = inputWrap.querySelector('.maptcha-grid');
      if (grid && data.grid) grid.style.gridTemplateColumns = `repeat(${data.grid}, 64px)`;
    } else if (data.type === 'oddone' && data.tiles) {
      inputWrap.innerHTML = `<div class="maptcha-grid" role="group" aria-label="${data.prompt || data.question}" style="grid-template-columns:repeat(${data.grid || 3},64px)">${data.tiles.map((t, i) =>
        `<button type="button" data-tile="${i}" aria-pressed="false" aria-label="Image ${i + 1}">${t.svg}</button>`).join('')}</div>`;
      inputWrap.querySelectorAll('[data-tile]').forEach((btn) => {
        btn.addEventListener('click', () => {
          inputWrap.querySelectorAll('[data-tile]').forEach((b) => { b.setAttribute('aria-pressed', 'false'); b.classList.remove('is-selected'); });
          btn.setAttribute('aria-pressed', 'true');
          btn.classList.add('is-selected');
          answerHidden.value = btn.dataset.tile;
        });
      });
    } else if (data.type === 'slider' && data.slider) {
      visual.innerHTML = `<div class="maptcha-slider">${data.slider.bgSvg}<div class="maptcha-piece" data-piece>${data.slider.pieceSvg}</div></div>`;
      const piece = visual.querySelector('[data-piece]');
      inputWrap.innerHTML = `<label class="maptcha-sr" for="">Drag position</label><input data-range type="range" min="0" max="100" step="1" value="0" aria-label="Position">`;
      const range = inputWrap.querySelector('[data-range]');
      range.addEventListener('input', () => {
        piece.style.left = `${range.value}%`;
        answerHidden.value = range.value;
      });
    } else {
      textInput(data.type === 'sequence' || data.type === 'math' ? 'numeric' : 'text');
    }
  }

  root.querySelector('[data-refresh]').addEventListener('click', load);
  load();
  return { reload: load };
}

export function mountMaptcha(root = document) {
  const widgets = [];
  root.querySelectorAll?.('[data-maptcha]').forEach((el) => widgets.push(build(el)));
  return widgets;
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => mountMaptcha());
}
