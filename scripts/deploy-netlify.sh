#!/usr/bin/env bash
# One-command Netlify deploy of webapp/ (requires: npm i -g netlify-cli, then `netlify login` once).
set -euo pipefail
test -f webapp/index.html || { echo 'webapp/ not found — run from the repo root after cloning/pushing the webapp folder.' >&2; exit 1; }
if ! command -v netlify >/dev/null 2>&1; then
  echo 'Netlify CLI not found. Install it, log in once, then re-run:'
  echo '  npm install -g netlify-cli'
  echo '  netlify login'
  echo 'No-CLI alternative: drag the webapp folder onto https://app.netlify.com/drop'
  exit 1
fi
netlify deploy --dir=webapp --prod
