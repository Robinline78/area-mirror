#!/usr/bin/env bash
# Lance la PoC mobile. Usage : ./run.sh [all|1|2|3|4|server|phone|down]
#   all (défaut)  POC-1 à POC-3 : Node 22 suffit, ni téléphone ni SDK Android (~10 s)
#   1, 2, 3       un seul de ces POC
#   4             POC-4 : construit l'APK de release dans Docker (long la première fois)
#   server        faux serveur AREA sur le port 8080, pour essayer l'app sur un téléphone
#   phone         serveur de développement Expo (QR code à scanner avec Expo Go)
#   down          supprime l'image et les caches Docker de la PoC
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p results

deps() {
  [ -d app/node_modules ] || (cd app && npm ci --no-audit --no-fund)
}

case "${1:-all}" in
  all) deps; node scripts/poc-tests.mjs ;;
  1|2|3) deps; node scripts/poc-tests.mjs "$1" ;;
  4) docker compose --profile apk build apk && docker compose --profile apk run --rm apk ;;
  server) node mock-server/server.js ;;
  phone) deps; cd app && npx expo start ;;
  down) docker compose --profile apk --profile phone down -v --rmi local ;;
  *) echo "Usage : ./run.sh [all|1|2|3|4|server|phone|down]" >&2; exit 2 ;;
esac
