#!/usr/bin/env bash
# POC-4 : construit l'APK de release de l'app dans le conteneur.
# Le code de app/ est monté dans /src ; l'APK et le rapport sortent dans /results.
set -euo pipefail
START=$(date +%s)

# 1. Copier le code, sans node_modules (réinstallé juste après pour Linux).
mkdir -p /build/app
tar -C /src --exclude=node_modules --exclude=android --exclude=.expo -cf - . | tar -C /build/app -xf -
cd /build/app
npm ci

# 2. Générer le projet Android à partir de app.json, puis le compiler avec Gradle.
#    Une seule architecture (arm64-v8a, celle des téléphones récents) pour aller plus vite.
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a

# 3. Sortir l'APK et écrire le rapport.
APK=app/build/outputs/apk/release/app-release.apk
cp "$APK" /results/area-poc.apk
{
  echo "# POC-4, $(date '+%Y-%m-%d %H:%M')"
  echo "APK construite en $(( $(date +%s) - START )) s : results/area-poc.apk ($(du -m "$APK" | cut -f1) Mo)"
  echo ""
  echo "Permissions demandées par l'APK :"
  "$ANDROID_HOME/build-tools/37.0.0/aapt2" dump permissions "$APK"
} | tee /results/poc4.txt
