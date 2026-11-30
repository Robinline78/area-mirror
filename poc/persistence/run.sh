#!/usr/bin/env bash
# Lance les POC de persistance. Usage : ./run.sh [all|1|2|3|4|5|6|down]
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p results

# Clé AES-256 éphémère pour POC-5 : vit uniquement dans l'environnement du processus.
export POC_TOKEN_KEY="${POC_TOKEN_KEY:-$(head -c 32 /dev/urandom | base64)}"

up() {
  docker compose up -d --wait postgres mongo
  docker compose build -q runner
}
run() { docker compose run --rm -T runner "$@"; }

poc() {
  case "$1" in
    1) run poc1_schema.py ;;
    2) run poc2_dedup.py ;;
    3) run poc3_queue.py ;;
    4) run poc4_jsonb.py ;;
    5)
      run poc5_crypto.py setup
      docker compose exec -T postgres pg_dump -U area -d area > results/poc5-dump.sql
      run poc5_crypto.py verify /results/poc5-dump.sql
      ;;
    6) run poc6_compare.py ;;
    *) echo "POC inconnu : $1" >&2; exit 2 ;;
  esac
}

case "${1:-all}" in
  down) docker compose down -v ;;
  all) up; for i in 1 2 3 4 5 6; do poc "$i"; done ;;
  *) up; poc "$1" ;;
esac
