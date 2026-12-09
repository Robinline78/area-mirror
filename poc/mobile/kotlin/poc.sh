#!/usr/bin/env bash
# Exécuté dans le conteneur : lance les tests, puis construit l'APK.
# Le code est monté en lecture seule dans /src ; les résultats sortent dans /results.
set -euo pipefail
REPORT=/results/kotlin.txt

mkdir -p /build
tar -C /src --exclude=build --exclude=.gradle --exclude=.kotlin -cf - . | tar -C /build -xf -
cd /build

# 1. Les tests (on ne garde dans le rapport que les lignes qui parlent des tests)
gradle --console=plain testDebugUnitTest > /tmp/tests.log 2>&1 || { cat /tmp/tests.log; exit 1; }
{
  echo "# Kotlin, $(date '+%Y-%m-%d %H:%M')"
  echo
  echo "## Tests"
  grep -E "PASSED|FAILED|BUILD" /tmp/tests.log
  echo
  echo "Avertissement du compilateur (le premier seulement) :"
  grep -m1 "^w: .*deprecated" /tmp/tests.log | sed "s|file:///build/||"
} | tee "$REPORT"

# 2. L'APK de release
START=$(date +%s)
gradle --console=plain assembleRelease
APK=app/build/outputs/apk/release/app-release.apk
cp "$APK" /results/kotlin.apk

{
  echo
  echo "## APK"
  echo "Construite en $(( $(date +%s) - START )) s : results/kotlin.apk ($(stat -c %s "$APK" | awk '{printf "%.1f Mo", $1/1048576}'))"
  echo "Permissions demandées :"
  "$(find "$ANDROID_HOME/build-tools" -name aapt2 | head -1)" dump permissions "$APK"
} | tee -a "$REPORT"

chown -R --reference=/results /results
