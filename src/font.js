// Compact 5x7 bitmap font (unambiguous charset only: no 0/O, 1/I).
// Rows top-to-bottom, '1' = pixel. Used to render code challenges as SVG
// rects so the answer never appears as machine-readable text.
export const CODE_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const F = {
  A: '01110/10001/10001/11111/10001/10001/10001', B: '11110/10001/10001/11110/10001/10001/11110',
  C: '01110/10001/10000/10000/10000/10001/01110', D: '11100/10010/10001/10001/10001/10010/11100',
  E: '11111/10000/10000/11110/10000/10000/11111', F: '11111/10000/10000/11110/10000/10000/10000',
  G: '01110/10001/10000/10111/10001/10001/01111', H: '10001/10001/11111/10001/10001/10001/10001',
  J: '00111/00010/00010/00010/00010/10010/01100', K: '10001/10010/10100/11000/10100/10010/10001',
  L: '10000/10000/10000/10000/10000/10000/11111', M: '10001/11011/10101/10101/10001/10001/10001',
  N: '10001/11001/10101/10011/10001/10001/10001', P: '11110/10001/10001/11110/10000/10000/10000',
  Q: '01110/10001/10001/10001/10101/10010/01101', R: '11110/10001/10001/11110/10100/10010/10001',
  S: '01111/10000/10000/01110/00001/00001/11110', T: '11111/00100/00100/00100/00100/00100/00100',
  U: '10001/10001/10001/10001/10001/10001/01110', V: '10001/10001/10001/10001/10001/01010/00100',
  W: '10001/10001/10001/10101/10101/10101/01010', X: '10001/01010/00100/00100/00100/01010/10001',
  Y: '10001/10001/01010/00100/00100/00100/00100', Z: '11111/00001/00010/00100/01000/10000/11111',
  2: '01110/10001/00001/00010/00100/01000/11111', 3: '11111/00010/00100/00010/00001/10001/01110',
  4: '00010/00110/01010/10010/11111/00010/00010', 5: '11111/10000/11110/00001/00001/10001/01110',
  6: '00110/01000/10000/11110/10001/10001/01110', 7: '11111/00001/00010/00100/01000/01000/01000',
  8: '01110/10001/10001/01110/10001/10001/01110', 9: '01110/10001/10001/01111/00001/00001/01110',
};

const COLORS = ['#1f2937', '#7f1d1d', '#14532d', '#1e3a8a', '#713f12'];

/** Render a code string as a noisy SVG (answer exists only as pixels).
 *  opts.noise: 'low' | 'normal' | 'high' scales line/dot/strike density and rotation. */
export function renderCodeSvg(code, rng = Math.random, { noise = 'normal' } = {}) {
  const NOISE = {
    low: { lines: 3, dots: 25, fgLines: 1, rot: 10 },
    normal: { lines: 5, dots: 40, fgLines: 2, rot: 16 },
    high: { lines: 9, dots: 90, fgLines: 4, rot: 24 },
  }[noise] || { lines: 5, dots: 40, fgLines: 2, rot: 16 };
  const scale = 6, gap = 10, cellW = 5 * scale, cellH = 7 * scale, pad = 16;
  const width = pad * 2 + code.length * cellW + (code.length - 1) * gap;
  const height = pad * 2 + cellH;
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Security code image">`;
  svg += `<rect width="${width}" height="${height}" fill="#f1f5f9"/>`;
  // noise lines + dots behind glyphs
  for (let i = 0; i < NOISE.lines; i++) {
    const y1 = Math.floor(rng() * height), y2 = Math.floor(rng() * height);
    svg += `<line x1="0" y1="${y1}" x2="${width}" y2="${y2}" stroke="#94a3b8" stroke-width="1.5" opacity="0.7"/>`;
  }
  [...code].forEach((ch, i) => {
    const rows = F[ch].split('/');
    const x0 = pad + i * (cellW + gap);
    const y0 = pad + Math.floor((rng() - 0.5) * 8);
    const rot = (rng() - 0.5) * NOISE.rot;
    const color = pick(COLORS);
    const gs = pick([5, 6, 6, 6]); // per-glyph scale jitter: no identical template per glyph
    svg += `<g transform="rotate(${rot.toFixed(1)} ${x0 + cellW / 2} ${y0 + cellH / 2})" fill="${color}">`;
    rows.forEach((row, y) => {
      [...row].forEach((bit, x) => {
        if (bit === '1') svg += `<rect x="${x0 + x * gs}" y="${y0 + y * gs}" width="${gs - 1}" height="${gs - 1}"/>`;
      });
    });
    svg += '</g>';
  });
  for (let i = 0; i < NOISE.dots; i++) {
    svg += `<circle cx="${Math.floor(rng() * width)}" cy="${Math.floor(rng() * height)}" r="1.5" fill="#64748b" opacity="0.6"/>`;
  }
  // Foreground strikes over glyphs (drawn after, so OCR must separate them).
  for (let i = 0; i < NOISE.fgLines; i++) {
    const y1 = Math.floor(rng() * height), y2 = Math.floor(rng() * height);
    svg += `<line x1="0" y1="${y1}" x2="${width}" y2="${y2}" stroke="#475569" stroke-width="1.2" opacity="0.5"/>`;
  }
  return svg + '</svg>';
}
