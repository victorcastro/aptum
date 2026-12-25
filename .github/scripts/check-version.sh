#!/usr/bin/env bash
set -euo pipefail

base_ref="${1:-}"
semver='^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'

fail() {
  echo "::error::$1"
  exit 1
}

api_version_in() {
  sed -n 's/^version = "\(.*\)"$/\1/p'
}

web_version_in() {
  jq -r .version
}

is_lower() {
  [[ "$1" != "$2" && "$(printf '%s\n%s\n' "$1" "$2" | sort -V | head -n 1)" == "$1" ]]
}

version="$(cat VERSION)"
[[ "$version" =~ $semver ]] || fail "VERSION must be x.y.z, not '$version'."

awk -v heading="## [$version]" 'index($0, heading) == 1 { found = 1 } END { exit !found }' CHANGELOG.md ||
  fail "CHANGELOG.md has no '## [$version]' entry."

api_version="$(api_version_in <apps/api/pyproject.toml)"
web_version="$(web_version_in <apps/web/package.json)"
[[ "$api_version" =~ $semver ]] || fail "The version in apps/api/pyproject.toml must be x.y.z, not '$api_version'."
[[ "$web_version" =~ $semver ]] || fail "The version in apps/web/package.json must be x.y.z, not '$web_version'."

catalog_version="$(jq -r '.[0].version' dokploy/meta.json)"
template_version="$(sed -n 's/^ *"APTUM_VERSION=\(.*\)",$/\1/p' dokploy/blueprints/aptum/template.toml)"
[[ "$catalog_version" == "$version" ]] || fail "dokploy/meta.json is $catalog_version, but VERSION is $version."
[[ "$template_version" == "$version" ]] || fail "The Dokploy template installs $template_version, but VERSION is $version."

if [[ -z "$base_ref" || "$base_ref" =~ ^0+$ ]]; then
  echo "First push: $version has no previous version to compare with."
  exit 0
fi

git rev-parse --verify --quiet "$base_ref^{commit}" >/dev/null || fail "Cannot find the commit to compare with ($base_ref)."
if ! git cat-file -e "$base_ref:VERSION" 2>/dev/null; then
  echo "First version: $base_ref has no VERSION to compare with."
  exit 0
fi
current="$(git show "$base_ref:VERSION")"
[[ "$current" =~ $semver ]] || fail "The current VERSION is not x.y.z: '$current'."

is_lower "$current" "$version" || fail "VERSION ($version) must be greater than the current one ($current)."
echo "VERSION goes from $current to $version."

check_app() {
  local name="$1" file="$2" code="$3" new="$4" old="$5"
  [[ "$old" =~ $semver ]] || fail "The current $name version is not x.y.z: '$old'."
  if is_lower "$new" "$old"; then
    fail "The $name version ($new) must not be lower than the current one ($old)."
  fi
  if [[ "$new" == "$old" ]] && ! git diff --quiet "$base_ref...HEAD" -- "$code"; then
    fail "$code changed: raise the version in $file above $old."
  fi
  if [[ "$new" == "$old" ]]; then
    echo "The $name version stays at $new."
  else
    echo "The $name version goes from $old to $new."
  fi
}

check_app API apps/api/pyproject.toml apps/api/aptum_api "$api_version" \
  "$(git show "$base_ref:apps/api/pyproject.toml" | api_version_in)"
check_app web apps/web/package.json apps/web "$web_version" \
  "$(git show "$base_ref:apps/web/package.json" | web_version_in)"
