# Launch kit — ready-to-post drafts

Everything below is written and ready to paste. Sequence matters: deploy first
(so links live), then post staggered Tue–Thu, replying to every comment fast.

## Before posting (checklist — owner account actions, cannot be automated)

- [ ] Deploy the site: `scripts/deploy-netlify.ps1` (or `.sh`) after `netlify login`; rename site to `maptcha`
- [ ] Pin repos on your profile: Customize pins → `maptcha`, `kes-lms`, `Drishtipath`, `support-system`, `Smart-Influencing`, `mg-fi`
  (pinning is web-UI only — the GraphQL `pinRepository` field no longer exists)
- [ ] Publish npm: remove nothing further — `npm login && npm publish` (name `maptcha` confirmed unclaimed 2026-12-28)

## X (Twitter) thread

> 1/ reCAPTCHA but self-hosted, zero dependencies, no tracking — and any AI agent can install it into your project in minutes.
>
> Meet Maptcha: 7 captcha types + TOTP 2FA, server-side HMAC verification, Node & Python. [attach assets/screenshot.png]
>
> 2/ The interesting part: it's packaged as an Agent Skill. Open Claude Code / Codex / OpenCode, paste one prompt, answer 3 questions (stack, captcha type, 2FA?) — done.
>
> 3/ Full guide, demos, releases: github.com/mangalam-gaud/maptcha
> Built in the open, MIT licensed. Feedback + stars welcome.

## LinkedIn post

I built Maptcha — a self-hosted CAPTCHA + two-factor authentication (TOTP) library with zero runtime dependencies.

Why: paid captchas track your users and cost per solve. Maptcha generates challenges on your own server, stores only an HMAC of the answer, and verifies server-side. Seven challenge types (math, sequence, code image, word pick, shape grid, slider, odd-one-out), single-use expiring challenges, Redis-ready, Node + Python.

The new part: it's packaged as an Agent Skill — Claude Code, Codex, OpenCode, Gemini CLI can install it into a project from one prompt.

Open source (MIT): https://github.com/mangalam-gaud/maptcha
Demo: https://maptcha.netlify.app

Feedback/issues/PRs welcome.

## Show HN

Title: `Maptcha – self-hosted CAPTCHA + 2FA that AI agents install for you`

Text: Hi HN — I built a zero-dependency, self-hosted alternative to reCAPTCHA/hCaptcha (Node + Python): server-generated challenges, HMAC-stored answers, single-use + expiry, rate limits, honeypot + timing trap, optional proof-of-work, plus RFC 6238 TOTP 2FA with recovery codes.
The distribution experiment: the repo ships as an Agent Skill (SKILL.md + per-tool entrypoints for Claude Code/Codex/OpenCode/Gemini/Cursor/Copilot), so an AI agent reads it and wires the captcha into your stack after asking a few questions.
Honest scope: friction, not proof of humanity. Demo: https://maptcha.netlify.app — code: https://github.com/mangalam-gaud/maptcha

## dev.to / Hashnode article outline

Title: “I replaced reCAPTCHA with a zero-dependency CAPTCHA that AI agents install themselves”
Sections: the problem/cost → the 7 types with screenshots → how HMAC single-use verification works → the agent-skill trick (paste prompt, agent asks questions) → 2FA bonus → honest limits → try it links.

## Awesome-list PR targets (submit individually, follow each list's CONTRIBUTING)

- `awesome-selfhosted` (category: Authentication / Security) — needs live demo URL + license (MIT ✓)
- `awesome-sysadmin` / `awesome-web-auth` style lists where present
- AI-agent skill directories that accept submissions (check each one's format first)

## OSS contribution targets (for follower growth — quality over count)

Pick repos where you already use the stack (Node/Express, Python security tools, ESP32/IoT):
look for `good first issue` labels, open 1–2 PRs/week, substantive and reviewed.
Starred-by-you feed helps: star upstream repos you genuinely use — maintainers see it.

## Rules

No bought stars/followers (ToS risk, instantly visible). No mass-DM. Reply to every comment within a day. Pin the launch post on X/LinkedIn for a week.
