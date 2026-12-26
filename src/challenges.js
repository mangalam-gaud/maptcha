// Challenge generators. Each returns { type, prompt, answer, ...public }.
// `answer` is server-only (core.js HMACs it); everything else is safe to send.
import { CODE_CHARSET, renderCodeSvg } from './font.js';

export const CHALLENGE_TYPES = ['math', 'sequence', 'code', 'word', 'shapes'];

const int = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function genMath(rng) {
  const kind = int(rng, 0, 3);
  if (kind === 0) { const a = int(rng, 3, 49), b = int(rng, 3, 49); return { prompt: `${a} + ${b} = ?`, answer: String(a + b) }; }
  if (kind === 1) { const a = int(rng, 10, 99), b = int(rng, 2, a - 1); return { prompt: `${a} − ${b} = ?`, answer: String(a - b) }; }
  if (kind === 2) { const a = int(rng, 3, 15), b = int(rng, 3, 12); return { prompt: `${a} × ${b} = ?`, answer: String(a * b) }; }
  const b = int(rng, 3, 12), ans = int(rng, 3, 15);
  return { prompt: `${b * ans} ÷ ${b} = ?`, answer: String(ans) };
}

export function genSequence(rng) {
  if (rng() < 0.65) {
    const start = int(rng, 1, 20), step = int(rng, 2, 9);
    const seq = [0, 1, 2, 3].map((i) => start + i * step);
    return { prompt: `${seq.join(', ')}, ?`, answer: String(start + 4 * step) };
  }
  const start = int(rng, 1, 5), factor = rng() < 0.5 ? 2 : 3;
  const seq = [0, 1, 2, 3].map((i) => start * factor ** i);
  return { prompt: `${seq.join(', ')}, ?`, answer: String(start * factor ** 4) };
}

export function genCode(rng) {
  const length = 5;
  const code = Array.from({ length }, () => pick(rng, [...CODE_CHARSET])).join('');
  return { prompt: 'Type the characters shown in the image', answer: code, svg: renderCodeSvg(code, rng) };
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

export function shapeSvg(name, color, rng = Math.random) {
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

export function genShapes(rng) {
  const target = pick(rng, SHAPES);
  const others = SHAPES.filter((s) => s !== target);
  const targetCount = int(rng, 2, 4);
  const tiles = [];
  for (let i = 0; i < 9; i++) tiles.push({ shape: pick(rng, others), target: false });
  const spots = shuffle(rng, [0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, targetCount);
  for (const i of spots) tiles[i] = { shape: target, target: true };
  const answer = tiles.map((t, i) => (t.target ? i : -1)).filter((i) => i >= 0).join(',');
  return {
    prompt: `Select all ${target}s`,
    answer,
    tiles: tiles.map((t) => ({ svg: shapeSvg(t.shape, pick(rng, SHAPE_COLORS), rng) })),
  };
}

const GENERATORS = { math: genMath, sequence: genSequence, code: genCode, word: genWord, shapes: genShapes };

/** Generate one challenge by type (default math). Answer stays server-side. */
export function generateChallenge(type = 'math', rng = Math.random) {
  const gen = GENERATORS[type] || genMath;
  const result = gen(rng);
  return { type: GENERATORS[type] ? type : 'math', ...result };
}

/** Canonical form stored/compared per type. */
export function normalizeAnswer(type, answer) {
  const raw = String(answer ?? '');
  if (type === 'code') return raw.trim().toUpperCase().replace(/\s/g, '');
  if (type === 'shapes') {
    const nums = raw.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isInteger(n));
    return [...new Set(nums)].sort((a, b) => a - b).join(',');
  }
  return raw.trim().toLowerCase().replace(/[,\s]/g, '');
}
