#!/usr/bin/env bash
set -euo pipefail

usage="Usage: test-dokploy-template.sh <compose file> <installed version> <updated version>"
compose_file="${1:?$usage}"
installed="${2:?$usage}"
updated="${3:?$usage}"
port="${APTUM_PORT:-3901}"
url="http://127.0.0.1:$port"
admin='{"email":"admin@example.com","password":"template-test-password"}'
work="$(mktemp -d)"
cookies="$work/cookies"

export COMPOSE_PROJECT_NAME="aptum-template-$port"
export APTUM_VERSION="$installed" APTUM_SETUP_CODE=TEMPLATE-CODE POSTGRES_PASSWORD=template-database

printf 'services:\n  aptum:\n    ports: ["127.0.0.1:%s:3000"]\n' "$port" >"$work/ports.yml"

compose() {
  docker compose -f "$compose_file" -f "$work/ports.yml" "$@"
}

finish() {
  local status=$?
  [[ "$status" == 0 ]] || compose logs --no-color --tail 60
  compose down -v --timeout 5 >/dev/null 2>&1
  rm -rf "$work"
  exit "$status"
}
trap finish EXIT

fail() {
  echo "::error::$1"
  exit 1
}

post() {
  curl -fsS -X POST -H 'Content-Type: application/json' -H "X-Aptum-Setup-Code: $APTUM_SETUP_CODE" -d "$2" "$url$1"
}

start() {
  compose up -d --quiet-pull --force-recreate --wait --wait-timeout 180
}

start
if curl -fsS -o /dev/null -X POST -H 'X-Aptum-Setup-Code: wrong' "$url/api/setup/verify-code" 2>/dev/null; then
  fail "Aptum $installed accepts a wrong setup code."
fi
post /api/setup/database '{"mode":"bundled"}' >/dev/null
post /api/setup/install "$(jq -n --argjson admin "$admin" '{
  installation_name: "Template", install_demo: false, multi_accounts: false,
  admin: ($admin + {first_name: "Ada", last_name: "Example"})
}')" >/dev/null
echo "Installed $installed."

export APTUM_VERSION="$updated"
start
curl -fsS -c "$cookies" -H 'Content-Type: application/json' -d "$admin" "$url/api/auth/session" >/dev/null
name="$(curl -fsS -b "$cookies" "$url/api/proxy/cvs/current" | jq -r .first_name)"
[[ "$name" == Ada ]] || fail "The CV created with $installed is not there with $updated."
curl -fsS -b "$cookies" -o "$work/cv.pdf" "$url/api/proxy/cvs/current/export?template=modern"
[[ "$(head -c 4 "$work/cv.pdf")" == %PDF ]] || fail "Aptum $updated does not export a PDF."
echo "Started $updated with the account and the CV of $installed, and exported a PDF."
