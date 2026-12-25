#!/usr/bin/env bash
set -euo pipefail

export APTUM_VERSION="${1:?Usage: smoke-install.sh <image tag>}"
export APTUM_PORT="${APTUM_PORT:-3900}" APTUM_SETUP_CODE=SMOKE-TEST-CODE
export COMPOSE_PROJECT_NAME=aptum-smoke
url="http://127.0.0.1:$APTUM_PORT"
admin='{"email":"admin@example.com","password":"smoke-test-password"}'

finish() {
  local status=$?
  [[ "$status" == 0 ]] || docker compose logs --no-color --tail 60
  docker compose down -v --timeout 5 >/dev/null 2>&1
  exit "$status"
}
trap finish EXIT

post() {
  curl -fsS -X POST -H 'Content-Type: application/json' -H "X-Aptum-Setup-Code: $APTUM_SETUP_CODE" -d "$2" "$url$1"
}

expect_state() {
  local state
  state="$(curl -fsS "$url/api/setup/status" | jq -r .state)"
  [[ "$state" == "$1" ]] || { echo "::error::Expected state '$1', got '$state'."; exit 1; }
  echo "State: $state"
}

expect_https() {
  local proto="$1" expected="$2" found
  shift 2
  if curl -fsS -D - -o /dev/null -H "X-Forwarded-Proto: $proto" "$@" |
    grep -iE '^(set-cookie|content-security-policy):' | grep -qiE '; (secure|upgrade-insecure-requests)'; then
    found=yes
  else
    found=no
  fi
  [[ "$found" == "$expected" ]] || { echo "::error::Expected HTTPS '$expected' over $proto, got '$found'."; exit 1; }
}

docker compose up -d --wait --wait-timeout 120 --pull missing
expect_state database_required
post /api/setup/database/test '{"mode":"bundled"}' | jq -e .ok >/dev/null
post /api/setup/database '{"mode":"bundled"}' >/dev/null
expect_state setup_required
post /api/setup/install "$(jq -n --argjson admin "$admin" '{
  installation_name: "Smoke", install_demo: true, multi_accounts: false,
  admin: ($admin + {first_name: "Ada", last_name: "Example"})
}')" >/dev/null
expect_state installed

docker compose up -d --force-recreate --wait --wait-timeout 120
expect_state installed
cookies="$(mktemp)"
curl -fsS -c "$cookies" -H 'Content-Type: application/json' -d "$admin" "$url/api/auth/session" >/dev/null
curl -fsS -b "$cookies" "$url/api/proxy/users/me" | jq -e '.email == "admin@example.com"' >/dev/null
curl -fsS -b "$cookies" -o /dev/null -w 'My CV: %{http_code}\n' "$url/dashboard/cv"
for profile in $(curl -fsS -b "$cookies" "$url/api/proxy/profiles" | jq -r '.[].id'); do
  curl -fsS -b "$cookies" -H "X-Aptum-Profile: $profile" "$url/api/proxy/profile/me" | jq -er '"Profile: \(.first_name)"'
done
rm "$cookies"
sign_in=(-H 'Content-Type: application/json' -d "$admin" "$url/api/auth/session")
expect_https http no "$url/login"
expect_https https yes "$url/login"
expect_https http no "${sign_in[@]}"
expect_https https yes "${sign_in[@]}"
echo "Installed, restarted without losing data and signed in over HTTP and HTTPS."
