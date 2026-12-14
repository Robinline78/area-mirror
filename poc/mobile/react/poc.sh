#!/usr/bin/env bash
# Exécuté dans le conteneur : lance les tests, puis construit l'APK.
# Le code est monté en lecture seule dans /src ; les résultats sortent dans /results.
set -euo pipefail
REPORT=/results/react.txt

mkdir -p /build
tar -C /src --exclude=node_modules --exclude=android --exclude=.expo -cf - . | tar -C /build -xf -
cd /build
npm ci --no-audit --no-fund

# 1. Les tests
{
  echo "# React Native, $(date '+%Y-%m-%d %H:%M')"
  echo
  echo "## Tests"
  npx jest --verbose 2>&1
} | tee "$REPORT"

# 2. L'APK de release, pour les téléphones récents (arm64) seulement.
#    Le projet Android est d'abord généré par Expo à partir de app.json.
START=$(date +%s)
npx expo prebuild --platform android --no-install
(cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a)
APK=android/app/build/outputs/apk/release/app-release.apk
cp "$APK" /results/react.apk

{
  echo
  echo "## APK"
  echo "Construite en $(( $(date +%s) - START )) s : results/react.apk ($(stat -c %s "$APK" | awk '{printf "%.1f Mo", $1/1048576}'))"
  echo "Permissions demandées :"
  "$(find "$ANDROID_HOME/build-tools" -name aapt2 | head -1)" dump permissions "$APK"
} | tee -a "$REPORT"

chown -R --reference=/results /results
