#!/usr/bin/env bash
set -euo pipefail

base_ref="${1:-}"

run_everything() {
  printf '%s\n' api=true web=true image=true
  exit 0
}

changed() {
  if git diff --quiet "$base_ref...HEAD" -- "$@"; then echo false; else echo true; fi
}

if [[ -z "$base_ref" || "$base_ref" =~ ^0+$ ]] || ! git merge-base "$base_ref" HEAD >/dev/null 2>&1; then
  run_everything
fi
if [[ "$(changed .github)" == true ]]; then
  run_everything
fi

printf '%s\n' "api=$(changed apps/api)" "web=$(changed apps/web)" \
  "image=$(changed apps docker Dockerfile .dockerignore compose.yml)"
