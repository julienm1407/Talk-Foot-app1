#!/bin/sh
# Xcode Cloud — Node + web bundle + Cap sync. Ne casse PAS le Package.resolved commité.
set -e
cd "$CI_PRIMARY_REPOSITORY_PATH"

step() { echo ""; echo "==== ci_post_clone: $* ===="; }

step "node"
export HOMEBREW_NO_AUTO_UPDATE=1
if ! command -v node >/dev/null 2>&1; then
  brew install node
fi
node -v
npm -v

step "npm ci"
npm ci

# Bundle web pour ios/App/App/public (Capacitor).
# Évite `tsc -b` + assert cloud : trop fragile / hors scope iOS Cloud.
step "vite build"
npx vite build

step "cap sync ios"
npx cap sync ios
node scripts/normalize-ios-package-swift.mjs

APP_DIR="$CI_PRIMARY_REPOSITORY_PATH/ios/App"
RESOLVED_DIR="$APP_DIR/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm"
mkdir -p "$RESOLVED_DIR"

# Source de vérité : Package.resolved versionné (avec pin google/promises).
# On ne l’efface plus : un `swift package resolve` qui échoue / incomplet
# faisait planter ci_post_clone alors que le fichier git était déjà bon.
COMMITTED_RESOLVED="$RESOLVED_DIR/Package.resolved"
if [ ! -f "$COMMITTED_RESOLVED" ] && [ -f "$APP_DIR/ci_scripts/Package.resolved" ]; then
  step "restore Package.resolved from ci_scripts/"
  cp "$APP_DIR/ci_scripts/Package.resolved" "$COMMITTED_RESOLVED"
fi

if [ ! -f "$COMMITTED_RESOLVED" ]; then
  echo "ERROR: Package.resolved absent (workspace + ci_scripts)."
  exit 1
fi

# Garantit le pin AppCheck → promises (au cas où un sync l’aurait écrasé).
step "ensure promises pin"
node <<'NODE'
const fs = require('fs')
const path = require('path')
const root = process.env.CI_PRIMARY_REPOSITORY_PATH
const targets = [
  path.join(root, 'ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved'),
  path.join(root, 'ios/App/CapApp-SPM/Package.resolved'),
  path.join(root, 'ios/App/ci_scripts/Package.resolved'),
]
const pin = {
  identity: 'promises',
  kind: 'remoteSourceControl',
  location: 'https://github.com/google/promises.git',
  state: {
    revision: 'f4a19a3c313dc2616c70bb49d29a799fb16be837',
    version: '2.4.1',
  },
}
for (const file of targets) {
  if (!fs.existsSync(file)) continue
  const raw = fs.readFileSync(file, 'utf8')
  const data = JSON.parse(raw)
  const pins = Array.isArray(data.pins) ? data.pins : []
  const idx = pins.findIndex((p) => p && p.identity === 'promises')
  if (idx >= 0) pins[idx] = pin
  else pins.push(pin)
  pins.sort((a, b) => String(a.identity).localeCompare(String(b.identity)))
  data.pins = pins
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
  console.log('ok', file)
}
NODE

if ! grep -q '"identity"[[:space:]]*:[[:space:]]*"promises"' "$COMMITTED_RESOLVED"; then
  echo "ERROR: promises toujours absent de $COMMITTED_RESOLVED"
  exit 1
fi

step "OK"
echo "ci_post_clone terminé — web sync + Package.resolved (promises) prêts."
