#!/usr/bin/env bash
# Bring missing saved material back from the private emergency copy to primary
# Brightdesk-Archives, which always stays the authority.
#
#   1. Primary records the request on its own status branch.
#   2. The newest recovery point is downloaded and fully verified.
#   3. Git LFS files go to primary and are read back; only then are refs added.
#   4. Refs are created, never moved: a ref that already exists is left alone.
#   5. The contents list of every older recovery point is compared with primary.
#      Versions primary still lacks are returned from the newest sound point that
#      holds them, including any its Version History or an owner request names.
#   6. Primary records the result, and the copy receives a private receipt.
#
# Public logs show counts and reason codes only. Exact refs, commits and release
# names are recorded privately on primary's status branch.
#
# Inputs (environment):
#   ARCHIVE_SSH_URL          primary Archives (written with the Archive-only key)
#   RECOVERY_COPY_TOKEN      short-lived access to the private copy only
#   REQUIRE_RECOVERY_ENGINE  'true' in live runs: the Rust verifier must accept
#   RECOVERY_ENGINE_BIN      path of that verifier
#   RECOVERY_VERIFY_ONLY     'true': verify the newest point, never touch primary
#   RECOVERY_SEARCH_SECONDS  time after which no further older point is opened
#   RECOVERY_PACKAGE_DIR     local package used instead of downloads (tests)
set -Eeuo pipefail
set +x
: "${RUNNER_TEMP:?}" "${GITHUB_STEP_SUMMARY:?}" "${GITHUB_RUN_ID:?}" "${GITHUB_RUN_ATTEMPT:?}"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
api="${RECOVERY_API_BASE:-https://api.github.com}"
primary_url="${ARCHIVE_SSH_URL:-${ARCHIVE_URL:-}}"
local_package="${RECOVERY_PACKAGE_DIR:-}"
engine="${RECOVERY_ENGINE_BIN:-}"
engine_required="${REQUIRE_RECOVERY_ENGINE:-false}"
search_seconds="${RECOVERY_SEARCH_SECONDS:-2100}"
export GIT_TERMINAL_PROMPT=0

readonly PRIMARY_REPOSITORY="conz20/Brightdesk-Archives"
readonly COPY_REPOSITORY="conz20/Brightdesk-Archives-Copy"
readonly STATE_BRANCH="brightdesk-archive-state"
readonly MANIFEST="Brightdesk-Archives.recovery.json"
readonly BUNDLE="Brightdesk-Archives.bundle"
readonly CHECKSUM="Brightdesk-Archives.bundle.sha256"
readonly RECEIPT="Brightdesk-Archives.recovery-receipt.json"

mkdir -p "$RUNNER_TEMP"
work="$(mktemp -d "$RUNNER_TEMP/brightdesk-copy-return.XXXXXX")"
trap 'code=$?; trap - EXIT; rm -rf "$work"; exit "$code"' EXIT

# Keep the credential out of command lines and out of every child process.
if [[ -n "${RECOVERY_COPY_TOKEN:-}" ]]; then
  (umask 077; printf 'Authorization: Bearer %s\n' "$RECOVERY_COPY_TOKEN" > "$work/auth")
fi
unset RECOVERY_COPY_TOKEN

request_id="copy-return-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
request_recorded=false
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
digest() { sha256sum "$1" | cut -d' ' -f1; }
size() { stat -c '%s' "$1"; }

echo '[]' > "$work/rejected.json"
echo '[]' > "$work/sources.json"
# Git checks a bundle against a repository. An empty one proves the bundle needs
# nothing else, wherever this script was started from.
git init --bare --quiet "$work/empty.git"

# --- Primary's own status branch ---------------------------------------------

# update_state <commit message> <jq filter> [jq arguments...]
# Applies one change to the recovery section, retries if another writer got there
# first, and reads the committed file back.
update_state() {
  local message="$1" filter="$2" attempt dir="$work/state"
  shift 2
  for attempt in 1 2 3; do
    rm -rf "$dir"
    git clone --quiet --single-branch --branch "$STATE_BRANCH" "$primary_url" "$dir" 2> "$work/state.log" || return 1
    jq -e '.repository_count == 29 and (.repositories | length == 29)
      and (.archive_self_recovery | type == "object")' "$dir/ARCHIVE-MANIFEST.json" > /dev/null 2>&1 || return 1
    jq "$@" ".archive_self_recovery |= ($filter)" "$dir/ARCHIVE-MANIFEST.json" > "$work/state.json" || return 1
    cp "$work/state.json" "$dir/ARCHIVE-MANIFEST.json"
    git -C "$dir" add -- ARCHIVE-MANIFEST.json
    git -C "$dir" -c user.name="Brightdesk Archive Automation" \
      -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
      commit --quiet --allow-empty -m "$message" || return 1
    git -C "$dir" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" 2> "$work/state.log" || continue
    git -C "$dir" fetch --quiet origin "$STATE_BRANCH" 2> "$work/state.log" || continue
    git -C "$dir" show FETCH_HEAD:ARCHIVE-MANIFEST.json | cmp -s - "$work/state.json" && return 0
  done
  return 1
}

# Stop safely. Once a request is on record, so is its failure.
fail() {
  local reason="$1" message="$2"
  echo "::error::$message (reason: $reason)"
  if [[ "$request_recorded" == "true" ]]; then
    update_state "recovery(archive): record failed retrieval" '
      .last_retrieval_request.status = "failed"
      | .last_retrieval_failure = {request_id:$id, failed_at_utc:$at, reason:$reason,
          rejected_recovery_points:$rejected[0]}' \
      --arg id "$request_id" --arg at "$(now)" --arg reason "$reason" --slurpfile rejected "$work/rejected.json" ||
      echo "::error::The failure could not be recorded in primary Archives either."
  fi
  {
    echo "## Brightdesk primary Archives recovery"
    echo
    echo "- Result: **failed** ($reason)"
    echo "- Existing primary refs overwritten: **0**"
  } >> "$GITHUB_STEP_SUMMARY"
  exit 1
}

# --- The private copy --------------------------------------------------------

copy_api() { # copy_api <Accept type> <url> [curl arguments...]
  local accept="$1" url="$2"
  shift 2
  curl --fail --silent --location --connect-timeout 30 --max-time 1800 --header "@$work/auth" \
    --header "Accept: application/$accept" --header "X-GitHub-Api-Version: 2022-11-28" "$@" "$url"
}
copy_get() { copy_api "$1" "$2" --retry 2 --output "$3"; }

list_recovery_points() {
  local page=1 visibility
  copy_get vnd.github+json "$api/repos/$COPY_REPOSITORY" "$work/repository.json" ||
    fail copy_unreachable "The emergency copy could not be reached."
  visibility="$(jq -r '.visibility // "unknown"' "$work/repository.json")"
  [[ "$visibility" == "private" ]] || fail copy_not_private "The emergency copy is not confirmed as private."
  : > "$work/releases.jsonl"
  while :; do
    copy_get vnd.github+json "$api/repos/$COPY_REPOSITORY/releases?per_page=100&page=$page" "$work/page.json" ||
      fail copy_unreachable "The recovery points could not be listed."
    jq -c '.[]' "$work/page.json" >> "$work/releases.jsonl" || fail copy_unreachable "The recovery point list is invalid."
    (( $(jq length "$work/page.json") == 100 )) || break
    page=$((page + 1))
  done
  # Receipts use another prefix, so they can never be chosen here. The date in
  # the tag is the backup's own time; sort by it, newest first.
  jq -s '[.[] | select(.draft == false and .prerelease == true)
    | select(.tag_name | test("^brightdesk-archive-recovery-[0-9]{8}T[0-9]{6}Z-run[0-9]+-attempt[0-9]+$"))]
    | sort_by(.tag_name) | reverse' "$work/releases.jsonl" > "$work/points.json"
}

# --- One recovery point ------------------------------------------------------

reject_reason=""
reject() { reject_reason="$1"; return 1; }

download_asset() { # download_asset <name>
  local id
  id="$(jq -er --arg name "$1" '[.assets[] | select(.name == $name)] | if length == 1 then .[0].id else empty end' "$work/point.json")" ||
    { reject asset_missing; return 1; }
  copy_get octet-stream "$api/repos/$COPY_REPOSITORY/releases/assets/$id" "$package/$1" || reject download_failed
}

check_manifest() {
  jq -e '.schema_version == 2
    and .source_repository == "conz20/Brightdesk-Archives"
    and .private_recovery_repository == "conz20/Brightdesk-Archives-Copy"
    and .bundle_file == "Brightdesk-Archives.bundle"
    and (.archive_head | test("^[0-9a-f]{40}$"))
    and (.verification | type == "object" and length > 0 and all(.[]; . == "passed" or . == "not_present"))
    and (.git_lfs
      | (.chunks | type == "array") and (.object_count | type == "number")
      and ((.object_count > 0) == (.chunks | length > 0))
      and ([.chunks[].name] == [range(.chunks | length) | "Brightdesk-Archives-LFS.part." + ("000\(.)" | .[-4:])])
      and (.chunks | all(.[]; .bytes > 0 and (.sha256 | test("^[0-9a-f]{64}$"))))
      and (([.chunks[].bytes] | add // 0) == .archive_bytes))' "$package/$MANIFEST" > /dev/null 2>&1 ||
    reject manifest_invalid
}

check_bundle_file() {
  local sum
  [[ "$(size "$package/$BUNDLE")" == "$(jq -r '.bundle_bytes' "$package/$MANIFEST")" ]] || { reject bundle_size; return 1; }
  sum="$(jq -r '.bundle_sha256' "$package/$MANIFEST")"
  [[ "$(digest "$package/$BUNDLE")" == "$sum" ]] || { reject bundle_checksum; return 1; }
  printf '%s  %s\n' "$sum" "$BUNDLE" | cmp -s - "$package/$CHECKSUM" || reject checksum_file
}

check_git() {
  git --git-dir="$work/empty.git" bundle verify "$package/$BUNDLE" > "$work/git.log" 2>&1 &&
    git clone --mirror --quiet "$package/$BUNDLE" "$copy_git" > "$work/git.log" 2>&1 || { reject bundle_invalid; return 1; }
  git --git-dir="$copy_git" fsck --full --no-reflogs --no-progress > "$work/git.log" 2>&1 || { reject git_damaged; return 1; }
  git --git-dir="$copy_git" for-each-ref --format='%(objectname) %(refname)' > "$work/copy-refs"
  [[ "$(wc -l < "$work/copy-refs")" -eq "$(jq -r '.git_ref_count' "$package/$MANIFEST")" ]] || { reject ref_count; return 1; }
  git --git-dir="$copy_git" cat-file -e "$(jq -r '.archive_head' "$package/$MANIFEST")^{commit}" 2> /dev/null ||
    { reject archive_head; return 1; }
  grep -q " refs/heads/$STATE_BRANCH$" "$work/copy-refs" || reject state_branch_missing
}

# Every payload must be an ordinary file at ab/cd/<its own SHA-256>.
verify_lfs_store() { # verify_lfs_store <folder> <list of object IDs>
  local oid
  while IFS= read -r oid; do
    [[ -f "$1/${oid:0:2}/${oid:2:2}/$oid" && "$(digest "$1/${oid:0:2}/${oid:2:2}/$oid")" == "$oid" ]] || return 1
  done < "$2"
}

check_lfs() {
  local count part bytes sum tar="$work/lfs.tar" store="$copy_git/lfs/objects"
  count="$(jq -r '.git_lfs.object_count' "$package/$MANIFEST")"
  git --git-dir="$copy_git" lfs ls-files --all --long > "$work/lfs-files" 2> "$work/lfs.log" || { reject lfs_inventory; return 1; }
  awk 'length($1) == 64 && $1 ~ /^[0-9a-f]+$/ { print $1 }' "$work/lfs-files" | LC_ALL=C sort -u > "$work/lfs-needed"
  : > "$work/lfs-oids"
  if (( count == 0 )); then
    [[ ! -s "$work/lfs-needed" ]] || reject lfs_missing
    return
  fi
  : > "$tar"
  while IFS=$'\t' read -r part bytes sum; do
    [[ "$(size "$package/$part")" == "$bytes" ]] || { reject lfs_part_size; return 1; }
    [[ "$(digest "$package/$part")" == "$sum" ]] || { reject lfs_part_checksum; return 1; }
    cat "$package/$part" >> "$tar"
  done < <(jq -r '.git_lfs.chunks[] | [.name, .bytes, .sha256] | @tsv' "$package/$MANIFEST")
  [[ "$(digest "$tar")" == "$(jq -r '.git_lfs.archive_sha256' "$package/$MANIFEST")" ]] || { reject lfs_archive_checksum; return 1; }

  # Look at the listing before unpacking anything: no links, folders, repeats or
  # paths outside the expected layout.
  tar -tvf "$tar" > "$work/lfs-list" 2> "$work/lfs.log" && ! grep -qv '^-' "$work/lfs-list" || { reject lfs_objects; return 1; }
  tar -tf "$tar" | sed -nE 's#^([0-9a-f]{2})/([0-9a-f]{2})/(\1\2[0-9a-f]{60})$#\3#p' | LC_ALL=C sort -u > "$work/lfs-oids"
  [[ "$(wc -l < "$work/lfs-oids")" -eq "$count" && "$(wc -l < "$work/lfs-list")" -eq "$count" ]] || { reject lfs_objects; return 1; }
  mkdir -p "$store"
  tar -xf "$tar" -C "$store" --no-same-owner --no-same-permissions 2> "$work/lfs.log" &&
    verify_lfs_store "$store" "$work/lfs-oids" || { reject lfs_objects; return 1; }
  rm -f "$tar"
  # Every pointer in every saved version must have its payload here.
  [[ -z "$(LC_ALL=C comm -23 "$work/lfs-needed" "$work/lfs-oids")" ]] || reject lfs_missing
}

check_engine() {
  [[ "$engine_required" == "true" ]] || return 0
  [[ -x "$engine" ]] || { reject engine_missing; return 1; }
  jq -cn --arg dir "$package" '{protocol_version:1, request_id:"copy-return-verify", operation:"verify-package",
      timeout_seconds:3600, params:{package_dir:$dir}}' | "$engine" > "$work/engine.jsonl" 2> "$work/engine.log" &&
    jq -se 'any(.[]; .type == "result" and .status == "passed" and .report.package_accepted == true)' \
      "$work/engine.jsonl" > /dev/null || reject engine_rejected
}

# open_point <index> <required items file, or ->
# Returns 0 when fully verified. With a list of items it also returns 1, with the
# reason not_needed, as soon as the checksummed bundle turns out to hold none.
open_point() {
  local name
  reject_reason=""
  rm -rf "$work/package" "$work/copy.git"
  : > "$work/superseded"
  copy_git="$work/copy.git"
  if [[ -n "$local_package" ]]; then
    package="$local_package"
    for name in "$MANIFEST" "$BUNDLE" "$CHECKSUM"; do
      [[ -f "$package/$name" && ! -L "$package/$name" ]] || { reject asset_missing; return 1; }
    done
    check_manifest && check_bundle_file || return 1
  else
    package="$work/package"
    mkdir "$package"
    jq ".[$1]" "$work/points.json" > "$work/point.json"
    download_asset "$MANIFEST" && check_manifest && download_asset "$BUNDLE" && download_asset "$CHECKSUM" &&
      check_bundle_file || return 1
    if [[ "$2" != "-" ]]; then
      git --git-dir="$work/empty.git" bundle list-heads "$package/$BUNDLE" > "$work/heads" 2> "$work/git.log" || { reject bundle_invalid; return 1; }
      make_plan "$work/heads" "$2" || { reject plan_failed; return 1; }
      jq -e '.items | length > 0' "$work/plan.json" > /dev/null || { reject not_needed; return 1; }
    fi
    while IFS= read -r name; do
      download_asset "$name" || return 1
    done < <(jq -r '.git_lfs.chunks[].name' "$package/$MANIFEST")
  fi
  check_git && check_lfs && check_engine
}

# A bundle starts with a plain list of what it holds, ending at an empty line. Read
# just that from each older point. It only decides which points are worth opening;
# nothing is returned before the whole package has been verified.
read_older_lists() { # read_older_lists <first index>
  local position id
  for (( position = $1; position < points; position++ )); do
    if (( SECONDS > search_seconds )); then
      search_stopped=true
      return
    fi
    id="$(jq -r --arg name "$BUNDLE" ".[$position].assets[] | select(.name == \$name) | .id" "$work/points.json")"
    [[ "$id" =~ ^[0-9]+$ ]] || continue
    copy_api octet-stream "$api/repos/$COPY_REPOSITORY/releases/assets/$id" 2> /dev/null |
      LC_ALL=C sed '/^$/q' > "$work/list" || true # Stopping early is expected here.
    if LC_ALL=C grep -qaE '^# v[23] git bundle$' <(head -n 1 "$work/list") && [[ -z "$(tail -n 1 "$work/list" | tr -d '\0')" ]]; then
      mv "$work/list" "$work/list-$position"
      lists+=("$work/list-$position")
    fi
  done
}

# --- Returning material ------------------------------------------------------

read_primary() { git ls-remote --refs "$primary_url" > "$work/primary-refs" 2> "$work/git.log"; }

make_plan() { # make_plan <ref list> <required items file, or ->
  node "$here/plan-copy-return.js" plan "$work/primary-refs" "$1" "$recovery_time" "$2" "$work/superseded" > "$work/plan.json"
}

# Primary may just be newer than the backup. Compare histories for the few
# branches where the names alone cannot show that.
find_superseded() {
  local ref index=0 specs=()
  jq -r '.ancestry[]' "$work/plan.json" > "$work/ancestry"
  [[ -s "$work/ancestry" ]] || return 0
  while IFS= read -r ref; do
    specs+=("+$ref:refs/brightdesk-compare/$index")
    index=$((index + 1))
  done < "$work/ancestry"
  git --git-dir="$copy_git" fetch --quiet --no-tags --no-write-fetch-head "$primary_url" "${specs[@]}" 2> "$work/git.log" || return 1
  index=0
  while IFS= read -r ref; do
    if git --git-dir="$copy_git" merge-base --is-ancestor "$ref" "refs/brightdesk-compare/$index" 2> /dev/null; then
      printf '%s\n' "$ref" >> "$work/superseded"
    fi
    git --git-dir="$copy_git" update-ref -d "refs/brightdesk-compare/$index"
    index=$((index + 1))
  done < "$work/ancestry"
}

# Upload by object ID: "git lfs push --all" skips refs outside heads and tags and
# still reports success. Then empty the local store and fetch everything back.
return_lfs() {
  [[ -s "$work/lfs-oids" ]] || return 0
  xargs -n 100 git --git-dir="$copy_git" lfs push --object-id primary < "$work/lfs-oids" > "$work/lfs.log" 2>&1 || return 1
  read_back_lfs
}
read_back_lfs() {
  [[ -s "$work/lfs-oids" ]] || return 0
  rm -rf "$copy_git/lfs/objects"
  git --git-dir="$copy_git" lfs fetch --all primary > "$work/lfs.log" 2>&1 &&
    verify_lfs_store "$copy_git/lfs/objects" "$work/lfs-needed"
}

# Create refs in bounded, all-or-nothing batches. The empty lease means "only if
# this ref does not exist", so even a fast-forward of a new primary ref is refused.
create_refs() {
  local line sha ref args=() leases=()
  while IFS= read -r line; do
    sha="${line%% *}"
    ref="${line#* }"
    args+=("$sha:$ref")
    leases+=("--force-with-lease=$ref:")
    if (( ${#args[@]} == 100 )); then
      git --git-dir="$copy_git" push --quiet --atomic "${leases[@]}" "$primary_url" "${args[@]}" 2> "$work/git.log" || return 1
      args=()
      leases=()
    fi
  done < "$work/returning"
  (( ${#args[@]} == 0 )) ||
    git --git-dir="$copy_git" push --quiet --atomic "${leases[@]}" "$primary_url" "${args[@]}" 2> "$work/git.log"
}

return_from_point() { # return_from_point <required items file, or ->
  read_primary || fail primary_unreachable "Primary Archives could not be read."
  make_plan "$work/copy-refs" "$1" || fail plan_failed "The return could not be planned safely."
  find_superseded || fail primary_unreachable "Primary Archives history could not be compared."
  make_plan "$work/copy-refs" "$1" || fail plan_failed "The return could not be planned safely."
  jq -r '.items[] | .commit_sha + " " + .saved_as' "$work/plan.json" > "$work/returning"

  git --git-dir="$copy_git" remote add primary "$primary_url"
  return_lfs || fail lfs_transfer "Primary Archives could not store and serve every large file. No saved version was added."
  create_refs || fail return_refused "Primary Archives refused a batch of returned versions."
  read_primary || fail primary_unreachable "Primary Archives could not be read after the return."
  awk '{ print $1 " " $2 }' "$work/primary-refs" | LC_ALL=C sort > "$work/primary-sorted"
  [[ -z "$(LC_ALL=C sort "$work/returning" | LC_ALL=C comm -23 - "$work/primary-sorted")" ]] ||
    fail readback_mismatch "A returned version did not read back at its exact saved commit."
  if [[ -s "$work/lfs-oids" ]]; then
    read_back_lfs || fail lfs_transfer "Primary Archives stopped serving a returned large file."
    lfs_status="passed"
    lfs_count=$((lfs_count + $(wc -l < "$work/lfs-oids")))
  fi

  restored=$((restored + $(jq '[.items[] | select(.kind == "restored")] | length' "$work/plan.json")))
  preserved=$((preserved + $(jq '[.items[] | select(.kind == "conflict")] | length' "$work/plan.json")))
  already=$((already + $(jq '.already_preserved' "$work/plan.json")))
  if [[ -s "$work/returning" ]]; then
    jq --arg tag "$(point_field tag_name)" --argjson id "$(point_field id)" --slurpfile plan "$work/plan.json" '
      . + [{release_tag:$tag, release_id:$id, returned_ref_count:($plan[0].items | length),
        items:[$plan[0].items[:200][] | {ref, commit_sha, saved_as}]}]' "$work/sources.json" > "$work/sources.next"
    mv "$work/sources.next" "$work/sources.json"
  fi
}

point_field() { # point_field tag_name|id
  if [[ -z "$local_package" ]]; then
    jq -r ".$1" "$work/point.json"
  elif [[ "$1" == "id" ]]; then
    echo 0
  else
    echo local-test-package
  fi
}

note_rejected() {
  jq --arg tag "$(point_field tag_name)" --arg reason "$reject_reason" '. + [{release_tag:$tag, reason:$reason}]' \
    "$work/rejected.json" > "$work/rejected.next"
  mv "$work/rejected.next" "$work/rejected.json"
  echo "::warning::Recovery point $((index + 1)) was refused and not used (reason: $reject_reason)."
}

# --- Receipts ----------------------------------------------------------------

# Put the receipt for the recorded result in the copy and read it back. Its name
# and content come only from that record, so a later run can finish the job.
send_receipt() { # send_receipt <last_reconciliation JSON file>
  local tag code upload asset
  tag="$(jq -er '.acknowledgement.receipt_tag' "$1")" || return 1
  jq -S '{schema_version:1, primary_repository:"conz20/Brightdesk-Archives",
    emergency_copy_repository:"conz20/Brightdesk-Archives-Copy"} + del(.acknowledgement)' "$1" > "$work/$RECEIPT"
  code="$(copy_api vnd.github+json "$api/repos/$COPY_REPOSITORY/releases/tags/$tag" --no-fail --retry 2 \
    --output "$work/receipt-release.json" --write-out '%{http_code}')" || return 1
  if [[ "$code" == "404" ]]; then
    jq -n --arg tag "$tag" '{tag_name:$tag, name:$tag, draft:false, prerelease:true, target_commitish:"main",
      body:"Private acknowledgement from primary Archives. This is not a recovery point."}' > "$work/receipt-new.json"
    copy_api vnd.github+json "$api/repos/$COPY_REPOSITORY/releases" --request POST \
      --header "Content-Type: application/json" --data-binary "@$work/receipt-new.json" --output "$work/receipt-release.json" || return 1
  elif [[ "$code" != "200" ]]; then
    return 1
  fi
  asset="$(jq -r --arg name "$RECEIPT" '[.assets[]? | select(.name == $name)][0].id // empty' "$work/receipt-release.json")"
  if [[ -z "$asset" ]]; then
    upload="$(jq -er '.upload_url' "$work/receipt-release.json")" || return 1
    copy_api vnd.github+json "${upload%%\{*}?name=$RECEIPT" --request POST \
      --header "Content-Type: application/octet-stream" --data-binary "@$work/$RECEIPT" --output "$work/receipt-asset.json" || return 1
    asset="$(jq -er '.id' "$work/receipt-asset.json")" || return 1
  fi
  copy_get octet-stream "$api/repos/$COPY_REPOSITORY/releases/assets/$asset" "$work/receipt-readback.json" || return 1
  cmp -s "$work/$RECEIPT" "$work/receipt-readback.json"
}

confirm_receipt() {
  update_state "recovery(archive): confirm emergency copy receipt" \
    '.last_reconciliation.acknowledgement += {status:"confirmed", confirmed_at_utc:$at}' --arg at "$(now)"
}

# --- Run ---------------------------------------------------------------------

recovery_time="${RECOVERY_SNAPSHOT_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
recovery_time="${recovery_time%%-run*}"
index=0
[[ -n "$local_package" || -f "$work/auth" ]] || fail configuration "Access to the emergency copy is not configured."

if [[ "${RECOVERY_VERIFY_ONLY:-false}" == "true" ]]; then
  # Verify the newest real package and restore it into a temporary repository.
  # Primary is neither read nor written.
  if [[ -z "$local_package" ]]; then
    list_recovery_points
    jq -e 'length > 0' "$work/points.json" > /dev/null || fail no_recovery_point "The emergency copy has no recovery point."
  fi
  open_point 0 - || fail "$reject_reason" "The newest recovery point did not pass verification."
  rehearsal="$work/restore-rehearsal.git"
  git init --bare --quiet "$rehearsal"
  git --git-dir="$copy_git" push --quiet --mirror "$rehearsal" 2> "$work/git.log" &&
    git --git-dir="$rehearsal" fsck --full --no-reflogs --no-progress > "$work/git.log" 2>&1 ||
    fail rehearsal_failed "The verified package could not be restored into the isolated target."
  git --git-dir="$rehearsal" for-each-ref --format='%(objectname) %(refname)' | cmp -s - "$work/copy-refs" ||
    fail rehearsal_failed "The isolated restore did not reproduce every saved ref exactly."
  {
    echo "## Brightdesk emergency-copy verification (read-only)"
    echo
    echo "- Recovery manifest, bundle, checksums and Git LFS files: **verified**"
    echo "- Brightdesk Archives Rust recovery engine required and passed: **$engine_required**"
    echo "- Full restore into an isolated temporary repository: **passed** ($(wc -l < "$work/copy-refs") exact refs)"
    echo "- Primary Archives refs read or changed: **no**"
    echo "- Emergency-copy releases changed: **no**"
  } >> "$GITHUB_STEP_SUMMARY"
  echo "The newest recovery point passed verification and a full isolated restore. No primary data was changed."
  exit 0
fi

[[ -n "$primary_url" ]] || fail configuration "The primary Archives address is not configured."
[[ "$engine_required" != "true" || -z "$local_package" ]] || fail configuration "Live recovery cannot use a local package."
read_primary || fail primary_unreachable "Primary Archives could not be read. Nothing was changed."
grep -q "refs/heads/$STATE_BRANCH$" "$work/primary-refs" ||
  fail state_branch_missing "Primary Archives has no status branch. An older one is never put back automatically."
update_state "recovery(archive): request missing material from emergency copy" '
  .last_retrieval_request = {request_id:$id, requested_at_utc:$at, status:"in_progress",
    repository:$primary, source_repository:$primary, recovery_repository:$copy,
    intent:"restore_missing_refs_and_lfs_objects_only", overwrite_existing_primary_data:false}' \
  --arg id "$request_id" --arg at "$(now)" --arg primary "$PRIMARY_REPOSITORY" --arg copy "$COPY_REPOSITORY" ||
  fail state_update "Primary Archives could not record its recovery request."
request_recorded=true

node "$here/plan-copy-return.js" required "$work/state/VERSION-REGISTER.json" "$work/state/ARCHIVE-MANIFEST.json" \
  > "$work/required-all.json" || fail version_history_invalid "Primary Archives Version History could not be read."
jq '.items' "$work/required-all.json" > "$work/required.json"
invalid_requests="$(jq '.invalid' "$work/required-all.json")"

points=1
if [[ -z "$local_package" ]]; then
  list_recovery_points
  points="$(jq length "$work/points.json")"
  (( points > 0 )) || fail no_recovery_point "The emergency copy has no recovery point."

  # Finish an earlier receipt before a new result replaces its record.
  jq '.archive_self_recovery.last_reconciliation // {}' "$work/state/ARCHIVE-MANIFEST.json" > "$work/previous.json"
  if jq -e '.acknowledgement.status == "pending"' "$work/previous.json" > /dev/null; then
    send_receipt "$work/previous.json" && confirm_receipt ||
      fail receipt_failed "An earlier receipt still could not be delivered to the emergency copy."
  fi
fi

restored=0 preserved=0 already=0 checked=0 lfs_count=0 lfs_status="not_present"
newest_refused=false search_stopped=false first_tag="" first_id=0 disputed=0 lists=()
scope=- # Everything from the first sound point; after that, only what is still missing.
for (( index = 0; index < points; index++ )); do
  if [[ "$scope" != "-" ]]; then
    jq -e 'length > 0' "$work/remaining.json" > /dev/null || break
    if (( SECONDS > search_seconds )); then
      search_stopped=true
      break
    fi
  fi
  checked=$((checked + 1))
  if [[ -f "$work/list-$index" ]]; then
    : > "$work/superseded"
    make_plan "$work/list-$index" "$scope" || fail plan_failed "An older recovery point could not be compared."
    jq -e '.items | length > 0' "$work/plan.json" > /dev/null || continue
  fi
  if open_point "$index" "$scope"; then
    if [[ "$scope" == "-" ]]; then
      first_tag="$(point_field tag_name)"
      first_id="$(point_field id)"
    fi
    return_from_point "$scope"
    if [[ "$scope" == "-" ]]; then
      read_older_lists "$((index + 1))"
      node "$here/plan-copy-return.js" older "$work/primary-refs" "$work/required.json" "${lists[@]}" > "$work/older.json" ||
        fail plan_failed "The older recovery points could not be compared."
      jq '.items' "$work/older.json" > "$work/required.json"
      disputed="$(jq '.disputed' "$work/older.json")"
    fi
    scope="$work/remaining.json"
    node "$here/plan-copy-return.js" unsatisfied "$work/required.json" "$work/primary-refs" > "$work/remaining.next" ||
      fail plan_failed "The remaining items could not be worked out."
    mv "$work/remaining.next" "$scope"
  elif [[ "$reject_reason" != "not_needed" ]]; then
    note_rejected
    (( index > 0 )) || newest_refused=true
  fi
done
[[ "$scope" != "-" ]] || fail no_usable_recovery_point "No recovery point passed verification."

unresolved="$(jq length "$work/remaining.json")"
if (( unresolved > 0 || invalid_requests > 0 || disputed > 0 )) || [[ "$search_stopped" == "true" ]]; then
  status="incomplete"
elif (( preserved > 0 )); then
  status="completed_with_conflicts"
elif (( restored > 0 )); then
  status="completed"
else
  status="already_in_sync"
fi

acknowledgement="pending"
[[ -z "$local_package" ]] || acknowledgement="not_sent"
receipt_tag="brightdesk-archive-receipt-$(date -u +%Y%m%dT%H%M%SZ)-run$GITHUB_RUN_ID-attempt$GITHUB_RUN_ATTEMPT"
update_state "recovery(archive): record emergency copy return result" '
  .last_retrieval_request.status = $status
  | (if .pending_requests then .pending_requests |= map(select(.ref as $ref | any($remaining[0][]; .ref == $ref))) else . end)
  | .last_reconciliation = {request_id:$id, completed_at_utc:$at,
      recovery_repository:$copy, recovery_release_tag:$tag, recovery_release_id:$rid, status:$status,
      restored_ref_count:$restored, conflict_ref_count:($preserved + $already), conflict_versions_returned:$preserved,
      git_lfs_object_count:$lfs, git_lfs_transfer:$lfs_status, existing_primary_refs_overwritten:0,
      recovery_points_checked:$checked, rejected_recovery_points:$rejected[0], source_recovery_points:$sources[0],
      unresolved_item_count:($remaining[0] | length), unresolved_items:$remaining[0][:200],
      invalid_request_count:$invalid, disputed_item_count:$disputed, search_stopped_early:$stopped,
      verification:"all_returned_refs_read_back_at_exact_saved_sha", primary_remains_authoritative:true,
      acknowledgement:{status:$ack, receipt_tag:$receipt}}' \
  --arg id "$request_id" --arg at "$(now)" --arg copy "$COPY_REPOSITORY" --arg tag "$first_tag" --argjson rid "$first_id" \
  --arg status "$status" --argjson restored "$restored" --argjson preserved "$preserved" --argjson already "$already" \
  --argjson lfs "$lfs_count" --arg lfs_status "$lfs_status" --argjson checked "$checked" --argjson invalid "$invalid_requests" --argjson disputed "$disputed" \
  --argjson stopped "$search_stopped" --arg ack "$acknowledgement" --arg receipt "$receipt_tag" \
  --slurpfile rejected "$work/rejected.json" --slurpfile sources "$work/sources.json" --slurpfile remaining "$work/remaining.json" ||
  fail state_update "Material was returned, but primary Archives could not record the result."

receipt_line="not sent (local test package)"
if [[ "$acknowledgement" == "pending" ]]; then
  jq '.archive_self_recovery.last_reconciliation' "$work/state.json" > "$work/result.json"
  if ! send_receipt "$work/result.json" || ! confirm_receipt; then
    # The data is safe and recorded; only the receipt is outstanding, and the
    # next run finishes it. This must still be reported as a failure.
    echo "::error::The result is recorded in primary Archives, but the private receipt was not confirmed (reason: receipt_failed)."
    exit 1
  fi
  receipt_line="delivered and read back exactly"
fi

{
  echo "## Brightdesk primary Archives recovery"
  echo
  echo "- Result: **$status**"
  echo "- Recovered items returned to primary Archives: **$restored**"
  echo "- Different versions kept beside the originals: **$preserved**"
  echo "- Existing primary refs overwritten: **0**"
  echo "- Git LFS files returned and read back: **$lfs_count** ($lfs_status)"
  echo "- Recovery points checked: **$checked**; refused: **$(jq length "$work/rejected.json")**"
  echo "- Items still missing: **$unresolved**"
  echo "- Private receipt: **$receipt_line**"
} >> "$GITHUB_STEP_SUMMARY"

problem=false
if [[ "$status" == "incomplete" ]]; then
  echo "::error::Recovery is incomplete: $unresolved item(s) not found, $invalid_requests invalid request(s), $disputed item(s) on which copies disagree, search stopped early: $search_stopped."
  problem=true
fi
if [[ "$newest_refused" == "true" ]]; then
  echo "::error::The newest recovery point is damaged or incomplete. A sound older one was used; a new backup is needed."
  problem=true
fi
[[ "$problem" == "false" ]] || exit 1
echo "Emergency copy reconciliation finished: $status."
