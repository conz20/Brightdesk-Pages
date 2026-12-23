#!/usr/bin/env bash
# Save the issues, pull requests and comments of every backed-up repository in
# Brightdesk-Archives.
#
# Code is mirrored by sync.sh into refs/archive/. These records are kept apart,
# under refs/brightdesk-records/<repository>/latest, so the code checks are not
# affected. Each repository keeps its own history: a change adds a new commit on
# top of the previous one, so older records are never lost, and nothing is ever
# force-pushed. Unchanged records add nothing.
#
# Everything is read first; if any request fails, nothing is saved. The public
# log shows counts only, never issue or comment text.
#
# Inputs (environment):
#   RECORDS_TOKEN   read-only token for issues and pull requests (used by gh)
#   RECORDS_FETCH   program that prints all pages of an API path as one JSON
#                   array (default: gh api --paginate); tests use a stand-in
#   ARCHIVE_URL     Brightdesk-Archives URL (default: SSH, using GIT_SSH_COMMAND)
#   RECORDS_STAMP   time written into commit messages (default: now, UTC)
set -Eeuo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
archive_url="${ARCHIVE_URL:-git@github.com:conz20/Brightdesk-Archives.git}"
stamp="${RECORDS_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
owner=conz20

fail() { echo "::error::$1" >&2; exit 1; }

mapfile -t repos < <(sed -n '/^repos=(/,/^)/p' "$here/sync.sh" | sed '1d;$d' | tr -s ' ' '\n' | sed '/^$/d')
[[ "${#repos[@]}" -eq 28 ]] || fail "Expected 28 backed-up repositories in sync.sh, found ${#repos[@]}."
for name in "${repos[@]}"; do
  [[ "$name" =~ ^Brightdesk-[A-Za-z-]+$ && "$name" != Brightdesk-Archives ]] || fail "Unexpected repository in sync.sh."
done

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

fetch() {
  if [[ -n "${RECORDS_FETCH:-}" ]]; then
    "$RECORDS_FETCH" "$1"
  else
    GH_TOKEN="${RECORDS_TOKEN:?RECORDS_TOKEN is required}" gh api --paginate "$1" --jq '.[]' | jq -s .
  fi
}

# 1. Read everything first.
for repo in "${repos[@]}"; do
  dir="$work/records/$repo"
  mkdir -p "$dir"
  for kind in "issues:issues?state=all&per_page=100" \
              "issue-comments:issues/comments?per_page=100" \
              "pull-requests:pulls?state=all&per_page=100" \
              "review-comments:pulls/comments?per_page=100"; do
    file="${kind%%:*}"
    api="repos/$owner/$repo/${kind#*:}"
    if ! fetch "$api" > "$work/raw.json" 2> "$work/fetch.err"; then
      fail "Could not read the GitHub records of one repository; nothing was saved."
    fi
    jq -e 'type == "array"' "$work/raw.json" > /dev/null 2>&1 ||
      fail "GitHub returned an unexpected answer; nothing was saved."
    jq 'sort_by(.id)' "$work/raw.json" > "$dir/$file.json"
  done
done

# 2. Make one commit per repository, on top of what Archives already holds.
git init -q --bare "$work/repo.git"
g() { git -C "$work/repo.git" "$@"; }
git ls-remote "$archive_url" 'refs/brightdesk-records/*/latest' > "$work/remote.txt" ||
  fail "Could not read Brightdesk-Archives."

changed=0
push_specs=()
for repo in "${repos[@]}"; do
  ref="refs/brightdesk-records/$repo/latest"
  blobs=""
  for file in issue-comments issues pull-requests review-comments; do
    blob="$(git -C "$work/repo.git" hash-object -w "$work/records/$repo/$file.json")"
    blobs+="100644 blob $blob	$file.json"$'\n'
  done
  tree="$(printf '%s' "$blobs" | g mktree)"
  previous="$(awk -v r="$ref" '$2 == r { print $1 }' "$work/remote.txt")"
  parent_args=()
  if [[ -n "$previous" ]]; then
    g fetch -q --no-tags "$archive_url" "$ref:refs/previous/$repo" || fail "Could not read earlier records."
    [[ "$(g rev-parse "$previous^{tree}")" == "$tree" ]] && continue
    parent_args=(-p "$previous")
  fi
  commit="$(GIT_AUTHOR_NAME='Brightdesk Archive records' GIT_AUTHOR_EMAIL='records@invalid' \
    GIT_COMMITTER_NAME='Brightdesk Archive records' GIT_COMMITTER_EMAIL='records@invalid' \
    g commit-tree "$tree" "${parent_args[@]}" -m "Records saved $stamp")"
  g update-ref "refs/new/$repo" "$commit"
  push_specs+=("refs/new/$repo:$ref")
  changed=$((changed + 1))
done

# 3. Save the changed ones in one push (fast-forward only), then read them back.
if [[ "${#push_specs[@]}" -gt 0 ]]; then
  g push -q --atomic "$archive_url" "${push_specs[@]}" || fail "Could not save the records in Brightdesk-Archives."
  git ls-remote "$archive_url" 'refs/brightdesk-records/*/latest' > "$work/after.txt" || fail "Could not read back the records."
  for spec in "${push_specs[@]}"; do
    want="$(g rev-parse "${spec%%:*}")"
    awk -v r="${spec#*:}" -v w="$want" '$2 == r && $1 == w { found=1 } END { exit !found }' "$work/after.txt" ||
      fail "A saved record did not read back correctly."
  done
fi

echo "Issues, pull requests and comments saved for all ${#repos[@]} repositories. Changed: $changed of ${#repos[@]}."
