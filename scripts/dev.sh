#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/.."
root=$(pwd -P)
project=$(node -e 'process.stdout.write("balcao-" + require("node:crypto").createHash("sha256").update(process.argv[1]).digest("hex").slice(0, 20))' "$root")

compose() {
  docker compose --project-name "$project" --file docker-compose.yml "$@"
}

case "${1:-}" in
  up)
    mkdir -p .balcao/uploads
    compose build api web
    ./scripts/dependencies.sh
    compose up --detach --no-build --wait --wait-timeout 120
    api_address=$(compose port api 4000)
    web_address=$(compose port web 5173)
    db_address=$(compose port db 5432)
    git config --local core.hooksPath .githooks
    printf 'API: http://%s\n' "$api_address"
    printf 'Front: http://%s\n' "$web_address"
    printf 'Banco: postgresql://balcao:balcao@%s/balcao\n' "$db_address"
    printf 'Anexos: %s/.balcao/uploads\n' "$root"
    ;;
  down)
    compose down
    ;;
  *)
    printf 'Uso: %s up|down\n' "$0" >&2
    exit 2
    ;;
esac
