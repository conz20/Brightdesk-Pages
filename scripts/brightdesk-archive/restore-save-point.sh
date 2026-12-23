#!/usr/bin/env bash
# Prepare "go back to a save point" for one Brightdesk repository.
#
# It never changes an existing branch. It reads one save point from
# Brightdesk-Archives, makes ONE new commit on top of the repository's current
# branch whose files are exactly the save point's files, and pushes that commit
# to a NEW branch (restore/...). The workflow then opens a pull request; nothing
# changes until the owner merges it. Newer work stays in the history, so a
# restore can itself be undone.
#
# Inputs (environment):
#   RESTORE_REPOSITORY  one of the repositories backed up by sync.sh
#   RESTORE_SAVE_POINT  a save-point ID in the form <yyyymmdd>T<hhmmss>Z-run<number>-attempt<number>,
#                       or "list" to print the available save points and stop
#   RESTORE_BRANCH      branch to restore (default: main)
#   ARCHIVE_URL         Brightdesk-Archives URL (default: GitHub)
#   SOURCE_URL          repository URL (default: GitHub, conz20/<repository>)
#   ARCHIVE_READ_TOKEN  read-only token for Brightdesk-Archives (optional for local URLs)
#   SOURCE_WRITE_TOKEN  token that may push a new branch to the repository (optional for local URLs)
#   RESTORE_RUN_ID      unique suffix for the new branch (default: GITHUB_RUN_ID)
#   RESTORE_OUTPUT_DIR  where to write pr-title.txt, pr-body.md and branch.txt
#   RESTORE_PICK        empty (exact save point) or "at-or-before": used for "All 28
#                       repositories", where a repository that did not change has no
#                       save point of that exact name. Its newest save point on or
#                       before the chosen time is used, or it is skipped if it has none.
set -Eeuo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repository="${RESTORE_REPOSITORY:-}"
save_point="${RESTORE_SAVE_POINT:-}"
branch="${RESTORE_BRANCH:-main}"
run_id="${RESTORE_RUN_ID:-${GITHUB_RUN_ID:-local}}"
out="${RESTORE_OUTPUT_DIR:-${RUNNER_TEMP:-/tmp}/brightdesk-restore-output}"
pick="${RESTORE_PICK:-}"

fail() { echo "::error::$1" >&2; exit 1; }

# The allowlist is the backup's own repository list, so only backed-up repositories qualify.
mapfile -t allowed < <(sed -n '/^repos=(/,/^)/p' "$here/sync.sh" | sed '1d;$d' | tr -s ' ' '\n' | sed '/^$/d')
[[ "${#allowed[@]}" -ge 1 ]] || fail "Could not read the backed-up repository list from sync.sh."
known=false
for name in "${allowed[@]}"; do [[ "$name" == "$repository" ]] && known=true; done
[[ "$known" == true ]] || fail "Repository '$repository' is not one of the backed-up repositories."

if [[ "$save_point" != list && ! "$save_point" =~ ^[0-9]{8}T[0-9]{6}Z-run[0-9]+-attempt[0-9]+$ ]]; then
  fail "Save point must be a save-point ID from the 'list' option (date, time, run and attempt), or 'list'."
fi
git check-ref-format --branch "$branch" >/dev/null 2>&1 || fail "Branch name '$branch' is not valid."
[[ "$run_id" =~ ^[A-Za-z0-9._-]+$ ]] || fail "Run ID '$run_id' is not valid."
[[ -z "$pick" || "$pick" == at-or-before ]] || fail "RESTORE_PICK must be empty or 'at-or-before'."

archive_url="${ARCHIVE_URL:-https://github.com/conz20/Brightdesk-Archives.git}"
source_url="${SOURCE_URL:-https://github.com/conz20/$repository.git}"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Tokens are read from the environment by askpass helpers; they never appear in
# URLs, Git config, files or logs.
cat > "$work/archive-askpass.sh" <<'ASKPASS'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$ARCHIVE_READ_TOKEN" ;;
  *) exit 1 ;;
esac
ASKPASS
cat > "$work/source-askpass.sh" <<'ASKPASS'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$SOURCE_WRITE_TOKEN" ;;
  *) exit 1 ;;
esac
ASKPASS
chmod 700 "$work/archive-askpass.sh" "$work/source-askpass.sh"

git init -q --bare "$work/repo.git"
archive_git() { GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/repo.git" "$@"; }
source_git() { GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/repo.git" "$@"; }

prefix="refs/archive/$repository/snapshots"

if [[ "$save_point" == list ]]; then
  archive_git ls-remote "$archive_url" "$prefix/*/heads/$branch" > "$work/list.txt" ||
    fail "Could not read save points from Brightdesk-Archives."
  echo "Save points for $repository ($branch), oldest first:"
  if [[ ! -s "$work/list.txt" ]]; then
    echo "  none yet"
  else
    sed -E "s#^([0-9a-f]+)[[:space:]]+$prefix/([^/]+)/heads/.*#  \2  \1#" "$work/list.txt" | sort
  fi
  exit 0
fi

mkdir -p "$out"
if [[ "$pick" == at-or-before ]]; then
  # Save-point IDs start with a fixed-width UTC time, so comparing that part as
  # text orders them by time.
  archive_git ls-remote "$archive_url" "$prefix/*/heads/$branch" > "$work/list.txt" ||
    fail "Could not read save points from Brightdesk-Archives."
  wanted_time="${save_point%%-*}"
  chosen=""
  while read -r id; do
    [[ "$id" =~ ^[0-9]{8}T[0-9]{6}Z-run[0-9]+-attempt[0-9]+$ ]] || continue
    if [[ ! "${id%%-*}" > "$wanted_time" ]]; then chosen="$id"; fi
  done < <(sed -E "s#^[0-9a-f]+[[:space:]]+$prefix/([^/]+)/heads/.*#\1#" "$work/list.txt" | sort)
  if [[ -z "$chosen" ]]; then
    echo "NO SAVE POINT: $repository $branch has no save point on or before $save_point; skipped."
    : > "$out/nothing-to-restore"
    exit 0
  fi
  echo "Using save point $chosen for $repository (newest on or before $save_point)."
  save_point="$chosen"
fi

saved_ref="$prefix/$save_point/heads/$branch"
archive_git fetch -q --no-tags "$archive_url" "+$saved_ref:refs/restore/saved" ||
  fail "Save point $save_point has no '$branch' for $repository in Brightdesk-Archives."
saved_sha="$(git -C "$work/repo.git" rev-parse refs/restore/saved)"

source_git fetch -q --no-tags --depth 1 "$source_url" "+refs/heads/$branch:refs/restore/current" ||
  fail "Could not read branch '$branch' of $repository."
current_sha="$(git -C "$work/repo.git" rev-parse refs/restore/current)"

saved_tree="$(git -C "$work/repo.git" rev-parse "$saved_sha^{tree}")"
current_tree="$(git -C "$work/repo.git" rev-parse "$current_sha^{tree}")"
mkdir -p "$out"
if [[ "$saved_tree" == "$current_tree" ]]; then
  echo "NOTHING TO RESTORE: $repository $branch already has exactly the files of save point $save_point."
  : > "$out/nothing-to-restore"
  exit 0
fi

new_branch="restore/$branch-to-$save_point-run$run_id"
git check-ref-format --branch "$new_branch" >/dev/null 2>&1 || fail "Could not form a valid restore branch name."

message="$(printf 'Restore %s to save point %s\n\nFiles are now exactly those of save point %s (commit %s).\nThe previous %s (commit %s) stays in this history, so this restore can be undone.\n' \
  "$branch" "$save_point" "$save_point" "$saved_sha" "$branch" "$current_sha")"
restore_sha="$(GIT_AUTHOR_NAME='Brightdesk Archive restore' GIT_AUTHOR_EMAIL='restore@invalid' \
  GIT_COMMITTER_NAME='Brightdesk Archive restore' GIT_COMMITTER_EMAIL='restore@invalid' \
  git -C "$work/repo.git" commit-tree "$saved_tree" -p "$current_sha" -m "$message")"

# Check before pushing: the new commit's files equal the save point's, and its parent is the current branch.
[[ "$(git -C "$work/repo.git" rev-parse "$restore_sha^{tree}")" == "$saved_tree" ]] || fail "Restore commit does not match the save point."
[[ "$(git -C "$work/repo.git" rev-parse "$restore_sha^")" == "$current_sha" ]] || fail "Restore commit is not on top of the current branch."

# Compared from the current branch to the restore commit:
#   D = a file that exists now but not at the save point (it will be removed)
#   A = a file from the save point that is missing now (it will come back)
#   M = a file whose contents go back to the save point's version
git -C "$work/repo.git" diff --name-status --no-renames "$current_sha" "$restore_sha" > "$work/changes.txt"
removed="$(grep -c '^D' "$work/changes.txt" || true)"
brought_back="$(grep -c '^A' "$work/changes.txt" || true)"
changed="$(grep -c '^M' "$work/changes.txt" || true)"

# A new branch only: never overwrite an existing branch, never force.
if source_git ls-remote --exit-code "$source_url" "refs/heads/$new_branch" >/dev/null 2>&1; then
  fail "Branch $new_branch already exists; nothing was changed."
fi
source_git push -q "$source_url" "$restore_sha:refs/heads/$new_branch" ||
  fail "Could not push the restore branch. Check that the Brightdesk App may write to $repository."

printf '%s\n' "$new_branch" > "$out/branch.txt"
printf 'Go back to save point %s (%s)\n' "$save_point" "$branch" > "$out/pr-title.txt"
{
  printf 'Merging this makes `%s` exactly match save point **%s** from Brightdesk-Archives.\n\n' "$branch" "$save_point"
  printf '| | |\n| --- | --- |\n'
  printf '| Files changed back | %s |\n' "$changed"
  printf '| Newer files that will be removed | %s |\n' "$removed"
  printf '| Files that will come back | %s |\n' "$brought_back"
  printf '| Save point commit | `%s` |\n' "$saved_sha"
  printf '| Current commit (kept in history) | `%s` |\n\n' "$current_sha"
  printf 'Nothing changes until this pull request is merged. Newer work is not deleted: it stays in the history and in Brightdesk-Archives, so this can be undone. Close the pull request to cancel.\n'
} > "$out/pr-body.md"
echo "PREPARED: $new_branch ($changed changed, $removed removed, $brought_back brought back)"
