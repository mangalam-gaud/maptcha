// Challenge generators. Each returns { type, prompt, answer, ...public }.
// `answer` is server-only (core.js HMACs it); everything else is safe to send.
import { CODE_CHARSET, renderCodeSvg } from './font.js';

export const CHALLENGE_TYPES = ['math', 'sequence', 'code', 'word', 'shapes', 'slider', 'oddone'];
export const DIFFICULTIES = ['low', 'normal', 'high'];

const int = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function genMath(rng, difficulty = 'normal') {
  const R = difficulty === 'high' ? [12, 99] : difficulty === 'low' ? [2, 19] : [3, 49];
  const kind = int(rng, 0, 3);
  if (kind === 0) { const a = int(rng, R[0], R[1]), b = int(rng, R[0], R[1]); return { prompt: `${a} + ${b} = ?`, answer: String(a + b) }; }
  if (kind === 1) { const a = int(rng, 20, difficulty === 'high' ? 999 : 99), b = int(rng, 2, a - 1); return { prompt: `${a} − ${b} = ?`, answer: String(a - b) }; }
  if (kind === 2) { const a = int(rng, 3, difficulty === 'high' ? 99 : 15), b = int(rng, 3, difficulty === 'high' ? 19 : 12); return { prompt: `${a} × ${b} = ?`, answer: String(a * b) }; }
  const b = int(rng, 3, difficulty === 'high' ? 19 : 12), ans = int(rng, 3, difficulty === 'high' ? 49 : 15);
  return { prompt: `${b * ans} ÷ ${b} = ?`, answer: String(ans) };
}

export function genSequence(rng, difficulty = 'normal') {
  const roll = rng();
  if (difficulty === 'high' && roll < 0.4) {
    // Quadratic: constant second difference.
    const a = int(rng, 1, 3), b = int(rng, 1, 9), c = int(rng, 1, 9);
    const f = (n) => a * n * n + b * n + c;
    const seq = [0, 1, 2, 3].map(f);
    return { prompt: `${seq.join(', ')}, ?`, answer: String(f(4)) };
  }
  if (roll < 0.65) {
    const start = int(rng, 1, 20), step = int(rng, 2, difficulty === 'high' ? 19 : 9);
    const seq = [0, 1, 2, 3].map((i) => start + i * step);
    return { prompt: `${seq.join(', ')}, ?`, answer: String(start + 4 * step) };
  }
  const start = int(rng, 1, 5), factor = rng() < 0.5 ? 2 : 3;
  const seq = [0, 1, 2, 3].map((i) => start * factor ** i);
  return { prompt: `${seq.join(', ')}, ?`, answer: String(start * factor ** 4) };
}

export function genCode(rng, difficulty = 'normal') {
  const length = difficulty === 'high' ? 6 : difficulty === 'low' ? 4 : 5;
  const code = Array.from({ length }, () => pick(rng, [...CODE_CHARSET])).join('');
  return { prompt: 'Type the characters shown in the image', answer: code, svg: renderCodeSvg(code, rng, { noise: difficulty }) };
}

export const WORD_SETS = [
  { clue: 'A fruit often said to keep the doctor away', answer: 'APPLE', options: ['APPLE', 'BANANA', 'ORANGE', 'GRAPE', 'PEACH', 'PLUM'] },
  { clue: 'The planet closest to the Sun', answer: 'MERCURY', options: ['MERCURY', 'VENUS', 'MARS', 'JUPITER', 'SATURN', 'NEPTUNE'] },
  { clue: 'A vehicle with two wheels and pedals', answer: 'BICYCLE', options: ['BICYCLE', 'TRICYCLE', 'MOTORBIKE', 'SCOOTER', 'TRACTOR', 'TRAIN'] },
  { clue: 'The chemical symbol for gold', answer: 'AU', options: ['AU', 'AG', 'FE', 'CU', 'ZN', 'PB'] },
  { clue: 'A large flightless bird that swims', answer: 'PENGUIN', options: ['PENGUIN', 'OSTRICH', 'EAGLE', 'SEAGULL', 'OWL', 'DUCK'] },
  { clue: 'The currency of Japan', answer: 'YEN', options: ['YEN', 'WON', 'YUAN', 'RUPEE', 'FRANC', 'PESO'] },
  { clue: 'A shape with three sides', answer: 'TRIANGLE', options: ['TRIANGLE', 'SQUARE', 'PENTAGON', 'HEXAGON', 'OVAL', 'CIRCLE'] },
  { clue: 'Water in its solid form', answer: 'ICE', options: ['ICE', 'STEAM', 'SNOW', 'HAIL', 'FROST', 'MIST'] },
  { clue: 'The largest planet in the Solar System', answer: 'JUPITER', options: ['JUPITER', 'SATURN', 'NEPTUNE', 'URANUS', 'EARTH', 'MARS'] },
  { clue: 'The gas humans need to breathe', answer: 'OXYGEN', options: ['OXYGEN', 'HYDROGEN', 'CARBON', 'HELIUM', 'NITROGEN', 'ARGON'] },
  { clue: 'A musical instrument with black and white keys', answer: 'PIANO', options: ['PIANO', 'GUITAR', 'VIOLIN', 'FLUTE', 'DRUM', 'CELLO'] },
  { clue: 'The organ that pumps blood through the body', answer: 'HEART', options: ['HEART', 'LIVER', 'LUNG', 'KIDNEY', 'BRAIN', 'SPLEEN'] },
  { clue: 'A unit for measuring time, shorter than a minute', answer: 'SECOND', options: ['SECOND', 'MINUTE', 'HOUR', 'WEEK', 'MONTH', 'YEAR'] },
  { clue: 'The metal in electrical wires, symbol Cu', answer: 'COPPER', options: ['COPPER', 'IRON', 'STEEL', 'ALUMINIUM', 'SILVER', 'TIN'] },
  { clue: 'A baby frog', answer: 'TADPOLE', options: ['TADPOLE', 'LARVA', 'PUPA', 'CUB', 'CALF', 'CHICK'] },
  { clue: 'Frozen water falling as flakes', answer: 'SNOW', options: ['SNOW', 'RAIN', 'HAIL', 'SLEET', 'DEW', 'FOG'] },
];

export function genWord(rng) {
  const set = pick(rng, WORD_SETS);
  return { prompt: set.clue, answer: set.answer, options: shuffle(rng, set.options) };
}

export const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'diamond'];
const SHAPE_COLORS = ['#b91c1c', '#1d4ed8', '#15803d', '#b45309', '#6d28d9', '#0f766e'];
const PATHS = {
  circle: '<circle cx="32" cy="32" r="22"/>',
  square: '<rect x="12" y="12" width="40" height="40" rx="4"/>',
  triangle: '<path d="M32 8 L58 54 L6 54 Z"/>',
  star: '<path d="M32 6 L39 24 L58 24 L42 36 L48 55 L32 43 L16 55 L22 36 L6 24 L25 24 Z"/>',
  heart: '<path d="M32 54 C10 36 6 22 16 13 C24 6 32 12 32 20 C32 12 40 6 48 13 C58 22 54 36 32 54 Z"/>',
  diamond: '<path d="M32 6 L56 32 L32 58 L8 32 Z"/>',
};

export function shapeSvg(name, color, rng = Math.random, { plain = false } = {}) {
  if (plain) {
    const bodies = {
      circle: '<ellipse cx="32" cy="32" rx="22" ry="22"/>',
      square: '<rect x="12" y="12" width="40" height="40" rx="4"/>',
      triangle: '<polygon points="32,8 58,54 6,54"/>',
      diamond: '<polygon points="32,6 56,32 32,58 8,32"/>',
      star: '<polygon points="32,8 39,25 57,25 43,36 48,54 32,43 16,54 21,36 7,25 25,25"/>',
      heart: PATHS.heart,
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="56" height="56" fill="${color}" aria-hidden="true">${bodies[name] || PATHS[name]}</svg>`;
  }
  // Per-tile jitter (rotation, scale, vertex noise) so no two tiles share an
  // identical path string. Note: rasterised shapes remain vision-classifiable —
  // this raises bot-fingerprinting cost, it does not make shapes un-solvable.
  const rot = ((rng() - 0.5) * 40).toFixed(1);
  const scale = (0.85 + rng() * 0.3).toFixed(2);
  const j = (v) => (v + (rng() - 0.5) * 5).toFixed(1);
  let body;
  if (name === 'circle') body = `<ellipse cx="32" cy="32" rx="${j(22)}" ry="${j(22)}"/>`;
  else if (name === 'square') body = `<polygon points="${j(12)},${j(12)} ${j(52)},${j(12)} ${j(52)},${j(52)} ${j(12)},${j(52)}"/>`;
  else if (name === 'triangle') body = `<polygon points="${j(32)},${j(8)} ${j(58)},${j(54)} ${j(6)},${j(54)}"/>`;
  else if (name === 'diamond') body = `<polygon points="${j(32)},${j(6)} ${j(56)},${j(32)} ${j(32)},${j(58)} ${j(8)},${j(32)}"/>`;
  else if (name === 'star') {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 24 : 10;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push(`${j(32 + r * Math.cos(a))},${j(32 + r * Math.sin(a))}`);
    }
    body = `<polygon points="${pts.join(' ')}"/>`;
  } else body = PATHS[name];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="56" height="56" fill="${color}" aria-hidden="true"><g transform="rotate(${rot} 32 32) scale(${scale}) translate(${((1 - scale) * 32 / scale + (rng() - 0.5) * 4).toFixed(1)} ${(1 - scale) * 32 / scale})">${body}</g></svg>`;
}

export function genShapes(rng, difficulty = 'normal') {
  const grid = difficulty === 'high' ? 4 : 3;
  const total = grid * grid;
  const target = pick(rng, SHAPES);
  const others = SHAPES.filter((s) => s !== target);
  const targetCount = difficulty === 'high' ? int(rng, 4, 6) : difficulty === 'low' ? int(rng, 2, 3) : int(rng, 2, 4);
  const tiles = [];
  for (let i = 0; i < total; i++) tiles.push({ shape: pick(rng, others), target: false });
  const spots = shuffle(rng, Array.from({ length: total }, (_, i) => i)).slice(0, targetCount);
  for (const i of spots) tiles[i] = { shape: target, target: true };
  const answer = tiles.map((t, i) => (t.target ? i : -1)).filter((i) => i >= 0).join(',');
  return {
    prompt: `Select all ${target}s`,
    answer,
    grid,
    tiles: tiles.map((t) => ({ svg: shapeSvg(t.shape, pick(rng, SHAPE_COLORS), rng) })),
  };
}

export function genSlider(rng, difficulty = 'normal') {
  const target = int(rng, 35, 80); // percent position of the frame
  const tolerance = difficulty === 'high' ? 2 : difficulty === 'low' ? 8 : 4;
  const piece = pick(rng, SHAPES);
  const color = pick(rng, SHAPE_COLORS);
  const x = Math.round((target / 100) * 356); // frame left edge in 400-wide scene
  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 180" width="400" height="180" aria-hidden="true">`
    + `<rect width="400" height="180" fill="#e0f2fe"/>`
    + `<circle cx="330" cy="38" r="22" fill="#facc15"/>`
    + `<path d="M0 180 L0 120 Q100 70 200 115 T400 105 L400 180 Z" fill="#86efac"/>`
    + `<rect x="${x}" y="52" width="44" height="76" rx="8" fill="none" stroke="#0f172a" stroke-width="3" stroke-dasharray="7 6"/></svg>`;
  return {
    prompt: 'Drag the piece into the dashed frame',
    answer: String(target),
    // NOTE: tolerance is intentionally NOT in this public object. It stays in
    // the server record (core.js derives it from difficulty) so clients cannot
    // tune guesses to the acceptance window.
    slider: { startPct: 0, bgSvg, pieceSvg: shapeSvg(piece, color, rng, { plain: true }) },
  };
}

export function genOddOne(rng, difficulty = 'normal') {
  const grid = difficulty === 'high' ? 4 : 3;
  const total = grid * grid;
  const shape = pick(rng, SHAPES);
  const baseColor = pick(rng, SHAPE_COLORS);
  const oddColor = pick(rng, SHAPE_COLORS.filter((c) => c !== baseColor));
  const oddIndex = int(rng, 0, total - 1);
  const tiles = Array.from({ length: total }, (_, i) => ({
    svg: shapeSvg(shape, i === oddIndex ? oddColor : baseColor, rng, { plain: true }),
  }));
  return { prompt: 'Select the tile that is different', answer: String(oddIndex), grid, tiles };
}

const GENERATORS = { math: genMath, sequence: genSequence, code: genCode, word: genWord, shapes: genShapes, slider: genSlider, oddone: genOddOne };

/** Generate one challenge by type (default math) and difficulty. Answer stays server-side. */
export function generateChallenge(type = 'math', rng = Math.random, difficulty = 'normal') {
  const gen = GENERATORS[type] || genMath;
  const result = gen(rng, difficulty);
  return { type: GENERATORS[type] ? type : 'math', difficulty, ...result };
}

/** Canonical form stored/compared per type. */
export function normalizeAnswer(type, answer) {
  const raw = String(answer ?? '');
  if (type === 'slider') {
    const n = parseInt(raw.trim(), 10);
    return Number.isInteger(n) ? String(Math.min(100, Math.max(0, n))) : '';
  }
  if (type === 'code') return raw.trim().toUpperCase().replace(/\s/g, '');
  if (type === 'shapes') {
    const nums = raw.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isInteger(n));
    return [...new Set(nums)].sort((a, b) => a - b).join(',');
  }
  return raw.trim().toLowerCase().replace(/[,\s]/g, '');
}
