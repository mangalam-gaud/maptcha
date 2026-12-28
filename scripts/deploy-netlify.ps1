# One-command Netlify deploy of webapp/ (requires: npm i -g netlify-cli, then `netlify login` once).
# Usage: powershell -ExecutionPolicy Bypass -File scripts/deploy-netlify.ps1
$ErrorActionPreference = 'Stop'
if (-not (Test-Path 'webapp/index.html')) { throw 'webapp/ not found — run from the repo root, and keep the local webapp folder (it is git-ignored by design).' }
if (-not (Get-Command netlify -ErrorAction SilentlyContinue)) {
  Write-Host 'Netlify CLI not found. Install it, log in once, then re-run:'
  Write-Host '  npm install -g netlify-cli'
  Write-Host '  netlify login'
  Write-Host 'No-CLI alternative: drag the webapp folder onto https://app.netlify.com/drop'
  exit 1
}
netlify deploy --dir=webapp --prod
