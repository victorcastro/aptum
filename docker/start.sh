#!/usr/bin/env bash
set -euo pipefail

run_api() {
  cd /app/api
  python -m aptum_api.db.prepare
  exec uvicorn aptum_api.main:app --host 127.0.0.1 --port 3001
}

run_web() {
  cd /app/web
  export API_URL=http://127.0.0.1:3001 HOSTNAME=0.0.0.0 PORT=3000
  exec node server.js
}

stop_both() {
  kill -TERM "$api" "$web" 2>/dev/null || true
}

run_api &
api=$!
run_web &
web=$!
trap stop_both TERM INT

status=0
wait -n "$api" "$web" || status=$?
stop_both
wait || true
exit "$status"
