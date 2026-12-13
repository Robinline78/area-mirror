#!/usr/bin/env bash
# Lancé par le service « mobile » de Docker Compose : construit l'APK de release et la copie
# dans /apk, qui est le dossier apk/ à la racine du dépôt.
set -euo pipefail

# 1. Génère le projet Android (android/) à partir de app.json. --clean : repart de zéro à chaque fois.
npx expo prebuild --platform android --clean --no-install

# 2. Construit l'APK de release : elle contient le code JS, elle marche sans Metro.
#    Seulement pour les téléphones récents (arm64), pour aller plus vite.
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a

# 3. La copie là où on peut la récupérer, avec le même propriétaire que le dossier apk/.
cp app/build/outputs/apk/release/app-release.apk /apk/area.apk
chown --reference=/apk /apk/area.apk
echo "APK prête : apk/area.apk"
