#!/usr/bin/env bash
# Print, as a JSON array, the repositories one "go back to a save point" run covers.
#
# RESTORE_REPOSITORY is either one backed-up repository or "All 28 repositories".
# The list always comes from the backup's own repository list in sync.sh, so
# Brightdesk-Archives and anything outside Brightdesk (such as AI-Feature-Hider)
# can never be chosen.
set -Eeuo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repository="${RESTORE_REPOSITORY:-}"

fail() { echo "::error::$1" >&2; exit 1; }

mapfile -t allowed < <(sed -n '/^repos=(/,/^)/p' "$here/sync.sh" | sed '1d;$d' | tr -s ' ' '\n' | sed '/^$/d')
[[ "${#allowed[@]}" -eq 28 ]] || fail "Expected 28 backed-up repositories in sync.sh, found ${#allowed[@]}."
for name in "${allowed[@]}"; do
  [[ "$name" =~ ^Brightdesk-[A-Za-z-]+$ ]] || fail "Unexpected repository name '$name' in sync.sh."
  [[ "$name" != Brightdesk-Archives ]] || fail "Brightdesk-Archives must never be restored into."
done

if [[ "$repository" == "All 28 repositories" ]]; then
  chosen=("${allowed[@]}")
else
  known=false
  for name in "${allowed[@]}"; do [[ "$name" == "$repository" ]] && known=true; done
  [[ "$known" == true ]] || fail "Repository '$repository' is not one of the backed-up repositories."
  chosen=("$repository")
fi

printf '%s\n' "${chosen[@]}" | jq -R . | jq -cs .
