// Maptcha browser widget. Vanilla JS, no dependencies.
// Usage: <div data-maptcha data-endpoint="/api/maptcha"></div>
// It fills hidden fields the server route expects:
//   maptcha_challenge_id, maptcha_answer, maptcha_pow_nonce, maptcha_website (honeypot)
// For the no-JS path, server-render templates/form.html instead.

async function solvePow(challengeId, salt, bits) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(challengeId), 'HMAC', false, ['sign']);
  for (let nonce = 0; ; nonce++) {
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${salt}:${nonce}`)));
    let remaining = bits;
    let ok = true;
    for (const byte of sig) {
      if (remaining <= 0) break;
      if (remaining >= 8) { if (byte !== 0) { ok = false; break; } remaining -= 8; }
      else if (byte >> (8 - remaining) !== 0) { ok = false; break; }
    }
    if (ok) return String(nonce);
  }
}

function build(root) {
  root.innerHTML = `
    <div class="maptcha">
      <label class="maptcha-label" for="">${'What is' } <span data-q>…</span></label>
      <input data-a inputmode="numeric" autocomplete="off" required aria-describedby="">
      <button type="button" data-refresh aria-label="New question">New question</button>
      <p data-error role="alert" hidden></p>
      <input data-id type="hidden">
      <input data-pow type="hidden">
      <input name="maptcha_website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" class="maptcha-honeypot">
    </div>`;
  const q = root.querySelector('[data-q]');
  const answer = root.querySelector('[data-a]');
  const idInput = root.querySelector('[data-id]');
  const powInput = root.querySelector('[data-pow]');
  const error = root.querySelector('[data-error]');
  const label = root.querySelector('.maptcha-label');
  answer.id = `maptcha-answer-${Math.random().toString(36).slice(2, 8)}`;
  error.id = `${answer.id}-error`;
  label.htmlFor = answer.id;
  answer.setAttribute('aria-describedby', error.id);

  async function load() {
    error.hidden = true;
    answer.value = '';
    powInput.value = '';
    try {
      const res = await fetch(`${root.dataset.endpoint || '/api/maptcha'}/challenge`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
      });
      if (!res.ok) throw new Error('challenge failed');
      const data = await res.json();
      q.textContent = data.question;
      idInput.value = data.challengeId;
      if (data.pow) powInput.value = await solvePow(data.challengeId, data.pow.salt, data.pow.bits);
    } catch {
      error.textContent = 'Could not load the security question. Use “New question” to retry.';
      error.hidden = false;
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
