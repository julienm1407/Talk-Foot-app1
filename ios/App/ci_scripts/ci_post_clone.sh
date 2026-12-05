#!/bin/sh
# Xcode Cloud — clone → Node → bundle web → cap sync → Package.resolved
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
PINNED="$APP_DIR/ci_scripts/Package.resolved"
mkdir -p "$RESOLVED_DIR"

if [ -f "$PINNED" ]; then
  cp "$PINNED" "$RESOLVED_DIR/Package.resolved"
  cp "$PINNED" "$APP_DIR/CapApp-SPM/Package.resolved"
elif [ -f "$APP_DIR/CapApp-SPM/Package.resolved" ]; then
  cp "$APP_DIR/CapApp-SPM/Package.resolved" "$RESOLVED_DIR/Package.resolved"
fi

if [ ! -f "$RESOLVED_DIR/Package.resolved" ]; then
  echo "ERROR: Package.resolved manquant dans $RESOLVED_DIR"
  exit 1
fi

echo "ci_post_clone OK — Package.resolved en place."
