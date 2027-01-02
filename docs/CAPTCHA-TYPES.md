# Captcha types

All types share the same server-side machinery (HMAC-stored answer, expiry,
single-use, rate limits, honeypot, timing trap, optional proof-of-work).
Only the question the human answers differs. Pick per surface; restrict with
`allowedTypes` / `allowed_types` so attackers cannot downgrade to the weakest.

Every type accepts a **difficulty tier** (`difficulty: 'low' | 'normal' | 'high'`,
JS `issue({ difficulty })` / Python `issue(difficulty=...)`, widget
`data-difficulty`): bigger operands and quadratic sequences for math/sequence,
longer codes (4/5/6 chars) with heavier SVG noise for `code`, 4×4 grids with
more targets for `shapes`, tighter tolerance for `slider`. Invalid difficulty
→ `invalid_difficulty`. Independently, **adaptive proof-of-work** escalates
the PoW bits a failing IP must solve on its *next* challenges (+1 bit per
failure in a 10-minute window, capped at base+8, reset on success) — see
`docs/SECURITY.md`.

| Type | Human task | Needs JS? | Strength vs bots | Accessibility notes |
|---|---|---|---|---|
| `math` | "17 + 25 = ?" | No | Stops naive bots; trivial for LLMs/scripts that parse the question | Excellent — plain text input |
| `sequence` | "3, 7, 11, 15, ?" (high: quadratic) | No | Same class as math, slightly less pattern-matched | Excellent |
| `code` | Type the 4–6 characters in a noisy SVG image | No (server-rendered SVG) | Answer exists only as pixels (bitmap glyphs + noise lines/dots); needs OCR, not DOM scraping | Widget's "Use a math question instead" fallback covers screen-reader/low-vision users |
| `word` | "Select: the planet closest to the Sun" → MERCURY | JS widget (or radio inputs server-rendered) | Semantic — LLM-solvable, human-trivial | Good — radio group with visible labels |
| `shapes` | "Select all circles" in a 3×3 (high: 4×4) SVG grid | Yes (widget buttons) | Needs vision; tiles are inline SVG in the repo (`assets/icons/`) | Buttons with `aria-pressed`; widget offers math fallback |
| `slider` | Drag the piece into the dashed frame (server tolerance ±2/4/8) | Yes | Interaction + position accuracy; target never sent to client | Range input is keyboard-operable; widget offers math fallback |
| `oddone` | "Select the tile that is different" (3×3, high: 4×4) | Yes | Attention/vision check; plain (unjittered) tiles so the difference is content, not artifacts | Single-select buttons; widget offers math fallback |

## Choosing

- **Default (forms, comments):** `math` or `sequence`. Zero friction, no-JS capable.
- **Login / signup / password reset:** `code` + proof-of-work (14 bits) + rate limits.
- **Prefer no images / low-bandwidth:** `math`/`sequence`/`word`.
- **Mobile-heavy traffic:** `word`, `shapes`, `oddone` or `slider` (tap targets, no typing codes).
- **Step-up after failures:** enable `powBits` — adaptive escalation raises the cost automatically.

Never rely on type alone: keep honeypot + min-fill-time on every type, and
layer email verification + breached-password checks on account endpoints.

## Setup prompt

Run `node scripts/ask.js` (or paste `PROMPT.md` to your AI) — it asks stack,
type(s), proof-of-work, IP binding and 2FA, then prints the exact config and
the `metadata.json` section to merge into your project.
