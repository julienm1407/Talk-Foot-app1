#!/bin/sh
# Xcode Cloud — clone → Node → bundle web → cap sync → swift package resolve
set -e
cd "$CI_PRIMARY_REPOSITORY_PATH"

export HOMEBREW_NO_AUTO_UPDATE=1
if ! command -v node >/dev/null 2>&1; then
  brew install node
fi

npm ci

if [ -n "${VITE_SUPABASE_URL:-}" ]; then
  npm run build
else
  echo "WARN: VITE_SUPABASE_URL absent (Environment Variables Xcode Cloud). Build web sans assert cloud."
  npx vite build
fi

npx cap sync ios
node scripts/normalize-ios-package-swift.mjs

APP_DIR="$CI_PRIMARY_REPOSITORY_PATH/ios/App"
RESOLVED_DIR="$APP_DIR/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm"
mkdir -p "$RESOLVED_DIR"

# Un Package.resolved figé incomplet (ex. sans google/promises via AppCheck)
# + disableAutomaticPackageResolution = « out-of-date resolved file ».
# On efface puis on régénère le graphe SPM avant que Xcode ne valide.
rm -f "$RESOLVED_DIR/Package.resolved"
rm -f "$APP_DIR/CapApp-SPM/Package.resolved"
rm -f "$APP_DIR/ci_scripts/Package.resolved"

echo "SPM resolve CapApp-SPM…"
(cd "$APP_DIR/CapApp-SPM" && xcrun swift package resolve)

if [ ! -f "$APP_DIR/CapApp-SPM/Package.resolved" ]; then
  echo "ERROR: CapApp-SPM/Package.resolved manquant après swift package resolve"
  ls -la "$APP_DIR/CapApp-SPM" || true
  exit 1
fi

cp "$APP_DIR/CapApp-SPM/Package.resolved" "$RESOLVED_DIR/Package.resolved"
cp "$APP_DIR/CapApp-SPM/Package.resolved" "$APP_DIR/ci_scripts/Package.resolved"

# Filet : xcodebuild peut encore enrichir le resolved workspace (transitives).
if command -v xcodebuild >/dev/null 2>&1; then
  echo "xcodebuild -resolvePackageDependencies…"
  (cd "$APP_DIR" && xcodebuild -project App.xcodeproj -scheme App -resolvePackageDependencies) || true
fi

if [ ! -f "$RESOLVED_DIR/Package.resolved" ]; then
  echo "ERROR: Package.resolved manquant dans $RESOLVED_DIR"
  exit 1
fi

if ! grep -q '"identity" : "promises"' "$RESOLVED_DIR/Package.resolved"; then
  echo "ERROR: Package.resolved sans pin 'promises' (requis par google/app-check)."
  echo "--- Package.resolved ---"
  cat "$RESOLVED_DIR/Package.resolved"
  exit 1
fi

echo "ci_post_clone OK — Package.resolved à jour (promises inclus)."
