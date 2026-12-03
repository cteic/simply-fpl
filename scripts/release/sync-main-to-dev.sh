#!/usr/bin/env bash
# Open or retain the release sync PR without rewriting its branch.
set -euo pipefail
v="${RELEASE_VERSION:?A tagged release version is required}"
release_commit="$(git rev-parse --verify "refs/tags/${v}^{commit}")"
git fetch origin dev

# A later release may have reached main while this job was running.
# Sync only the exact commit tagged by this release.
if git merge-base --is-ancestor "$release_commit" origin/dev; then
  echo "dev already contains ${v}, nothing to sync."
  exit 0
fi

branch="chore/sync-main-${v}"
remote_ref="refs/heads/$branch"
if git ls-remote --exit-code origin "$remote_ref" >/dev/null; then
  git fetch --no-tags origin "$remote_ref"
  if ! git merge-base --is-ancestor "$release_commit" FETCH_HEAD; then
    echo "::error::Existing sync branch does not contain ${v}. Review it manually."
    exit 1
  fi
  echo "Preserving the existing sync branch, including any manual fixes."
else
  status=$?
  if [[ "$status" != 2 ]]; then
    echo "::error::Could not determine whether the sync branch exists."
    exit "$status"
  fi
  git checkout -b "$branch" origin/dev
  if ! git merge --no-ff --no-edit -m "chore: sync main into dev (post-${v})" "$release_commit"; then
    echo "::error::Merge conflict syncing ${v} into dev. Resolve it in a PR."
    git merge --abort || true
    exit 1
  fi
  git push origin "HEAD:$remote_ref"
fi

open_pr="$(gh pr list --head "$branch" --base dev --json number -q '.[].number')"
if [[ -z "$open_pr" ]]; then
  gh pr create --base dev --head "$branch" \
    --title "chore: sync main into dev (post-${v})" \
    --body "Brings the ${v} release merge on main back into dev."
fi
# A PR opened with GITHUB_TOKEN starts no workflows, so run the
# checks dev requires on its branch.
gh workflow run code-checks.yml --ref "$branch"
gh workflow run pr-clean.yml --ref "$branch"
echo "Opened or retained the main into dev sync PR (post-${v})."
