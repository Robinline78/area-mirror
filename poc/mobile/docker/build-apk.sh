#!/usr/bin/env bash
# POC-4 : construit l'APK de release dans le conteneur, puis vérifie l'APK obtenue.
# Le code est monté en lecture seule dans /src ; le rapport et l'APK sortent dans /results.
set -euo pipefail

REPORT=/results/poc4-apk.txt
BT="$ANDROID_HOME/build-tools/37.0.0"
FAILURES=0
: > "$REPORT"
log() { echo "$*" | tee -a "$REPORT"; }
check() { # check "libellé" <0|1> ["détail"]
  local status=OK; [ "$2" = 1 ] || { status=ÉCHEC; FAILURES=$((FAILURES + 1)); }
  log "[$status] $1${3:+ : $3}"
}

log "# POC-4 : APK installable produite par Docker Compose"
log "Date (UTC)     : $(date -u '+%Y-%m-%d %H:%M:%S')"
log "Machine        : $(uname -srm), $(nproc) CPU, $(awk '/MemTotal/ {printf "%d", $2/1024/1024}' /proc/meminfo) Go RAM (vus par le conteneur)"
log "Versions       : Node $(node -v), $(java -version 2>&1 | head -1), build-tools 37.0.0"
log ""

START=$(date +%s)
rm -rf /build/app && mkdir -p /build/app
tar -C /src --exclude=node_modules --exclude=android --exclude=ios --exclude=.expo -cf - . | tar -C /build/app -xf -
cd /build/app
npm ci --no-audit --no-fund --loglevel=error
npx expo prebuild --platform android --no-install --clean > /dev/null
cd android
# Une seule architecture (arm64-v8a, celle des téléphones récents) pour limiter le temps de build.
./gradlew --no-daemon --quiet assembleRelease -PreactNativeArchitectures=arm64-v8a
END=$(date +%s)

APK=app/build/outputs/apk/release/app-release.apk
if [ ! -f "$APK" ]; then
  check "APK de release produite" 0 "$APK introuvable"
  log ""; log "Bilan : 1 contrôle(s) en échec"; exit 1
fi
cp "$APK" /results/area-poc.apk
check "APK produite par npm ci + expo prebuild + Gradle, sans intervention" 1 \
  "$((END - START)) s, $(du -m "$APK" | cut -f1) Mo, copiée dans results/area-poc.apk"

FILES=$(unzip -l "$APK")
case "$FILES" in *assets/index.android.bundle*) ok=1 ;; *) ok=0 ;; esac
check "Le code JavaScript de l'app est embarqué (pas besoin du serveur de dev)" "$ok"

if "$BT/apksigner" verify "$APK" > /dev/null 2>&1; then ok=1; else ok=0; fi
check "L'APK est signée, donc installable" "$ok" "clé de debug du modèle Expo, à remplacer pour une vraie release"

MANIFEST=$("$BT/aapt2" dump xmltree --file AndroidManifest.xml "$APK")
case "$MANIFEST" in *usesCleartextTraffic*=true*) ok=0 ;; *) ok=1 ;; esac
check "HTTP en clair interdit dans l'APK de release" "$ok"

# DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION est une permission interne ajoutée par AndroidX.
PERMS=$("$BT/aapt2" dump permissions "$APK" | grep -o "uses-permission: name='[^']*'" | sed "s/.*name='//;s/'//" \
  | grep -v DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION | sed 's/android.permission.//' | paste -sd, -)
check "Seule la permission INTERNET est demandée" "$([ "$PERMS" = INTERNET ] && echo 1 || echo 0)" "$PERMS"

log ""
[ "$FAILURES" = 0 ] && log "Bilan : tous les contrôles passent" || log "Bilan : $FAILURES contrôle(s) en échec"
exit $(( FAILURES > 0 ))
