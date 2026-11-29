#!/usr/bin/env bash
set -Eeuo pipefail

: "${RUNNER_TEMP:?RUNNER_TEMP is required}"
: "${GITHUB_STEP_SUMMARY:?GITHUB_STEP_SUMMARY is required}"
: "${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}"
: "${GITHUB_RUN_ATTEMPT:?GITHUB_RUN_ATTEMPT is required}"

if [[ -z "${SOURCE_READ_TOKEN:-}" || -z "${ARCHIVE_WRITE_TOKEN:-}" ]]; then
  echo "::error::Configure BRIGHTDESK_ARCHIVE_SOURCE_READ_TOKEN and BRIGHTDESK_ARCHIVE_WRITE_TOKEN in Brightdesk-Pages Actions secrets."
  exit 1
fi

work="$RUNNER_TEMP/brightdesk-archive"
rm -rf "$work"
mkdir -p "$work"
trap 'rm -rf "$work"' EXIT

# Askpass reads credentials from the process environment. Tokens are never
# written to disk, URLs, Git config, outputs or workflow logs.
cat > "$work/source-askpass.sh" <<'ASKPASS'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$SOURCE_READ_TOKEN" ;;
  *) exit 1 ;;
esac
ASKPASS
cat > "$work/archive-askpass.sh" <<'ASKPASS'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$ARCHIVE_WRITE_TOKEN" ;;
  *) exit 1 ;;
esac
ASKPASS
chmod 700 "$work/source-askpass.sh" "$work/archive-askpass.sh"

repos=(
  Brightdesk-suite Brightdesk-Pages Brightdesk-Sheets Brightdesk-Decks
  Brightdesk-Notes Brightdesk-Database Brightdesk-Forms Brightdesk-AI
  Brightdesk-Lists Brightdesk-Planner Brightdesk-To-Do Brightdesk-Workspace
  Brightdesk-Fonts Brightdesk-Localization Brightdesk-Engine
  Brightdesk-Design-System Brightdesk-Common-Libs Brightdesk-Common-Actions
  Brightdesk-Developer-Tools Brightdesk-Extensions Brightdesk-Wiki
  Brightdesk-Release-Tools Brightdesk-Services Brightdesk-Type-Preview
  Brightdesk-Assets Brightdesk-Printing Brightdesk-Voice
)

private_repos=(
  Brightdesk-Notes Brightdesk-AI Brightdesk-Lists Brightdesk-Fonts
  Brightdesk-Localization Brightdesk-Engine Brightdesk-Common-Libs
  Brightdesk-Common-Actions Brightdesk-Developer-Tools
  Brightdesk-Release-Tools Brightdesk-Services Brightdesk-Type-Preview
  Brightdesk-Printing Brightdesk-Voice
)

is_private_repo() {
  local candidate="$1"
  local private_repo
  for private_repo in "${private_repos[@]}"; do
    if [[ "$candidate" == "$private_repo" ]]; then
      return 0
    fi
  done
  return 1
}

# Include the workflow run and retry number so concurrent/manual reruns never
# reuse a snapshot namespace. Earlier snapshots remain immutable.
stamp="$(date -u +%Y%m%dT%H%M%SZ)-run${GITHUB_RUN_ID}-attempt${GITHUB_RUN_ATTEMPT}"
printf '## Brightdesk archive sync %s\n\n' "$stamp" >> "$GITHUB_STEP_SUMMARY"

source_base="https://github.com/conz20"
archive_url="https://github.com/conz20/Brightdesk-Archives.git"
only_changed="${ONLY_CHANGED:-false}"
declare -A changed_lookup=()
changed_repos=()

# Scheduled fast-check mode compares source branch/tag SHAs with the archive's
# stable refs before cloning. Unchanged repositories create no new snapshots.
if [[ "$only_changed" == "true" ]]; then
  echo "::group::Checking source refs for changes"
  scan_failures=0

  for repo in "${repos[@]}"; do
    source_url="$source_base/$repo.git"
    source_refs="$work/$repo.source-refs"
    archive_refs="$work/$repo.archive-stable-refs"

    if is_private_repo "$repo"; then
      if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git ls-remote --refs "$source_url" 'refs/heads/*' 'refs/tags/*' > "$source_refs"; then
        echo "::error::Could not inspect current source refs for $repo."
        scan_failures=$((scan_failures + 1))
        continue
      fi
    elif ! GIT_TERMINAL_PROMPT=0 git ls-remote --refs "$source_url" 'refs/heads/*' 'refs/tags/*' > "$source_refs"; then
      echo "::error::Could not inspect current source refs for $repo."
      scan_failures=$((scan_failures + 1))
      continue
    fi

    if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git ls-remote --refs "$archive_url" "refs/archive/$repo/heads/*" "refs/archive/$repo/tags/*" > "$archive_refs"; then
      echo "::error::Could not inspect stable archive refs for $repo."
      scan_failures=$((scan_failures + 1))
      continue
    fi

    source_count="$(wc -l < "$source_refs" | tr -d '[:space:]')"
    if (( source_count == 0 )); then
      echo "::error::No source branches or tags were returned for $repo; cannot safely declare it unchanged."
      scan_failures=$((scan_failures + 1))
      continue
    fi

    declare -A archived_refs=()
    while read -r sha ref; do
      [[ -n "$ref" ]] || continue
      archived_refs["$ref"]="$sha"
    done < "$archive_refs"

    repo_changed=false
    while read -r sha source_ref; do
      [[ -n "$source_ref" ]] || continue
      case "$source_ref" in
        refs/heads/*) stable_ref="refs/archive/$repo/heads/${source_ref#refs/heads/}" ;;
        refs/tags/*) stable_ref="refs/archive/$repo/tags/${source_ref#refs/tags/}" ;;
        *) continue ;;
      esac
      if [[ "${archived_refs[$stable_ref]:-}" != "$sha" ]]; then
        repo_changed=true
        break
      fi
    done < "$source_refs"
    unset archived_refs

    if [[ "$repo_changed" == "true" ]]; then
      changed_lookup["$repo"]=true
      changed_repos+=("$repo")
      printf -- '- CHANGED: %s (source refs differ from archive)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    else
      printf -- '- UNCHANGED: %s (no clone or snapshot needed)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    fi
  done

  if (( scan_failures > 0 )); then
    echo "::endgroup::"
    echo "::error::$scan_failures repository ref check(s) failed. No repository was reported fully unchanged."
    exit 1
  fi

  if (( ${#changed_repos[@]} == 0 )); then
    echo "No source changes detected; no clones, pushes or new snapshots created."
    printf '\n- Repositories checked: 27\n- Repositories changed: 0\n- Git clone and snapshot work: skipped (no changes)\n' >> "$GITHUB_STEP_SUMMARY"
    echo "::endgroup::"
    exit 0
  fi

  echo "Changed repositories: ${changed_repos[*]}"
  echo "::endgroup::"
fi

failures=0
succeeded=0
unchanged=0

for repo in "${repos[@]}"; do
  echo "::group::Archiving $repo"
  dir="$work/$repo.git"
  rm -rf "$dir"

  if [[ "$only_changed" == "true" && "${changed_lookup[$repo]:-false}" != "true" ]]; then
    echo "No ref changes for $repo; clone and snapshot skipped."
    unchanged=$((unchanged + 1))
    printf -- '- UNCHANGED: %s (no clone or snapshot created)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    echo "::endgroup::"
    continue
  fi

  if is_private_repo "$repo"; then
    if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git clone --bare --quiet "$source_base/$repo.git" "$dir"; then
      echo "::error::Could not clone $repo. Existing archive refs were not intentionally deleted."
      printf -- '- FAILED: %s (clone)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  elif ! GIT_TERMINAL_PROMPT=0 git clone --bare --quiet "$source_base/$repo.git" "$dir"; then
    echo "::error::Could not clone $repo. Existing archive refs were not intentionally deleted."
    printf -- '- FAILED: %s (clone)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  # Fetch every Git LFS payload referenced by every source ref. A mirror of
  # Git pointer files alone is not a complete backup.
  lfs_list="$work/$repo.lfs-files"
  if is_private_repo "$repo"; then
    if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs ls-files --all > "$lfs_list"; then
      echo "::error::Could not enumerate Git LFS files for $repo."
      printf -- '- FAILED: %s (LFS inventory)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  elif ! git -C "$dir" lfs ls-files --all > "$lfs_list"; then
    echo "::error::Could not enumerate Git LFS files for $repo."
    printf -- '- FAILED: %s (LFS inventory)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi
  lfs_count="$(wc -l < "$lfs_list" | tr -d '[:space:]')"
  if (( lfs_count > 0 )); then
    if is_private_repo "$repo"; then
      if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs fetch --all origin; then
        echo "::error::Could not fetch all source Git LFS payloads for $repo."
        printf -- '- FAILED: %s (LFS source fetch)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
        failures=$((failures + 1))
        echo "::endgroup::"
        continue
      fi
    elif ! git -C "$dir" lfs fetch --all origin; then
      echo "::error::Could not fetch all source Git LFS payloads for $repo."
      printf -- '- FAILED: %s (LFS source fetch)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
    if ! git -C "$dir" lfs fsck --objects; then
      echo "::error::A source Git LFS payload failed its object check for $repo."
      printf -- '- FAILED: %s (LFS source integrity)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  fi

  # Verify the complete cloned Git object database before publishing refs.
  if ! git -C "$dir" fsck --full --no-reflogs > "$work/fsck-$repo.log" 2>&1; then
    echo "::error::Git object integrity check failed for $repo. No refs were pushed."
    printf -- '- FAILED: %s (git fsck)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  expected="$work/$repo.expected-refs"
  : > "$expected"
  while IFS= read -r ref; do
    [[ -n "$ref" ]] || continue
    short="${ref#refs/}"
    sha="$(git -C "$dir" rev-parse "$ref")"
    snapshot_ref="refs/archive/$repo/snapshots/$stamp/$short"
    if [[ "$ref" == refs/heads/* ]]; then
      stable_ref="refs/archive/$repo/heads/${ref#refs/heads/}"
    elif [[ "$ref" == refs/tags/* ]]; then
      stable_ref="refs/archive/$repo/tags/${ref#refs/tags/}"
    else
      continue
    fi
    git -C "$dir" update-ref "$snapshot_ref" "$sha"
    printf '%s %s\n' "$sha" "$stable_ref" >> "$expected"
    printf '%s %s\n' "$sha" "$snapshot_ref" >> "$expected"
  done < <(git -C "$dir" for-each-ref --format='%(refname)' refs/heads refs/tags)

  expected_count="$(wc -l < "$expected" | tr -d '[:space:]')"
  if (( expected_count == 0 )); then
    echo "::error::No source branches or tags were found for $repo. Nothing will be marked backed up."
    printf -- '- FAILED: %s (no source refs)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  # Stable refs may advance; timestamped snapshots are never force-pushed.
  # Deleted source refs are not pruned from the recovery archive.
  git -C "$dir" remote add archive "$archive_url"
  if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" push --quiet archive "+refs/heads/*:refs/archive/$repo/heads/*" "+refs/tags/*:refs/archive/$repo/tags/*" "refs/archive/$repo/snapshots/$stamp/*:refs/archive/$repo/snapshots/$stamp/*"; then
    echo "::error::Archive push failed for $repo. Existing archive refs were not intentionally deleted."
    printf -- '- FAILED: %s (push)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  # Upload every LFS object to the private Archive repository, then discard
  # the local cache and fetch the objects back from Archive to prove read-back.
  if (( lfs_count > 0 )); then
    if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs push --all archive; then
      echo "::error::Could not upload all Git LFS payloads for $repo to Brightdesk-Archives."
      printf -- '- FAILED: %s (LFS archive push)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
    lfs_objects="$(git -C "$dir" rev-parse --git-path lfs/objects)"
    rm -rf "$lfs_objects"
    mkdir -p "$lfs_objects"
    if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs fetch --all archive; then
      echo "::error::Could not read back all archived Git LFS payloads for $repo."
      printf -- '- FAILED: %s (LFS archive read-back)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
    if ! git -C "$dir" lfs fsck --objects; then
      echo "::error::An archived Git LFS payload failed its read-back integrity check for $repo."
      printf -- '- FAILED: %s (LFS archive integrity)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  fi

  # Verify every ref written by this run by exact name and object SHA.
  actual="$work/$repo.actual-refs"
  if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" ls-remote --refs archive "refs/archive/$repo/*" > "$actual"; then
    echo "::error::Could not read back archived refs for $repo."
    printf -- '- FAILED: %s (remote verification read)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  verify_failed=0
  while read -r expected_sha expected_ref; do
    [[ -n "$expected_ref" ]] || continue
    actual_sha="$(awk -v target="$expected_ref" '$2 == target { print $1; exit }' "$actual")"
    if [[ "$actual_sha" != "$expected_sha" ]]; then
      echo "::error::Archived ref verification failed for $repo: $expected_ref"
      verify_failed=1
    fi
  done < "$expected"

  if (( verify_failed > 0 )); then
    printf -- '- FAILED: %s (remote ref SHA mismatch)\n' "$repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  printf -- '- OK: %s (%s refs verified by exact SHA; %s Git LFS files verified)\n' "$repo" "$expected_count" "$lfs_count" >> "$GITHUB_STEP_SUMMARY"
  succeeded=$((succeeded + 1))
  echo "::endgroup::"
done

{
  echo
  if [[ "$only_changed" == "true" ]]; then
    echo "- Repositories checked for changes: 27"
    echo "- Repositories changed and archived: ${#changed_repos[@]}"
    echo "- Repositories archived and SHA-verified: $succeeded"
    echo "- Unchanged repositories skipped: $unchanged"
  else
    echo "- Repositories archived and verified: $succeeded / 27"
  fi
  echo "- Repositories failed: $failures"
  echo "- Snapshot namespace: $stamp"
} >> "$GITHUB_STEP_SUMMARY"

if (( failures > 0 )); then
  echo "::error::$failures repository backup(s) failed. This run is not a complete portfolio backup."
  exit 1
fi

if [[ "$only_changed" == "true" ]]; then
  echo "All $succeeded changed source repositories were mirrored and every current-run archive ref was verified by exact SHA; $unchanged unchanged repositories were skipped."
else
  echo "All 27 source repositories (13 public and 14 private) were mirrored and every current-run archive ref was verified by exact SHA."
fi
