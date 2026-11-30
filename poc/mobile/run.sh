#!/usr/bin/env bash
# Lance la PoC mobile.
#   ./run.sh          POC-1 à POC-3 (tests Jest, quelques secondes)
#   ./run.sh 2        un seul POC
#   ./run.sh 4        POC-4 : construit l'APK dans Docker (~5 min la première fois)
#   ./run.sh server   faux serveur AREA sur le port 8080, pour essayer l'app sur un téléphone
#   ./run.sh phone    lance Expo : scanner le QR code avec l'app Expo Go
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p results

install() {
  [ -d app/node_modules ] || (cd app && npm ci)
}

# Lance les tests d'un POC et garde leur résultat dans results/pocN.txt
test_poc() {
  echo "# POC-$1, $(date '+%Y-%m-%d %H:%M')" > "results/poc$1.txt"
  (cd app && npx jest --verbose --reporters default -- "__tests__/poc$1-") 2>&1 | tee -a "results/poc$1.txt"
}

case "${1:-all}" in
  all) install; test_poc 1; test_poc 2; test_poc 3 ;;
  1|2|3) install; test_poc "$1" ;;
  4) docker compose run --build --rm apk ;;
  server) node mock-server/server.js ;;
  phone) install; cd app && npx expo start ;;
  *) echo "Usage : ./run.sh [1|2|3|4|server|phone]"; exit 1 ;;
esac
