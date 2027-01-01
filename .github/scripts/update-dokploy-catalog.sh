#!/usr/bin/env bash
set -euo pipefail

version="${1:?Usage: update-dokploy-catalog.sh <version>}"
catalog=Dokploy/templates
base=canary
blueprint=blueprints/aptum
source_dir="$PWD/dokploy"
run_url="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}"
[[ -z "${GITHUB_RUN_ID:-}" ]] || run_url="$run_url/actions/runs/$GITHUB_RUN_ID"

fail() {
  echo "::error::$1"
  exit 1
}

user="$(gh api user)" || fail "DOKPLOY_CATALOG_TOKEN does not work. Create another one and save it again."
login="$(jq -r .login <<<"$user")"
fork="$login/templates"
[[ "$(gh api "repos/$fork" --jq .permissions.push)" == true ]] || fail "The token cannot write to $fork."

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
git clone --quiet --filter=blob:none --no-checkout --branch "$base" "https://github.com/$catalog.git" "$work/templates"
cd "$work/templates"
git sparse-checkout set --no-cone "/$blueprint/"
git config user.name "$(jq -r '.name // .login' <<<"$user")"
git config user.email "$(jq -r '"\(.id)+\(.login)@users.noreply.github.com"' <<<"$user")"
git config credential.helper '!gh auth git-credential'
git remote add fork "https://github.com/$fork.git"

copy_template() {
  mkdir -p "$blueprint"
  cp "$source_dir/$blueprint/"* "$blueprint/"
  jq '.[0]' "$source_dir/meta.json" >"$blueprint/meta.json"
  git add "$blueprint"
}

git checkout --quiet "$base"
copy_template
if git diff --cached --quiet; then
  echo "The catalog already has Aptum $version."
  exit 0
fi
git reset --quiet --hard

pull="$(gh api --paginate "repos/$catalog/pulls?state=open&per_page=100" | jq -s --arg fork "$fork" '
  [.[][] | select(.head.repo.full_name == $fork and (.head.ref | startswith("update-aptum-")))][0] // empty')"
branch="update-aptum-$version"
[[ -z "$pull" ]] || branch="$(jq -r .head.ref <<<"$pull")"

if [[ -n "$(git ls-remote --heads fork "refs/heads/$branch")" ]]; then
  git fetch --quiet fork "$branch"
  git checkout --quiet -b "$branch" FETCH_HEAD
else
  git checkout --quiet -b "$branch"
fi
copy_template
if git diff --cached --quiet; then
  echo "The branch $branch already has Aptum $version."
  [[ -z "$pull" ]] || exit 0
else
  git commit --quiet -m "chore(aptum): update to $version"
  git push --quiet fork "$branch" ||
    fail "Cannot push to $fork. If its workflows are old, press Sync fork in GitHub and run this again."
fi

title="chore(aptum): update to $version"
body="$(cat <<BODY
## What is this PR about?

Updates the Aptum template to $version. I am the author of Aptum.

Changes: https://github.com/victorcastro/aptum/blob/main/CHANGELOG.md

### Testing

[This run]($run_url) tested the published image with the \`docker-compose.yml\` of the template, on Docker Compose:

- **Clean install:** both services become healthy, a wrong setup code is rejected, the first account is created, a CV is exported to PDF and the data is still there after creating the containers again.
- **Update** from the version in the catalog, by changing \`APTUM_VERSION\`: the account and the CV are kept.

## Checklist

Before submitting this PR, please make sure that:

- [x] I have read the suggestions in the README.md file https://github.com/Dokploy/templates?tab=readme-ov-file#general-requirements-when-creating-a-template
- [ ] I have tested the template in my instance, so the maintainers don't spend time trying to figure out what's wrong.
- [ ] I have added tests that demonstrate that my correction works or that my new feature works.
BODY
)"

if [[ -z "$pull" ]]; then
  pull="$(jq -n --arg title "$title" --arg body "$body" --arg head "$login:$branch" --arg base "$base" \
    '{title: $title, body: $body, head: $head, base: $base, draft: true}' |
    gh api "repos/$catalog/pulls" --input -)"
else
  jq -n --arg title "$title" --arg body "$body" '{title: $title, body: $body}' |
    gh api -X PATCH "repos/$catalog/pulls/$(jq -r .number <<<"$pull")" --input - --silent
  if [[ "$(jq -r .draft <<<"$pull")" == false ]]; then
    # shellcheck disable=SC2016
    gh api graphql --silent -f id="$(jq -r .node_id <<<"$pull")" \
      -f query='mutation($id: ID!) { convertPullRequestToDraft(input: {pullRequestId: $id}) { clientMutationId } }'
  fi
fi

link="$(jq -r .html_url <<<"$pull")"
echo "::notice::Draft ready: $link"
[[ -z "${GITHUB_STEP_SUMMARY:-}" ]] || cat >>"$GITHUB_STEP_SUMMARY" <<SUMMARY
Aptum $version is in a draft for the Dokploy catalog: $link

1. Install it in your Dokploy from https://raw.githubusercontent.com/victorcastro/aptum/stable/dokploy
2. Tick the box of the test in the pull request.
3. Press **Ready for review**.
SUMMARY
