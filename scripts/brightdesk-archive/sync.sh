#!/usr/bin/env bash
set -Eeuo pipefail

: "${RUNNER_TEMP:?RUNNER_TEMP is required}"
: "${GITHUB_STEP_SUMMARY:?GITHUB_STEP_SUMMARY is required}"
: "${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}"
: "${GITHUB_RUN_ATTEMPT:?GITHUB_RUN_ATTEMPT is required}"

if [[ -z "${SOURCE_READ_TOKEN:-}" || -z "${ARCHIVE_SSH_KEY_PATH:-}" || ! -f "${ARCHIVE_SSH_KEY_PATH:-}" || -z "${GIT_SSH_COMMAND:-}" ]]; then
  echo "::error::The source-read App token or Archive-only SSH deploy key is unavailable. Check the Pages Actions secrets and the Archive deploy-key setup."
  exit 1
fi
work="$RUNNER_TEMP/brightdesk-archive"
rm -rf "$work"
mkdir -p "$work/results"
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
chmod 700 "$work/source-askpass.sh"

repos=(
  Brightdesk-suite Brightdesk-Pages Brightdesk-Sheets Brightdesk-Decks
  Brightdesk-Notes Brightdesk-Database Brightdesk-Forms Brightdesk-AI
  Brightdesk-Lists Brightdesk-Planner Brightdesk-To-Do Brightdesk-Workspace
  Brightdesk-Fonts Brightdesk-Localization Brightdesk-Engine
  Brightdesk-Design-System Brightdesk-Common-Libs Brightdesk-Common-Actions
  Brightdesk-Developer-Tools Brightdesk-Extensions Brightdesk-Wiki
  Brightdesk-Release-Tools Brightdesk-Services Brightdesk-Type-Preview
  Brightdesk-Assets Brightdesk-Printing Brightdesk-Voice Brightdesk-Resource-Delivery
)

# Keep this list in step with live GitHub visibility. A repository listed here is
# read with the App token and shown under a generic label in public logs.
private_repos=(
  Brightdesk-Lists
)

source_repo_count="${#repos[@]}"
private_source_repo_count="${#private_repos[@]}"
public_source_repo_count="$((source_repo_count - private_source_repo_count))"
portfolio_repo_count="$((source_repo_count + 1))"

if (( source_repo_count != 28 || private_source_repo_count != 1 || public_source_repo_count != 27 )); then
  echo "::error::The archive source inventory does not match the reviewed 28-repository working scope (27 public, 1 private). No backup was attempted."
  exit 1
fi

# The Archive receives private source code, so it must never be readable by the
# public. GitHub answers an unsigned Git request with 401 for a private repository.
archive_public_status="$(curl --disable --silent --output /dev/null --write-out '%{http_code}' --max-time 20 --retry 2 \
  'https://github.com/conz20/Brightdesk-Archives.git/info/refs?service=git-upload-pack' || true)"
if [[ "$archive_public_status" == "200" ]]; then
  echo "::error::Brightdesk-Archives is public but would receive private source code. No backup was attempted. Make it private again."
  exit 1
elif [[ "$archive_public_status" != "401" ]]; then
  echo "::error::The privacy of Brightdesk-Archives could not be confirmed. No backup was attempted."
  exit 1
fi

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

# Use stable generic labels for private repositories in public Actions logs.
repo_label() {
  local candidate="$1"
  local private_repo
  local index=0
  for private_repo in "${private_repos[@]}"; do
    index=$((index + 1))
    if [[ "$candidate" == "$private_repo" ]]; then
      printf 'Private source %02d' "$index"
      return 0
    fi
  done
  printf '%s' "$candidate"
}

# Git cannot hold both "work" and "work/new". When a source reuses a deleted
# name that way, the old stable ref blocks every later push. Remove only that
# blocking ref, and only when an earlier snapshot holds the same name and SHA.
clear_blocking_refs() {
  local bare_dir="$1" repo_name="$2" expected_refs="$3"
  local prefix="refs/archive/$repo_name/"
  local existing="$work/$repo_name.existing-refs"
  local blocking="$work/$repo_name.blocking-refs"
  local old_sha old_ref
  GIT_TERMINAL_PROMPT=0 git -C "$bare_dir" ls-remote --refs archive "$prefix*" > "$existing" 2> "$work/blocking-$repo_name.err" || return 1
  awk -v snapshots="${prefix}snapshots/" '
    function parent(ref) { return sub(/\/[^\/]*$/, "", ref) ? ref : "" }
    index($2, snapshots) == 1 { next }
    NR == FNR { wanted[$2] = 1; for (p = parent($2); p != ""; p = parent(p)) above[p] = 1; next }
    { hit = ($2 in above); for (p = parent($2); p != "" && !hit; p = parent(p)) hit = (p in wanted); if (hit) print $1, $2 }
  ' "$expected_refs" "$existing" > "$blocking" || return 1
  while read -r old_sha old_ref; do
    awk -v sha="$old_sha" -v start="${prefix}snapshots/" -v name="${old_ref#"$prefix"}" '
      $1 == sha && index($2, start) == 1 { rest = substr($2, length(start) + 1); sub(/^[^\/]*\//, "", rest); if (rest == name) found = 1 }
      END { exit !found }
    ' "$existing" || return 1
    GIT_TERMINAL_PROMPT=0 git -C "$bare_dir" push --quiet --force-with-lease="$old_ref:$old_sha" archive ":$old_ref" 2>> "$work/blocking-$repo_name.err" || return 1
  done < "$blocking"
}

# Include the workflow run and retry number so concurrent/manual reruns never
# reuse a snapshot namespace. Earlier snapshots remain immutable.
stamp="$(date -u +%Y%m%dT%H%M%SZ)-run${GITHUB_RUN_ID}-attempt${GITHUB_RUN_ATTEMPT}"
backup_time_utc="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
printf '## Brightdesk archive sync %s\n\n' "$stamp" >> "$GITHUB_STEP_SUMMARY"

source_base="https://github.com/conz20"
archive_url="git@github.com:conz20/Brightdesk-Archives.git"
readonly ARCHIVE_STATE_BRANCH="brightdesk-archive-state"
only_changed="${ONLY_CHANGED:-false}"
declare -A changed_lookup=()
changed_repos=()

# Scheduled fast-check mode compares source branch/tag SHAs with the archive's
# stable refs before cloning. Unchanged repositories create no new snapshots.
if [[ "$only_changed" == "true" ]]; then
  echo "::group::Checking source refs for changes"
  scan_failures=0

  for repo in "${repos[@]}"; do
    display_repo="$(repo_label "$repo")"
    source_url="$source_base/$repo.git"
    source_refs="$work/$repo.source-refs"
    archive_refs="$work/$repo.archive-stable-refs"

    if is_private_repo "$repo"; then
      if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git ls-remote --refs "$source_url" 'refs/heads/*' 'refs/tags/*' > "$source_refs" 2> "$work/source-ls-remote-$repo.err"; then
        echo "::error::Could not inspect current source refs for $display_repo."
        scan_failures=$((scan_failures + 1))
        continue
      fi
    elif ! GIT_TERMINAL_PROMPT=0 git ls-remote --refs "$source_url" 'refs/heads/*' 'refs/tags/*' > "$source_refs" 2> "$work/source-ls-remote-$repo.err"; then
      echo "::error::Could not inspect current source refs for $display_repo."
      scan_failures=$((scan_failures + 1))
      continue
    fi

    if ! GIT_TERMINAL_PROMPT=0 git ls-remote --refs "$archive_url" "refs/archive/$repo/heads/*" "refs/archive/$repo/tags/*" > "$archive_refs" 2> "$work/archive-ls-remote-$repo.err"; then
      echo "::error::Could not inspect stable archive refs for $display_repo."
      scan_failures=$((scan_failures + 1))
      continue
    fi

    source_count="$(wc -l < "$source_refs" | tr -d '[:space:]')"
    if (( source_count == 0 )); then
      echo "::error::No source branches or tags were returned for $display_repo; cannot safely declare it unchanged."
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
      printf -- '- CHANGED: %s (source refs differ from archive)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    else
      printf -- '- UNCHANGED: %s (no clone or snapshot needed)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    fi
  done

  if (( scan_failures > 0 )); then
    echo "::endgroup::"
    echo "::error::$scan_failures repository ref check(s) failed. No repository was reported fully unchanged."
    exit 1
  fi

  if (( ${#changed_repos[@]} == 0 )); then
    echo "No source changes detected; no clones, pushes or new snapshots created."
    printf '\n- Repositories checked: %s\n- Repositories changed: 0\n- Git clone and snapshot work: skipped (no changes)\n' "$source_repo_count" >> "$GITHUB_STEP_SUMMARY"
    echo "::endgroup::"
    exit 0
  fi

  echo "Changed source repositories: ${#changed_repos[@]}"
  echo "::endgroup::"
fi

failures=0
succeeded=0
unchanged=0

for repo in "${repos[@]}"; do
  display_repo="$(repo_label "$repo")"
  echo "::group::Archiving $display_repo"
  dir="$work/$repo.git"
  rm -rf "$dir"

  if [[ "$only_changed" == "true" && "${changed_lookup[$repo]:-false}" != "true" ]]; then
    echo "No ref changes for $display_repo; clone and snapshot skipped."
    unchanged=$((unchanged + 1))
    printf -- '- UNCHANGED: %s (no clone or snapshot created)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    echo "::endgroup::"
    continue
  fi

  if is_private_repo "$repo"; then
    if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git clone --bare --quiet "$source_base/$repo.git" "$dir" 2> "$work/clone-$repo.err"; then
      echo "::error::Could not clone $display_repo. Existing archive refs were not intentionally deleted."
      printf -- '- FAILED: %s (clone)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  elif ! GIT_TERMINAL_PROMPT=0 git clone --bare --quiet "$source_base/$repo.git" "$dir" 2> "$work/clone-$repo.err"; then
    echo "::error::Could not clone $display_repo. Existing archive refs were not intentionally deleted."
    printf -- '- FAILED: %s (clone)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  # Fetch every Git LFS payload referenced by every source ref. A mirror of
  # Git pointer files alone is not a complete backup.
  lfs_list="$work/$repo.lfs-files"
  if is_private_repo "$repo"; then
    if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs ls-files --all > "$lfs_list" 2> "$work/lfs-list-$repo.err"; then
      echo "::error::Could not enumerate Git LFS files for $display_repo."
      printf -- '- FAILED: %s (LFS inventory)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  elif ! git -C "$dir" lfs ls-files --all > "$lfs_list" 2> "$work/lfs-list-$repo.err"; then
    echo "::error::Could not enumerate Git LFS files for $display_repo."
    printf -- '- FAILED: %s (LFS inventory)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi
  lfs_count="$(wc -l < "$lfs_list" | tr -d '[:space:]')"
  if (( lfs_count > 0 )); then
    if is_private_repo "$repo"; then
      if ! GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs fetch --all origin 2> "$work/lfs-fetch-source-$repo.err"; then
        echo "::error::Could not fetch all source Git LFS payloads for $display_repo."
        printf -- '- FAILED: %s (LFS source fetch)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
        failures=$((failures + 1))
        echo "::endgroup::"
        continue
      fi
    elif ! git -C "$dir" lfs fetch --all origin 2> "$work/lfs-fetch-source-$repo.err"; then
      echo "::error::Could not fetch all source Git LFS payloads for $display_repo."
      printf -- '- FAILED: %s (LFS source fetch)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
    if ! git -C "$dir" lfs fsck --objects > "$work/lfs-fsck-$repo.log" 2>&1; then
      echo "::error::A source Git LFS payload failed its object check for $display_repo."
      printf -- '- FAILED: %s (LFS source integrity)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  fi

  # Verify the complete cloned Git object database before publishing refs.
  if ! git -C "$dir" fsck --full --no-reflogs > "$work/fsck-$repo.log" 2>&1; then
    echo "::error::Git object integrity check failed for $display_repo. No refs were pushed."
    printf -- '- FAILED: %s (git fsck)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  expected="$work/$repo.expected-refs"
  : > "$expected"
  while IFS= read -r ref; do
    [[ -n "$ref" ]] || continue
    short="${ref#refs/}"
    sha="$(git -C "$dir" rev-parse "$ref" 2> "$work/rev-parse-$repo.err")"
    snapshot_ref="refs/archive/$repo/snapshots/$stamp/$short"
    if [[ "$ref" == refs/heads/* ]]; then
      stable_ref="refs/archive/$repo/heads/${ref#refs/heads/}"
    elif [[ "$ref" == refs/tags/* ]]; then
      stable_ref="refs/archive/$repo/tags/${ref#refs/tags/}"
    else
      continue
    fi
    git -C "$dir" update-ref "$snapshot_ref" "$sha" 2> "$work/update-ref-$repo.err"
    printf '%s %s\n' "$sha" "$stable_ref" >> "$expected"
    printf '%s %s\n' "$sha" "$snapshot_ref" >> "$expected"
  done < <(git -C "$dir" for-each-ref --format='%(refname)' refs/heads refs/tags)

  expected_count="$(wc -l < "$expected" | tr -d '[:space:]')"
  if (( expected_count == 0 )); then
    echo "::error::No source branches or tags were found for $display_repo. Nothing will be marked backed up."
    printf -- '- FAILED: %s (no source refs)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  # Stable refs may advance; timestamped snapshots are never force-pushed.
  # Deleted source refs are not pruned from the recovery archive.
  git -C "$dir" remote add archive "$archive_url"
  if ! clear_blocking_refs "$dir" "$repo" "$expected"; then
    echo "::error::An older archived branch or tag name blocks $display_repo and is not safely held in a snapshot. Nothing was removed without a saved copy."
    printf -- '- FAILED: %s (branch name conflict)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi
  if ! GIT_TERMINAL_PROMPT=0 git -C "$dir" push --quiet archive "+refs/heads/*:refs/archive/$repo/heads/*" "+refs/tags/*:refs/archive/$repo/tags/*" "refs/archive/$repo/snapshots/$stamp/*:refs/archive/$repo/snapshots/$stamp/*" 2> "$work/archive-push-$repo.err"; then
    echo "::error::Archive push failed for $display_repo. Existing archive refs were not intentionally deleted."
    printf -- '- FAILED: %s (push)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  # Upload every LFS object to the private Archive repository, then discard
  # the local cache and fetch the objects back from Archive to prove read-back.
  if (( lfs_count > 0 )); then
    if ! GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs push --all archive 2> "$work/lfs-push-archive-$repo.err"; then
      echo "::error::Could not upload all Git LFS payloads for $display_repo to Brightdesk-Archives."
      printf -- '- FAILED: %s (LFS archive push)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
    lfs_objects="$(git -C "$dir" rev-parse --git-path lfs/objects)"
    rm -rf "$lfs_objects"
    mkdir -p "$lfs_objects"
    if ! GIT_TERMINAL_PROMPT=0 git -C "$dir" lfs fetch --all archive 2> "$work/lfs-fetch-archive-$repo.err"; then
      echo "::error::Could not read back all archived Git LFS payloads for $display_repo."
      printf -- '- FAILED: %s (LFS archive read-back)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
    if ! git -C "$dir" lfs fsck --objects > "$work/lfs-fsck-$repo.log" 2>&1; then
      echo "::error::An archived Git LFS payload failed its read-back integrity check for $display_repo."
      printf -- '- FAILED: %s (LFS archive integrity)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
      failures=$((failures + 1))
      echo "::endgroup::"
      continue
    fi
  fi

  # Verify every ref written by this run by exact name and object SHA.
  actual="$work/$repo.actual-refs"
  if ! GIT_TERMINAL_PROMPT=0 git -C "$dir" ls-remote --refs archive "refs/archive/$repo/*" > "$actual" 2> "$work/archive-verify-ls-remote-$repo.err"; then
    echo "::error::Could not read back archived refs for $display_repo."
    printf -- '- FAILED: %s (remote verification read)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  verify_failed=0
  while read -r expected_sha expected_ref; do
    [[ -n "$expected_ref" ]] || continue
    actual_sha="$(awk -v target="$expected_ref" '$2 == target { print $1; exit }' "$actual")"
    if [[ "$actual_sha" != "$expected_sha" ]]; then
      echo "::error::Archived ref verification failed for $display_repo. Exact ref name or SHA did not match."
      verify_failed=1
    fi
  done < "$expected"

  if (( verify_failed > 0 )); then
    printf -- '- FAILED: %s (remote ref SHA mismatch)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  # Fetch the exact refs into a fresh bare repository so object integrity is
  # verified from Archive, not only from the source clone that performed push.
  verify_dir="$work/$repo.archive-readback.git"
  rm -rf "$verify_dir"
  if ! git init --bare --quiet "$verify_dir"; then
    echo "::error::Could not initialise a fresh Archive read-back repository for $display_repo."
    printf -- '- FAILED: %s (remote object verification setup)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi
  git -C "$verify_dir" remote add archive "$archive_url"
  verify_refspecs=()
  while read -r expected_sha expected_ref; do
    [[ -n "$expected_ref" ]] || continue
    verify_suffix="${expected_ref#refs/archive/$repo/}"
    verify_refspecs+=("+$expected_ref:refs/verify/$verify_suffix")
  done < "$expected"
  if ! GIT_TERMINAL_PROMPT=0 git -C "$verify_dir" fetch --no-tags --quiet archive "${verify_refspecs[@]}" 2> "$work/archive-readback-fetch-$repo.err"; then
    echo "::error::Could not fetch the newly written Archive objects for $display_repo."
    printf -- '- FAILED: %s (remote object read-back)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi
  if ! git -C "$verify_dir" fsck --full --no-reflogs > "$work/archive-readback-fsck-$repo.log" 2>&1; then
    echo "::error::Fresh Archive read-back object integrity failed for $display_repo."
    printf -- '- FAILED: %s (remote object integrity)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi
  while read -r expected_sha expected_ref; do
    [[ -n "$expected_ref" ]] || continue
    verify_suffix="${expected_ref#refs/archive/$repo/}"
    verify_sha="$(git -C "$verify_dir" rev-parse "refs/verify/$verify_suffix" 2>/dev/null || true)"
    if [[ "$verify_sha" != "$expected_sha" ]]; then
      echo "::error::Fresh Archive object read-back SHA mismatch for $display_repo."
      verify_failed=1
    fi
  done < "$expected"
  if (( verify_failed > 0 )); then
    printf -- '- FAILED: %s (fresh remote object SHA mismatch)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  main_sha="$(git -C "$dir" rev-parse refs/heads/main 2>/dev/null || true)"
  if [[ ! "$main_sha" =~ ^[0-9a-f]{40}$ ]]; then
    echo "::error::The source main branch SHA could not be verified for $display_repo."
    printf -- '- FAILED: %s (main SHA missing)\n' "$display_repo" >> "$GITHUB_STEP_SUMMARY"
    failures=$((failures + 1))
    echo "::endgroup::"
    continue
  fi

  jq -n \
    --arg name "$repo" \
    --arg main_sha "$main_sha" \
    --arg timestamp "$backup_time_utc" \
    --arg run_id "$GITHUB_RUN_ID" \
    --arg attempt "$GITHUB_RUN_ATTEMPT" \
    --arg snapshot_namespace "$stamp" \
    --argjson ref_count "$expected_count" \
    --argjson lfs_count "$lfs_count" \
    --argjson source_git_fsck true \
    --argjson archive_ref_sha_readback true \
    --argjson archive_object_integrity true \
    --argjson archive_snapshot_sha_readback true \
    --argjson git_lfs_payload_readback true \
    '{name:$name,main_sha:$main_sha,timestamp:$timestamp,run_id:$run_id,attempt:$attempt,snapshot_namespace:$snapshot_namespace,ref_count:$ref_count,lfs_count:$lfs_count,verification:{source_git_fsck:$source_git_fsck,archive_ref_sha_readback:$archive_ref_sha_readback,archive_object_integrity:$archive_object_integrity,archive_snapshot_sha_readback:$archive_snapshot_sha_readback,git_lfs_payload_readback:$git_lfs_payload_readback}}' \
    > "$work/results/$repo.json"

  printf -- '- OK: %s (%s refs verified by exact SHA; %s Git LFS files verified)\n' "$display_repo" "$expected_count" "$lfs_count" >> "$GITHUB_STEP_SUMMARY"
  succeeded=$((succeeded + 1))
  echo "::endgroup::"
done

{
  echo
  if [[ "$only_changed" == "true" ]]; then
    echo "- Repositories checked for changes: $source_repo_count"
    echo "- Repositories changed and archived: ${#changed_repos[@]}"
    echo "- Repositories archived and SHA-verified: $succeeded"
    echo "- Unchanged repositories skipped: $unchanged"
  else
    echo "- Repositories archived and verified: $succeeded / $source_repo_count"
  fi
  echo "- Repositories failed: $failures"
  echo "- Snapshot namespace: $stamp"
 } >> "$GITHUB_STEP_SUMMARY"

archive_state="$work/archive-state"
archive_state_ready=false

configure_archive_state_identity() {
  git -C "$archive_state" config user.name "Brightdesk Archive Automation"
  git -C "$archive_state" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
}

ensure_archive_state() {
  if [[ "$archive_state_ready" == "true" ]]; then
    return 0
  fi

  local state_ref
  if state_ref="$(GIT_TERMINAL_PROMPT=0 git ls-remote --exit-code --heads "$archive_url" "refs/heads/$ARCHIVE_STATE_BRANCH" 2> "$work/archive-state-branch.err")"; then
    if [[ -z "$state_ref" ]]; then
      echo "::error::The Archive state branch lookup returned no verified reference."
      return 1
    fi
    if ! GIT_TERMINAL_PROMPT=0 git clone --quiet --single-branch --branch "$ARCHIVE_STATE_BRANCH" "$archive_url" "$archive_state"; then
      echo "::error::Could not clone the canonical Archive state branch."
      return 1
    fi
  else
    local lookup_status=$?
    if [[ "$lookup_status" -ne 2 ]]; then
      echo "::error::Could not determine whether the canonical Archive state branch exists. Refusing to fall back to main."
      return 1
    fi

    # The state branch is created only after at least one verified snapshot
    # event or a complete verified baseline. It starts as an orphan branch
    # containing only the reviewed metadata templates from main.
    if ! GIT_TERMINAL_PROMPT=0 git clone --quiet --single-branch --branch main "$archive_url" "$archive_state"; then
      echo "::error::Could not read the Archive metadata templates from main."
      return 1
    fi
    if ! git -C "$archive_state" checkout --quiet --orphan "$ARCHIVE_STATE_BRANCH" ||
       ! git -C "$archive_state" rm --quiet -r --force --ignore-unmatch .; then
      echo "::error::Could not initialise the isolated Archive state branch."
      return 1
    fi
    for state_file in ARCHIVE-MANIFEST.json VERSION-REGISTER.json; do
      if ! git -C "$archive_state" show "main:$state_file" > "$archive_state/$state_file"; then
        echo "::error::Could not copy the reviewed $state_file template into the Archive state branch."
        return 1
      fi
    done
    if ! jq -e '.repository_count == 29 and (.repositories | length == 29)' "$archive_state/ARCHIVE-MANIFEST.json" >/dev/null ||
       ! jq -e '.schema_version == 2 and (.repositories | length == 28)' "$archive_state/VERSION-REGISTER.json" >/dev/null; then
      echo "::error::The reviewed Archive metadata templates failed structural validation."
      return 1
    fi
    git -C "$archive_state" add -- ARCHIVE-MANIFEST.json VERSION-REGISTER.json
    configure_archive_state_identity
    if ! git -C "$archive_state" commit --quiet -m "archive: initialise dedicated metadata state branch"; then
      echo "::error::Could not record the initial Archive state branch commit."
      return 1
    fi
  fi

  configure_archive_state_identity
  archive_state_ready=true
}

reset_archive_state_to_state_branch() {
  rm -rf "$archive_state"
  archive_state_ready=false
  ensure_archive_state
}

# Commit only individually verified snapshot events. A partial mirror may add
# history for repositories that passed, but it can never promote the baseline.
if [[ "${VERSION_HISTORY_ENABLED:-false}" == "true" ]]; then
  result_files=("$work/results/"*.json)
  if [[ -f "${result_files[0]}" ]]; then
    jq -s '.' "${result_files[@]}" > "$work/version-history-events.json"
    if ! ensure_archive_state; then
      failures=$((failures + 1))
    else
      history_persisted=false
      for attempt in 1 2 3; do
        if ! reset_archive_state_to_state_branch; then
          echo "::error::Could not refresh the Archive before Version History update (attempt $attempt)."
          continue
        fi
        if ! ARCHIVE_VERSION_REGISTER_PATH="$archive_state/VERSION-REGISTER.json" \
          node scripts/brightdesk-archive/append-version-history.js "$work/version-history-events.json"; then
          echo "::error::The verified snapshot events could not be applied to the Archive Version Register."
          break
        fi
        git -C "$archive_state" add VERSION-REGISTER.json
        if ! git -C "$archive_state" diff --cached --quiet; then
          git -C "$archive_state" commit --quiet -m "backup(archive): append verified Version History snapshot events"
          if ! GIT_TERMINAL_PROMPT=0 git -C "$archive_state" push --quiet origin "HEAD:$ARCHIVE_STATE_BRANCH"; then
            echo "::warning::Archive Version Register changed during the update; refreshing and retrying."
            continue
          fi
        fi
        if ! git -C "$archive_state" fetch --quiet origin "$ARCHIVE_STATE_BRANCH" ||
           ! git -C "$archive_state" show FETCH_HEAD:VERSION-REGISTER.json > "$work/version-register-readback.json" ||
           ! cmp -s "$archive_state/VERSION-REGISTER.json" "$work/version-register-readback.json"; then
          echo "::error::Archive Version Register read-back did not match the exact committed file."
          break
        fi
        history_persisted=true
        break
      done
      if [[ "$history_persisted" != "true" ]]; then
        echo "::error::Verified source snapshots could not be recorded in Version History."
        failures=$((failures + 1))
      else
        echo "- Archive Version History: verified events committed and read back." >> "$GITHUB_STEP_SUMMARY"
      fi
    fi
  fi
fi

if (( failures > 0 )); then
  echo "::error::$failures repository backup(s) failed. This run is not a complete portfolio backup."
  exit 1
fi

# Record only a completely verified run. A partial run must never promote the
# manifest or make the portfolio baseline appear complete.
if (( succeeded > 0 )) && [[ "$only_changed" != "true" ]]; then
  if [[ "$succeeded" -ne "$source_repo_count" ]]; then
    echo "::error::The full baseline did not verify all $source_repo_count repositories; the archive manifest will not be promoted."
    exit 1
  fi

  result_files=("$work/results/"*.json)
  if [[ ! -f "${result_files[0]}" ]]; then
    echo "::error::No per-repository verification records were produced."
    exit 1
  fi
  jq -s '.' "${result_files[@]}" > "$work/results.json"
  result_count="$(jq 'length' "$work/results.json")"
  if [[ "$result_count" -ne "$succeeded" ]] || ! jq -e 'all(.[]; .name != "Brightdesk-Archives")' "$work/results.json" >/dev/null; then
    echo "::error::The verified repository result set is incomplete or includes the archive itself."
    exit 1
  fi

  if ! ensure_archive_state; then
    exit 1
  fi
  manifest_persisted=false
  for attempt in 1 2 3; do
    if ! reset_archive_state_to_state_branch; then
      echo "::error::Could not refresh the Archive before manifest promotion (attempt $attempt)."
      continue
    fi
    manifest_path="$archive_state/ARCHIVE-MANIFEST.json"
    if ! jq -e --argjson expected_count "$portfolio_repo_count" '.repository_count == $expected_count and (.repositories | length == $expected_count) and any(.repositories[]; .name == "Brightdesk-Archives")' "$manifest_path" >/dev/null; then
      echo "::error::The Archive manifest does not contain the expected $portfolio_repo_count-repository portfolio. No manifest update was made."
      exit 1
    fi

    result_names="$(jq -c '[.[].name]' "$work/results.json")"
    if ! jq -e --argjson names "$result_names" '(.repositories) as $repos | all($names[]; . as $name | any($repos[]; .name == $name))' "$manifest_path" >/dev/null; then
      echo "::error::A verified source repository is missing from the Archive manifest. No manifest update was made."
      exit 1
    fi

    jq --slurpfile results "$work/results.json" \
      --arg timestamp "$backup_time_utc" \
      --arg run_id "$GITHUB_RUN_ID" \
      --arg full_run "true" '
        reduce $results[0][] as $r (.;
          (.repositories[] | select(.name == $r.name)) |= (
            .baseline_commit = (.baseline_commit // $r.main_sha)
            | .last_verified_backup = $r.timestamp
            | .backup_status = "verified"
            | .last_verified_backup_commit = $r.main_sha
            | .last_verified_backup_run_id = $r.run_id
            | .last_verified_backup_attempt = $r.attempt
            | .last_verified_backup_snapshot_namespace = $r.snapshot_namespace
            | .last_verified_backup_ref_count = $r.ref_count
            | .last_verified_backup_lfs_file_count = $r.lfs_count
          )
        )
        | .last_backup_update_utc = $timestamp
        | .last_backup_update_run_id = $run_id
        | if $full_run == "true" then
            .baseline_status = "verified"
            | .continuous_backup_status = "primary_mirror_active"
            | .backup_automation_proposal.status = "primary_mirror_active"
            | .backup_automation_proposal.last_verified_portfolio_backup = $timestamp
          else . end
      ' "$manifest_path" > "$work/manifest-updated.json"

    if ! jq -e --argjson expected_count "$portfolio_repo_count" '.repository_count == $expected_count and (.repositories | length == $expected_count)' "$work/manifest-updated.json" >/dev/null; then
      echo "::error::The updated Archive manifest failed structural validation."
      exit 1
    fi
    cp "$work/manifest-updated.json" "$manifest_path"
    git -C "$archive_state" add ARCHIVE-MANIFEST.json
    if ! git -C "$archive_state" diff --cached --quiet; then
      git -C "$archive_state" commit --quiet -m "backup(archive): record verified repository snapshots $stamp"
      if ! GIT_TERMINAL_PROMPT=0 git -C "$archive_state" push --quiet origin "HEAD:$ARCHIVE_STATE_BRANCH"; then
        echo "::warning::Archive manifest changed during promotion; refreshing and retrying."
        continue
      fi
    fi

    if ! git -C "$archive_state" fetch --quiet origin "$ARCHIVE_STATE_BRANCH" ||
       ! git -C "$archive_state" show FETCH_HEAD:ARCHIVE-MANIFEST.json > "$work/manifest-readback.json" ||
       ! cmp -s "$work/manifest-updated.json" "$work/manifest-readback.json"; then
      echo "::error::The verified Archive manifest could not be read back exactly from the canonical state branch."
      exit 1
    fi
    manifest_persisted=true
    break
  done

  if [[ "$manifest_persisted" != "true" ]]; then
    echo "::error::Archive manifest promotion failed after three safe retries."
    exit 1
  fi
  {
    echo
    echo "- Archive manifest update: **passed**"
    echo "- Exact Archive manifest read-back: passed"
    echo "- Repositories recorded as verified in this run: $succeeded"
    echo "- Baseline status: $(jq -r '.baseline_status' "$work/manifest-readback.json")"
  } >> "$GITHUB_STEP_SUMMARY"
fi

if [[ "$only_changed" == "true" ]]; then
  echo "All $succeeded changed source repositories were mirrored and every current-run archive ref was verified by exact SHA; $unchanged unchanged repositories were skipped."
else
  echo "All $source_repo_count source repositories ($public_source_repo_count public and $private_source_repo_count private) were mirrored and every current-run archive ref was verified by exact SHA."
fi
