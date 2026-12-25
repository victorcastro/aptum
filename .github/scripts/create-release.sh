#!/usr/bin/env bash
set -euo pipefail

version="${1:?Usage: create-release.sh <version> <commit>}"
commit="${2:?Usage: create-release.sh <version> <commit>}"
tag="v$version"

if gh release view "$tag" >/dev/null 2>&1; then
  echo "The release $tag already exists."
  exit 0
fi

notes="$(awk -v heading="## [$version]" '
  index($0, "## [") == 1 { inside = index($0, heading) == 1; next }
  inside && (NF || started) { started = 1; print }
' CHANGELOG.md)"
if [[ -z "$notes" ]]; then
  echo "::error::CHANGELOG.md has no notes for $version."
  exit 1
fi

gh release create "$tag" --target "$commit" --title "$tag" --notes "$notes"
