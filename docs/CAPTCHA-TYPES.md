# Captcha types

All types share the same server-side machinery (HMAC-stored answer, expiry,
single-use, rate limits, honeypot, timing trap, optional proof-of-work).
Only the question the human answers differs. Pick per surface; restrict with
`allowedTypes` / `allowed_types` so attackers cannot downgrade to the weakest.

| Type | Human task | Needs JS? | Strength vs bots | Accessibility notes |
|---|---|---|---|---|
| `math` | "17 + 25 = ?" | No | Stops naive bots; trivial for LLMs/scripts that parse the question | Excellent — plain text input |
| `sequence` | "3, 7, 11, 15, ?" | No | Same class as math, slightly less pattern-matched | Excellent |
| `code` | Type the 5 characters in a noisy SVG image | No (server-rendered SVG) | Answer exists only as pixels (bitmap glyphs + noise lines/dots); needs OCR, not DOM scraping | Widget's "Use a math question instead" fallback covers screen-reader/low-vision users |
| `word` | "Select: the planet closest to the Sun" → MERCURY | JS widget (or radio inputs server-rendered) | Semantic — LLM-solvable, human-trivial | Good — radio group with visible labels |
| `shapes` | "Select all circles" in a 3×3 SVG grid | Yes (widget buttons) | Needs vision; tiles are inline SVG in the repo (`assets/icons/`) | Buttons with `aria-pressed`; widget offers math fallback |

## Choosing

- **Default (forms, comments):** `math` or `sequence`. Zero friction, no-JS capable.
- **Login / signup / password reset:** `code` + proof-of-work (14 bits) + rate limits.
- **Prefer no images / low-bandwidth:** `math`/`sequence`/`word`.
- **Mobile-heavy traffic:** `word` or `shapes` (tap targets, no typing codes).

Never rely on type alone: keep honeypot + min-fill-time on every type, and
layer email verification + breached-password checks on account endpoints.

## Setup prompt

Run `node scripts/ask.js` (or paste `PROMPT.md` to your AI) — it asks stack,
type(s), proof-of-work and IP binding, then prints the exact config.
