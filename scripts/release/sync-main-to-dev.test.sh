#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null
sync_script="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)/sync-main-to-dev.sh"
here=$(mktemp -d "${TMPDIR:-/tmp}/simplyfpl-sync.XXXXXXXX")
trap 'rm -rf -- "$here"' EXIT
cd "$here"
mkdir synth-bin
export PATH="$here/synth-bin:$PATH" GH_LOG="$here/gh.log" GH_PR_STATE="$here/pr-created"
cat > synth-bin/gh <<'SH'
#!/bin/bash
printf '%s\n' "$*" >>"$GH_LOG"
if [[ "$1 $2" == 'pr list' ]]; then
  if [[ -f "$GH_PR_STATE" ]]; then echo 123; fi
elif [[ "$1 $2" == 'pr create' ]]; then
  touch "$GH_PR_STATE"
fi
SH
chmod +x synth-bin/gh
git init -q --bare remote.git
git init -q --initial-branch=main setup
git -C setup config user.email test@example.com
git -C setup config user.name Fixture
git -C setup config commit.gpgsign false
git -C setup remote add origin "$here/remote.git"
echo common >setup/base
git -C setup add base
git -C setup commit -qm common
git -C setup branch dev
echo release >setup/release
git -C setup add release
git -C setup commit -qm release
git -C setup tag v0.2.0
tag="$(git -C setup rev-parse v0.2.0)"
echo later >setup/later
git -C setup add later
git -C setup commit -qm later
later="$(git -C setup rev-parse HEAD)"
git -C setup checkout -q dev
echo dev >setup/dev-only
git -C setup add dev-only
git -C setup commit -qm dev
git -C setup push -q origin main dev refs/tags/v0.2.0
git --git-dir=remote.git symbolic-ref HEAD refs/heads/main
git clone -q remote.git scratch
git -C scratch config user.email test@example.com
git -C scratch config user.name Fixture
git -C scratch config commit.gpgsign false
export RELEASE_VERSION=v0.2.0
name=chore/sync-main-v0.2.0
(cd scratch; bash "$sync_script")
git --git-dir=remote.git merge-base --is-ancestor "$tag" "refs/heads/$name"
if git --git-dir=remote.git merge-base --is-ancestor "$later" "refs/heads/$name"; then echo 'Unreleased main change was synced' >&2; exit 1; fi
grep -q '^pr create ' "$GH_LOG"
grep -q '^workflow run code-checks.yml ' "$GH_LOG"
echo 'PASS: new branch uses exact tag, not newer main; opens PR and dispatches checks'
echo human >scratch/human
git -C scratch add human
git -C scratch commit -qm human
git -C scratch push -q origin "HEAD:$name"
original="$(git --git-dir=remote.git rev-parse "refs/heads/$name")"
(cd scratch; bash "$sync_script")
[[ $(git --git-dir=remote.git rev-parse "refs/heads/$name") == "$original" ]]
[[ $(grep -c '^pr create ' "$GH_LOG") == 1 ]]
echo 'PASS: existing PR and human change preserved'
git --git-dir=remote.git update-ref "refs/heads/$name" refs/heads/dev
if (cd scratch; bash "$sync_script"); then echo 'Should reject unexpected existing branch' >&2; exit 1; fi
[[ $(git --git-dir=remote.git rev-parse "refs/heads/$name") == $(git --git-dir=remote.git rev-parse refs/heads/dev) ]]
echo 'PASS: unrelated branch fails closed without a push'
git -C scratch push -q origin "$original:refs/heads/dev"
before="$(wc -l < "$GH_LOG")"
(cd scratch; bash "$sync_script")
[[ "$before" == "$(wc -l < "$GH_LOG")" ]]
echo 'PASS: tag already on dev is a no-op'
