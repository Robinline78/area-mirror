#!/usr/bin/env bash
# Lance les PoC mobiles dans Docker : les tests, puis la construction de l'APK.
#   ./run.sh                    les trois PoC
#   ./run.sh flutter            une seule (react, flutter ou kotlin)
# Résultats : results/<techno>.txt (rapport) et results/<techno>.apk
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p results

for tech in ${*:-react flutter kotlin}; do
  docker build -t "area-poc-$tech" "$tech"
  # area-poc-gradle-<techno> : garde les téléchargements de Gradle d'un lancement à l'autre
  docker run --rm -v "$PWD/$tech:/src:ro" -v "$PWD/results:/results" \
    -v "area-poc-gradle-$tech:/root/.gradle" "area-poc-$tech"
  echo "Image Docker : $(docker image inspect -f '{{.Size}}' "area-poc-$tech" | awk '{printf "%.1f Go", $1/1e9}')" \
    | tee -a "results/$tech.txt"
done
