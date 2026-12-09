#!/usr/bin/env bash
# Exécuté dans le conteneur : lance les tests, puis construit l'APK.
# Le code est monté en lecture seule dans /src ; les résultats sortent dans /results.
set -euo pipefail
REPORT=/results/flutter.txt

mkdir -p /build
tar -C /src --exclude=.dart_tool --exclude=build --exclude=android -cf - . | tar -C /build -xf -
cd /build

# Le projet Android est généré par Flutter (comme `expo prebuild` pour React Native) ;
# on y ajoute seulement la permission INTERNET, absente par défaut en release.
flutter create --platforms android --org com.area --project-name area_poc /tmp/modele > /dev/null
cp -r /tmp/modele/android .
sed -i 's|<application|<uses-permission android:name="android.permission.INTERNET" />\n    <application|' android/app/src/main/AndroidManifest.xml
flutter pub get

# 1. Les tests
{
  echo "# Flutter, $(date '+%Y-%m-%d %H:%M')"
  echo
  echo "## Tests"
  flutter test --reporter expanded 2>&1
} | tee "$REPORT"

# 2. L'APK de release, pour les téléphones récents (arm64) seulement
START=$(date +%s)
flutter build apk --release --target-platform android-arm64
APK=build/app/outputs/flutter-apk/app-release.apk
cp "$APK" /results/flutter.apk

{
  echo
  echo "## APK"
  echo "Construite en $(( $(date +%s) - START )) s : results/flutter.apk ($(stat -c %s "$APK" | awk '{printf "%.1f Mo", $1/1048576}'))"
  echo "Permissions demandées :"
  "$(find "$ANDROID_HOME/build-tools" -name aapt2 | head -1)" dump permissions "$APK"
} | tee -a "$REPORT"

chown -R --reference=/results /results
