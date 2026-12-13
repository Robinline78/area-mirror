#!/usr/bin/env bash
# Lance les PoC frontend dans Docker
# ./run.sh les trois PoC
# ./run.sh blazor   une seule (react, blazor ou flutter)
# Résultats : results/<techno>.txt
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p results

declare -A CODE=([react]=react/main.jsx [blazor]=blazor/App.razor [flutter]=flutter/lib/main.dart)

docker network create area-poc-front > /dev/null 2>&1 || true
docker build -t area-poc-front-tests tests

for tech in ${*:-react blazor flutter}; do
  REPORT=results/$tech.txt
  docker build -t "area-poc-front-$tech" "$tech"

  # page de ngnix servie par un autre container
  docker rm -f "poc-$tech" > /dev/null 2>&1 || true
  docker run -d --rm --name "poc-$tech" --network area-poc-front "area-poc-front-$tech" > /dev/null

  {
    echo "# $tech, $(date '+%Y-%m-%d %H:%M')"
    echo
    echo "## Build"
    docker run --rm --entrypoint cat "area-poc-front-$tech" /stats/build.txt
    echo "Code : $(grep -cvE '^\s*(//|$)' "${CODE[$tech]}") lignes (${CODE[$tech]})"
    echo
    echo "## Tests"
  } | tee "$REPORT"

  # ecrire les test meme si ils echouent
  docker run --rm --network area-poc-front -e BASE_URL="http://poc-$tech" area-poc-front-tests 2>&1 \
    | tee -a "$REPORT" || true
  docker rm -f "poc-$tech" > /dev/null
done
