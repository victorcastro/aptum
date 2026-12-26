#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
api_port=3001
web_port=3000
db_port=55433
db_container=aptum-dev-db
db_image=pgvector/pgvector:1.0.0-pg18
api=""
web=""

fail() {
  echo "Error: $1" >&2
  exit 1
}

# shellcheck disable=SC2317,SC2329
finish() {
  local status=$? pid
  trap - EXIT
  trap '' INT TERM HUP
  printf '\nStopping the development environment...\n'
  for pid in $api $web; do
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
  docker rm -f -v "$db_container" >/dev/null 2>&1 || true
  exit "$status"
}

for tool in docker uv npm lsof; do
  command -v "$tool" >/dev/null || fail "$tool is not installed."
done
docker info >/dev/null 2>&1 || fail "Docker is not running."
for port in "$api_port" "$web_port"; do
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null; then
    fail "Port $port is in use. To see the program: lsof -nP -iTCP:$port -sTCP:LISTEN"
  fi
done

trap finish EXIT
trap 'exit 0' INT TERM HUP

echo "Starting a temporary database..."
docker rm -f -v "$db_container" >/dev/null 2>&1 || true
docker run -d --rm --name "$db_container" --tmpfs /var/lib/postgresql \
  -e POSTGRES_USER=aptum -e POSTGRES_PASSWORD=aptum -e POSTGRES_DB=aptum \
  -p "127.0.0.1:$db_port:5432" "$db_image" >/dev/null

export ENVIRONMENT=development
export APTUM_DATA_DIR="$root/apps/api/.data"
export DATABASE_URL="postgresql+psycopg://aptum:aptum@127.0.0.1:$db_port/aptum"
export API_URL="http://127.0.0.1:$api_port"
export APP_URL="http://localhost:$web_port"

cd "$root/apps/api"
uv run --frozen python -m aptum_api.db.prepare
uv run --frozen python -m aptum_api.db.seed_demo

cd "$root/apps/web"
if [[ ! -f node_modules/.package-lock.json || package-lock.json -nt node_modules/.package-lock.json ]]; then
  npm ci --no-audit --no-fund
fi

set -m
(cd "$root/apps/api" && exec uv run --frozen fastapi dev --port "$api_port") </dev/null &
api=$!
(cd "$root/apps/web" && exec npm run dev -- -p "$web_port") </dev/null &
web=$!
set +m

cat <<INFO

  Web:       http://localhost:$web_port
  API docs:  http://localhost:$api_port/docs
  Sign in:   admin@aptum.test / aptum-local-demo

  Press Ctrl+C to stop everything and delete the database.

INFO

while kill -0 "$api" 2>/dev/null && kill -0 "$web" 2>/dev/null; do
  sleep 1
done
fail "The API or the web stopped. See the messages above."
