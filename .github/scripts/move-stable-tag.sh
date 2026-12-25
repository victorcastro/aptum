#!/usr/bin/env bash
set -euo pipefail

commit="${1:?Usage: move-stable-tag.sh <commit>}"
repository="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}"

found="$(gh api "repos/$repository/git/matching-refs/tags/stable" --jq 'any(.[]; .ref == "refs/tags/stable")')"
if [[ "$found" != true ]]; then
  gh api "repos/$repository/git/refs" -f ref=refs/tags/stable -f sha="$commit" --silent
  echo "Created the tag stable at $commit."
  exit 0
fi

status="$(gh api "repos/$repository/compare/stable...$commit" --jq .status)"
if [[ "$status" == identical || "$status" == behind ]]; then
  echo "The tag stable already includes $commit."
  exit 0
fi

gh api -X PATCH "repos/$repository/git/refs/tags/stable" -f sha="$commit" -F force=true --silent
echo "Moved the tag stable to $commit."
