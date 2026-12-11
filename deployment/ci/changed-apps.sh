#!/usr/bin/env bash
# Prints, as a JSON list, the apps whose images must be built again: those touched by any commit since the one given. All of them
# when no commit is given or history no longer holds it, or when a file that goes into every image was touched.
#
#   deployment/ci/changed-apps.sh <sha of the last deploy that passed>
set -euo pipefail

base="${1:-}"
apps=(api web mcp agent gas-keeper)
in_every_image='^(pnpm-workspace\.yaml|\.dockerignore|\.github/workflows/images\.yml|deployment/ci/)'

build_all=false
if [ -z "$base" ] || ! git merge-base --is-ancestor "$base" HEAD 2>/dev/null; then
  build_all=true
fi

files=""
if ! $build_all; then
  # Every commit's files, not the two ends compared: a change undone later may still be in an image that was pushed.
  # Tests are left out, as .dockerignore leaves them out of the images.
  files=$(git log --diff-merges=first-parent --name-only --pretty=format: "$base..HEAD" | grep -vE '^apps/[^/]+/test/' || true)
fi

touched() { grep -qE "$1" <<<"$files"; }

changed=()
for app in "${apps[@]}"; do
  paths="^apps/$app/"
  # The api has its own Dockerfile, in its folder; the others share one
  if [ "$app" != api ]; then paths="$paths|^deployment/docker/"; fi
  if $build_all || touched "$in_every_image" || touched "$paths"; then changed+=("$app"); fi
done

printf '%s\n' ${changed[@]+"${changed[@]}"} | jq -Rnc '[inputs | select(. != "")]'
