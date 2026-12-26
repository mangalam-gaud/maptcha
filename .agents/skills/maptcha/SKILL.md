---
name: maptcha
description: Install Maptcha, a self-hosted dependency-free CAPTCHA alternative to reCAPTCHA/hCaptcha, into any project. Use when a project needs a captcha on login, signup, password reset, comment, contact, or any public form; when replacing a paid/third-party captcha; or when the user says "add captcha" or "use my maptcha".
---

# Maptcha (pointer)

The full skill — workflow, security rules, and references — lives at the repo
root in `SKILL.md`. If this `maptcha/` folder was cloned standalone, clone the
full repo instead: https://github.com/mangalam-gaud/maptcha.git

Follow-it summary: ask the user for stack + captcha type (`math | sequence |
code | word | shapes`) + proof-of-work + IP binding first (`PROMPT.md`), read
`docs/SECURITY.md`, copy the adapter for their stack, add the widget, verify
server-side before anything else, `MAPTCHA_SECRET` (≥32 chars) from env only.
