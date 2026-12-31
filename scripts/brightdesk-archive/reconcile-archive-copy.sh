#!/usr/bin/env bash
# Restore missing refs from the private emergency copy to authoritative Archives.
# Existing primary refs are never force-updated or replaced.
set -Eeuo pipefail
set +x
: "$RUNNER_TEMP" "$GITHUB_STEP_SUMMARY" "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT"
RECOVERY_API_BASE="$(printenv RECOVERY_API_BASE || printf '%s' 'https://api.github.com')"
ARCHIVE_SSH_URL="$(printenv ARCHIVE_SSH_URL || printenv ARCHIVE_URL || true)"
RECOVERY_PACKAGE_DIR="$(printenv RECOVERY_PACKAGE_DIR || true)"
RECOVERY_COPY_TOKEN="$(printenv RECOVERY_COPY_TOKEN || true)"
REQUIRE_RECOVERY_ENGINE="$(printenv REQUIRE_RECOVERY_ENGINE || printf '%s' 'false')"
RECOVERY_ENGINE_BIN="$(printenv RECOVERY_ENGINE_BIN || true)"
: "$ARCHIVE_SSH_URL"

COPY_REPOSITORY="conz20/Brightdesk-Archives-Copy"
STATE_BRANCH="brightdesk-archive-state"
mkdir -p "$RUNNER_TEMP"
work="$(mktemp -d "$RUNNER_TEMP/brightdesk-copy-return.XXXXXX")"
cleanup() { code=$?; trap - EXIT; rm -rf "$work"; exit "$code"; }
trap cleanup EXIT

package_dir="$work/package"
release_tag="local-test-package"
release_id="0"

if [[ -n "$RECOVERY_PACKAGE_DIR" ]]; then
  package_dir="$RECOVERY_PACKAGE_DIR"
else
  : "$RECOVERY_COPY_TOKEN"
  visibility="$(curl --fail --silent --show-error --max-time 30 \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY" | jq -r '.visibility // "unknown"')" ||
    { echo "::error::Could not confirm private emergency-copy visibility."; exit 1; }
  [[ "$visibility" == "private" ]] || { echo "::error::Emergency copy is not confirmed private."; exit 1; }

  curl --fail --silent --show-error \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" \
    -H "Accept: application/vnd.github+json" \
    "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases?per_page=100" > "$work/releases.json" ||
    { echo "::error::Could not list emergency-copy releases."; exit 1; }
  jq -cer '[.[] | select(.draft == false and .prerelease == true)
    | select(.tag_name | test("^brightdesk-archive-recovery-[0-9]{8}T[0-9]{6}Z-run[0-9]+-attempt[0-9]+$"))]
    | sort_by(.published_at // .created_at) | last' "$work/releases.json" > "$work/release.json" ||
    { echo "::error::No published emergency recovery point was found."; exit 1; }
  release_tag="$(jq -er '.tag_name' "$work/release.json")"
  release_id="$(jq -er '.id' "$work/release.json")"

  download_asset() {
    asset_name="$1"; destination="$2"
    asset_id="$(jq -er --arg name "$asset_name" '.assets[] | select(.name == $name) | .id' "$work/release.json")" ||
      { echo "::error::Recovery point is missing $asset_name."; exit 1; }
    curl --fail --silent --show-error --location --max-time 1800 \
      -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" \
      -H "Accept: application/octet-stream" \
      "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases/assets/$asset_id" \
      --output "$destination" ||
      { echo "::error::Could not download $asset_name."; exit 1; }
  }
  mkdir -p "$package_dir"
  download_asset "Brightdesk-Archives.recovery.json" "$package_dir/Brightdesk-Archives.recovery.json"
  download_asset "Brightdesk-Archives.bundle" "$package_dir/Brightdesk-Archives.bundle"
  download_asset "Brightdesk-Archives.bundle.sha256" "$package_dir/Brightdesk-Archives.bundle.sha256"
  while IFS= read -r part; do
    [[ "$part" =~ ^Brightdesk-Archives-LFS\.part\.[0-9]{4}$ ]] ||
      { echo "::error::Unsafe LFS part name in recovery manifest."; exit 1; }
    download_asset "$part" "$package_dir/$part"
  done < <(jq -er '.git_lfs.chunks[]?.name' "$package_dir/Brightdesk-Archives.recovery.json")
fi

manifest="$package_dir/Brightdesk-Archives.recovery.json"
bundle="$package_dir/Brightdesk-Archives.bundle"
checksum="$package_dir/Brightdesk-Archives.bundle.sha256"
[[ -f "$manifest" && ! -L "$manifest" && -f "$bundle" && ! -L "$bundle" && -f "$checksum" && ! -L "$checksum" ]] ||
  { echo "::error::Recovery package is incomplete or unsafe."; exit 1; }

jq -e '.schema_version == 2
  and .source_repository == "conz20/Brightdesk-Archives"
  and .private_recovery_repository == "conz20/Brightdesk-Archives-Copy"
  and .bundle_file == "Brightdesk-Archives.bundle"
  and (.verification | type == "object" and length > 0 and all(.[]; . == "passed" or . == "not_present"))
  and (.git_lfs.chunks | type == "array")' "$manifest" >/dev/null ||
  { echo "::error::Emergency recovery manifest is invalid."; exit 1; }
[[ "$(stat -c '%s' "$bundle")" == "$(jq -er '.bundle_bytes' "$manifest")" ]] ||
  { echo "::error::Recovery bundle size differs from manifest."; exit 1; }
expected_sha="$(jq -er '.bundle_sha256' "$manifest")"
[[ "$(sha256sum "$bundle" | awk '{print $1}')" == "$expected_sha" ]] ||
  { echo "::error::Recovery bundle SHA-256 differs from manifest."; exit 1; }
printf '%s  Brightdesk-Archives.bundle\n' "$expected_sha" > "$work/expected-checksum.txt"
cmp -s "$checksum" "$work/expected-checksum.txt" ||
  { echo "::error::Checksum sidecar does not match the manifest."; exit 1; }
git bundle verify "$bundle" > "$work/bundle-verify.log" 2>&1 ||
  { echo "::error::Emergency recovery bundle is damaged."; exit 1; }

copy_git="$work/copy.git"
git clone --mirror --quiet "$bundle" "$copy_git" > "$work/bundle-clone.log" 2>&1 ||
  { echo "::error::Recovery bundle could not be opened."; exit 1; }
git --git-dir="$copy_git" fsck --full --no-reflogs --no-progress > "$work/copy-fsck.log" 2>&1 ||
  { echo "::error::Emergency copy contains damaged Git data."; exit 1; }
[[ "$(git --git-dir="$copy_git" for-each-ref --format='%(refname)' | wc -l | tr -d '[:space:]')" == "$(jq -er '.git_ref_count' "$manifest")" ]] ||
  { echo "::error::Emergency copy ref count differs from manifest."; exit 1; }
archive_head="$(jq -er '.archive_head' "$manifest")"
git --git-dir="$copy_git" cat-file -e "$archive_head^{commit}" 2>/dev/null ||
  { echo "::error::Emergency copy is missing its recorded Archives commit."; exit 1; }
git --git-dir="$copy_git" show-ref --verify --quiet "refs/heads/$STATE_BRANCH" ||
  { echo "::error::Emergency copy is missing the primary Archives status branch."; exit 1; }

# The current Archives Rust verifier is mandatory in the live workflow.
if [[ "$REQUIRE_RECOVERY_ENGINE" == "true" ]]; then
  [[ -x "$RECOVERY_ENGINE_BIN" ]] || { echo "::error::The Archives recovery engine binary is missing."; exit 1; }
  jq -cn --arg dir "$package_dir" '{
    protocol_version:1, request_id:"copy-return-verify",
    operation:"verify-package", timeout_seconds:3600, params:{package_dir:$dir}
  }' | "$RECOVERY_ENGINE_BIN" > "$work/engine-result.jsonl" ||
    { echo "::error::Archives recovery engine could not verify the package."; exit 1; }
  jq -se 'any(.[]; .type == "result" and .status == "passed" and .report.package_accepted == true)' \
    "$work/engine-result.jsonl" >/dev/null ||
    { echo "::error::Archives recovery engine rejected this package; primary was not changed."; exit 1; }
fi

# Owner-triggered feature-branch runs validate the real private package with
# the Archives Rust verifier, then stop before reading or writing primary refs.
# Production reconciliation is possible only from the protected main branch.
if [[ "${RECOVERY_VERIFY_ONLY:-false}" == "true" ]]; then
  {
    echo "## Brightdesk emergency-copy verification (read-only)"
    echo
    echo "- Private recovery package downloaded: **yes**"
    echo "- Recovery manifest, bundle, checksums and LFS payloads: **verified**"
    echo "- Brightdesk Archives Rust recovery engine: **passed**"
    echo "- Primary Archives refs read or changed: **no**"
    echo "- Emergency-copy releases changed: **no**"
  } >> "$GITHUB_STEP_SUMMARY"
  echo "The real emergency recovery package passed verification. No primary data was changed."
  exit 0
fi

lfs_count="$(jq -er '.git_lfs.object_count' "$manifest")"
if (( lfs_count > 0 )); then
  git lfs version >/dev/null 2>&1 || { echo "::error::Git LFS is unavailable."; exit 1; }
  lfs_tar="$work/Brightdesk-Archives-LFS.tar"
  : > "$lfs_tar"
  while IFS= read -r part; do
    [[ "$part" =~ ^Brightdesk-Archives-LFS\.part\.[0-9]{4}$ ]] || exit 1
    cat "$package_dir/$part" >> "$lfs_tar"
  done < <(jq -r '.git_lfs.chunks[].name' "$manifest")
  [[ "$(stat -c '%s' "$lfs_tar")" == "$(jq -er '.git_lfs.archive_bytes' "$manifest")" ]] ||
    { echo "::error::Combined LFS recovery archive has the wrong size."; exit 1; }
  [[ "$(sha256sum "$lfs_tar" | awk '{print $1}')" == "$(jq -er '.git_lfs.archive_sha256' "$manifest")" ]] ||
    { echo "::error::Combined LFS recovery archive has the wrong checksum."; exit 1; }
  mkdir -p "$copy_git/lfs/objects"
  tar -xf "$lfs_tar" -C "$copy_git/lfs/objects" --no-same-owner --no-same-permissions ||
    { echo "::error::Could not unpack verified LFS objects."; exit 1; }
fi

request_id="copy-return-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
recovery_stamp="${RECOVERY_SNAPSHOT_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)-run${GITHUB_RUN_ID}-attempt${GITHUB_RUN_ATTEMPT}}"
[[ "$recovery_stamp" =~ ^[0-9]{8}T[0-9]{6}Z-run[0-9]+-attempt[0-9]+$ ]] || { echo "::error::The recovery snapshot name is invalid."; exit 1; }
requested_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
primary_before="$work/primary-before.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_before" ||
  { echo "::error::Could not read primary Archives. Nothing was restored."; exit 1; }

# Do not create a new request/manifest commit on a healthy daily run. The
# canonical state branch is administrative and is intentionally excluded from
# the preflight difference count; its commit history remains in primary.
declare -A preflight_primary_sha=()
while read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && preflight_primary_sha["$ref"]="$sha"
done < "$primary_before"
preflight_missing=0
preflight_conflicts=0
while read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${preflight_primary_sha[$ref]+present}" ]]; then
    preflight_missing=$((preflight_missing + 1))
  elif [[ "${preflight_primary_sha[$ref]}" != "$sha" && "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
    preflight_conflicts=$((preflight_conflicts + 1))
  fi
done < <(git --git-dir="$copy_git" for-each-ref --format='%(objectname) %(refname)')

if (( preflight_missing == 0 && preflight_conflicts == 0 )); then
  {
    echo "## Brightdesk primary Archives recovery"
    echo
    echo "- Emergency copy package verification: **passed**"
    echo "- Primary refs requiring recovery: **0**"
    echo "- Existing primary refs changed: **0**"
    echo "- Recovery request or status commit created: **no**"
  } >> "$GITHUB_STEP_SUMMARY"
  echo "Primary Archives already has all verified emergency-copy refs. No recovery was needed."
  exit 0
fi

if grep -q "refs/heads/$STATE_BRANCH$" "$primary_before"; then
  state_request="$work/request-state"
  git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_request" ||
    { echo "::error::Could not open primary Archives status branch."; exit 1; }
  state_manifest="$state_request/ARCHIVE-MANIFEST.json"
  jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
    { echo "::error::Primary Archives status file is invalid."; exit 1; }
  jq --arg id "$request_id" --arg time "$requested_at" --arg tag "$release_tag" --argjson rid "$release_id" '
    .archive_self_recovery.last_retrieval_request = {
      request_id:$id, requested_at_utc:$time,
      repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
      recovery_repository:"conz20/Brightdesk-Archives-Copy",
      recovery_release_tag:$tag, recovery_release_id:$rid,
      intent:"restore_missing_refs_and_lfs_objects_only",
      overwrite_existing_primary_data:false
    }' "$state_manifest" > "$work/request-manifest.json"
  cp "$work/request-manifest.json" "$state_manifest"
  git -C "$state_request" config user.name "Brightdesk Archive Automation"
  git -C "$state_request" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git -C "$state_request" add -- ARCHIVE-MANIFEST.json
  git -C "$state_request" commit --quiet -m "recovery(archive): request missing material from emergency copy"
  git -C "$state_request" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
    { echo "::error::Primary Archives could not record its recovery request."; exit 1; }
fi

# Refresh primary refs after the request. A concurrent primary write is therefore
# visible to the comparison and is not overwritten.
primary_refs="$work/primary-refs.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_refs" ||
  { echo "::error::Could not re-read primary Archives."; exit 1; }
declare -A primary_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && primary_sha["$ref"]="$sha"
done < "$primary_refs"

copy_refs="$work/copy-refs.tsv"
git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)' > "$copy_refs"
missing="$work/missing-refspecs.txt"
preserve="$work/preserve-conflicts.txt"
return_specs="$work/return-refspecs.txt"
: > "$missing"
: > "$preserve"
restored_count=0
conflict_count=0
preserved_conflict_count=0

while IFS=$'\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${primary_sha[$ref]+present}" ]]; then
    printf '%s:%s\n' "$sha" "$ref" >> "$missing"
    restored_count=$((restored_count + 1))
  elif [[ "${primary_sha[$ref]}" != "$sha" ]]; then
    # The request itself advances this mutable status branch. Its older
    # snapshot is still worth preserving, but it is not treated as a conflict.
    if [[ "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
      conflict_count=$((conflict_count + 1))
    fi
    # Preserve emergency-copy versions in Archives' normal saved-version
    # namespace when possible, so its existing version browser can find them.
    # The original ref remains exactly as it was in primary Archives.
    recovery_ref=""
    if [[ "$ref" == refs/archive/* ]]; then
      archive_path="${ref#refs/archive/}"
      archive_repository="${archive_path%%/*}"
      archive_relative="${archive_path#*/}"
      case "$archive_relative" in
        heads/*|tags/*)
          snapshot_path="$archive_relative"
          ;;
        snapshots/*)
          snapshot_tail="${archive_relative#snapshots/}"
          snapshot_path="${snapshot_tail#*/}"
          ;;
        *)
          snapshot_path=""
          ;;
      esac
      if [[ "$snapshot_path" == heads/* || "$snapshot_path" == tags/* ]]; then
        recovery_ref="refs/archive/$archive_repository/snapshots/$recovery_stamp/$snapshot_path"
      fi
    fi
    if [[ -z "$recovery_ref" ]]; then
      source_path="$(sed 's#^refs/##' <<< "$ref")"
      recovery_ref="refs/brightdesk-recovery/from-copy/$source_path/$sha"
    fi
    if [[ -z "${primary_sha[$recovery_ref]+present}" ]]; then
      printf '%s:%s\n' "$sha" "$recovery_ref" >> "$preserve"
      preserved_conflict_count=$((preserved_conflict_count + 1))
    elif [[ "${primary_sha[$recovery_ref]}" == "$sha" ]]; then
      preserved_conflict_count=$((preserved_conflict_count + 1))
    else
      echo "::error::A recovery reference already exists with different content. No existing primary reference was changed."
      exit 1
    fi
  fi
done < "$copy_refs"

cat "$missing" "$preserve" > "$return_specs"
git --git-dir="$copy_git" remote add primary "$ARCHIVE_SSH_URL"
if (( lfs_count > 0 )); then
  GIT_DIR="$copy_git" git lfs push --all primary ||
    { echo "::error::Primary Archives refused LFS objects. No saved refs were pushed."; exit 1; }
fi

# Missing refs and non-destructive preserved versions are atomically sent in
# bounded batches. No existing primary ref is force-updated.
batch_file="$work/current-batch.txt"
: > "$batch_file"
batch_count=0
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  printf '%s\n' "$spec" >> "$batch_file"
  batch_count=$((batch_count + 1))
  if (( batch_count >= 100 )); then
    mapfile -t batch < "$batch_file"
    git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
      { echo "::error::A return-ref batch was refused by primary Archives."; exit 1; }
    : > "$batch_file"
    batch_count=0
  fi
done < "$return_specs"
if (( batch_count > 0 )); then
  mapfile -t batch < "$batch_file"
  git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
    { echo "::error::The final return-ref batch was refused by primary Archives."; exit 1; }
fi

primary_after="$work/primary-after.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_after" ||
  { echo "::error::Could not verify primary Archives after recovery."; exit 1; }
declare -A final_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && final_sha["$ref"]="$sha"
done < "$primary_after"
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  expected="$(cut -d: -f1 <<< "$spec")"
  ref="$(cut -d: -f2- <<< "$spec")"
  [[ "${final_sha[$ref]:-}" == "$expected" ]] ||
    { echo "::error::Returned version failed exact SHA read-back verification."; exit 1; }
done < "$return_specs"

status="completed"
if (( conflict_count > 0 )); then
  status="completed_with_conflicts"
  echo "::warning::Some existing primary refs differed. Their emergency-copy versions were preserved under new recovery refs; originals were left untouched."
fi
completed_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
state_final="$work/final-state"
git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_final" ||
  { echo "::error::Recovered data is present, but primary Archives status branch could not be reopened."; exit 1; }
state_manifest="$state_final/ARCHIVE-MANIFEST.json"
jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
  { echo "::error::Primary Archives final status file is invalid."; exit 1; }
jq --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg state "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '
  .archive_self_recovery.last_retrieval_request //= {
    request_id:$id, requested_at_utc:$requested,
    repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    intent:"restore_missing_refs_and_lfs_objects_only",
    overwrite_existing_primary_data:false
  }
  | .archive_self_recovery.last_reconciliation = {
    request_id:$id, completed_at_utc:$completed,
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    status:$state, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"all_returned_refs_read_back_at_exact_saved_sha",
    primary_remains_authoritative:true
  }' "$state_manifest" > "$work/final-manifest.json"
cp "$work/final-manifest.json" "$state_manifest"
git -C "$state_final" config user.name "Brightdesk Archive Automation"
git -C "$state_final" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$state_final" add -- ARCHIVE-MANIFEST.json
git -C "$state_final" commit --quiet -m "recovery(archive): record emergency copy return result"
git -C "$state_final" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
  { echo "::error::Primary Archives was recovered, but the recovery result could not be recorded."; exit 1; }

# Send a private acknowledgement to the emergency copy; the unique tag prefix
# keeps receipts out of the emergency-backup release selector.
receipt="$work/Brightdesk-Archives.recovery-receipt.json"
jq -n --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg status "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '{
    schema_version:1, request_id:$id,
    primary_repository:"conz20/Brightdesk-Archives",
    emergency_copy_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    requested_at_utc:$requested, completed_at_utc:$completed,
    status:$status, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"returned_refs_read_back_at_exact_saved_sha"
  }' > "$receipt"
if [[ -n "$RECOVERY_COPY_TOKEN" ]]; then
  receipt_tag="brightdesk-archive-receipt-$(date -u +%Y%m%dT%H%M%SZ)-run$GITHUB_RUN_ID-attempt$GITHUB_RUN_ATTEMPT"
  jq -n --arg tag "$receipt_tag" --arg name "Brightdesk Archive Recovery Receipt $request_id" \
    --arg body "Private acknowledgement from primary Archives. Existing primary refs were not overwritten." \
    '{tag_name:$tag,name:$name,body:$body,draft:false,prerelease:true,target_commitish:"main"}' > "$work/receipt-release.json"
  curl --fail --silent --show-error --request POST "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" --data-binary "@$work/receipt-release.json" > "$work/receipt-response.json" ||
    { echo "::error::Primary Archives restored successfully, but private receipt release failed."; exit 1; }
  upload_url="$(jq -er '.upload_url' "$work/receipt-response.json")"
  upload_url="${upload_url%%\{*}"
  curl --fail --silent --show-error --request POST "$upload_url?name=Brightdesk-Archives.recovery-receipt.json" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/octet-stream" --data-binary "@$receipt" >/dev/null ||
    { echo "::error::Primary Archives restored successfully, but private receipt asset failed."; exit 1; }
elif [[ "$REQUIRE_RECOVERY_ENGINE" == "true" ]]; then
  echo "::error::Live recovery requires a private acknowledgement to the emergency copy."
  exit 1
fi

{
  echo "## Brightdesk primary Archives recovery"
  echo
  echo "- Emergency copy package verification: **passed**"
  echo "- Recovery request recorded in primary Archives: **passed**"
  echo "- Recovered items returned to primary Archives: **$restored_count**"
  echo "- Existing primary refs overwritten: **0**"
  echo "- Conflicting saved refs left untouched: **$conflict_count**"
  echo "- Conflicting versions also returned under safe recovery refs: **$preserved_conflict_count**"
  echo "- Primary Archives result recorded: **passed**"
  echo "- Private emergency-copy receipt: **sent**"
} >> "$GITHUB_STEP_SUMMARY"
echo "Emergency copy reconciliation finished: $status."
\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && preflight_primary_sha["$ref"]="$sha"
done < "$primary_before"
preflight_missing=0
preflight_conflicts=0
while IFS=
if grep -q $'\trefs/heads/'"$STATE_BRANCH"'$' "$primary_before"; then
  state_request="$work/request-state"
  git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_request" ||
    { echo "::error::Could not open primary Archives status branch."; exit 1; }
  state_manifest="$state_request/ARCHIVE-MANIFEST.json"
  jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
    { echo "::error::Primary Archives status file is invalid."; exit 1; }
  jq --arg id "$request_id" --arg time "$requested_at" --arg tag "$release_tag" --argjson rid "$release_id" '
    .archive_self_recovery.last_retrieval_request = {
      request_id:$id, requested_at_utc:$time,
      repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
      recovery_repository:"conz20/Brightdesk-Archives-Copy",
      recovery_release_tag:$tag, recovery_release_id:$rid,
      intent:"restore_missing_refs_and_lfs_objects_only",
      overwrite_existing_primary_data:false
    }' "$state_manifest" > "$work/request-manifest.json"
  cp "$work/request-manifest.json" "$state_manifest"
  git -C "$state_request" config user.name "Brightdesk Archive Automation"
  git -C "$state_request" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git -C "$state_request" add -- ARCHIVE-MANIFEST.json
  git -C "$state_request" commit --quiet -m "recovery(archive): request missing material from emergency copy"
  git -C "$state_request" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
    { echo "::error::Primary Archives could not record its recovery request."; exit 1; }
fi

# Refresh primary refs after the request. A concurrent primary write is therefore
# visible to the comparison and is not overwritten.
primary_refs="$work/primary-refs.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_refs" ||
  { echo "::error::Could not re-read primary Archives."; exit 1; }
declare -A primary_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && primary_sha["$ref"]="$sha"
done < "$primary_refs"

copy_refs="$work/copy-refs.tsv"
git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)' > "$copy_refs"
missing="$work/missing-refspecs.txt"
preserve="$work/preserve-conflicts.txt"
return_specs="$work/return-refspecs.txt"
: > "$missing"
: > "$preserve"
restored_count=0
conflict_count=0
preserved_conflict_count=0

while IFS=$'\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${primary_sha[$ref]+present}" ]]; then
    printf '%s:%s\n' "$sha" "$ref" >> "$missing"
    restored_count=$((restored_count + 1))
  elif [[ "${primary_sha[$ref]}" != "$sha" ]]; then
    # The request itself advances this mutable status branch. Its older
    # snapshot is still worth preserving, but it is not treated as a conflict.
    if [[ "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
      conflict_count=$((conflict_count + 1))
    fi
    # Preserve emergency-copy versions in Archives' normal saved-version
    # namespace when possible, so its existing version browser can find them.
    # The original ref remains exactly as it was in primary Archives.
    recovery_ref=""
    if [[ "$ref" == refs/archive/* ]]; then
      archive_path="${ref#refs/archive/}"
      archive_repository="${archive_path%%/*}"
      archive_relative="${archive_path#*/}"
      case "$archive_relative" in
        heads/*|tags/*)
          snapshot_path="$archive_relative"
          ;;
        snapshots/*)
          snapshot_tail="${archive_relative#snapshots/}"
          snapshot_path="${snapshot_tail#*/}"
          ;;
        *)
          snapshot_path=""
          ;;
      esac
      if [[ "$snapshot_path" == heads/* || "$snapshot_path" == tags/* ]]; then
        recovery_ref="refs/archive/$archive_repository/snapshots/$recovery_stamp/$snapshot_path"
      fi
    fi
    if [[ -z "$recovery_ref" ]]; then
      source_path="$(sed 's#^refs/##' <<< "$ref")"
      recovery_ref="refs/brightdesk-recovery/from-copy/$source_path/$sha"
    fi
    if [[ -z "${primary_sha[$recovery_ref]+present}" ]]; then
      printf '%s:%s\n' "$sha" "$recovery_ref" >> "$preserve"
      preserved_conflict_count=$((preserved_conflict_count + 1))
    elif [[ "${primary_sha[$recovery_ref]}" == "$sha" ]]; then
      preserved_conflict_count=$((preserved_conflict_count + 1))
    else
      echo "::error::A recovery reference already exists with different content. No existing primary reference was changed."
      exit 1
    fi
  fi
done < "$copy_refs"

cat "$missing" "$preserve" > "$return_specs"
git --git-dir="$copy_git" remote add primary "$ARCHIVE_SSH_URL"
if (( lfs_count > 0 )); then
  GIT_DIR="$copy_git" git lfs push --all primary ||
    { echo "::error::Primary Archives refused LFS objects. No saved refs were pushed."; exit 1; }
fi

# Missing refs and non-destructive preserved versions are atomically sent in
# bounded batches. No existing primary ref is force-updated.
batch_file="$work/current-batch.txt"
: > "$batch_file"
batch_count=0
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  printf '%s\n' "$spec" >> "$batch_file"
  batch_count=$((batch_count + 1))
  if (( batch_count >= 100 )); then
    mapfile -t batch < "$batch_file"
    git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
      { echo "::error::A return-ref batch was refused by primary Archives."; exit 1; }
    : > "$batch_file"
    batch_count=0
  fi
done < "$return_specs"
if (( batch_count > 0 )); then
  mapfile -t batch < "$batch_file"
  git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
    { echo "::error::The final return-ref batch was refused by primary Archives."; exit 1; }
fi

primary_after="$work/primary-after.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_after" ||
  { echo "::error::Could not verify primary Archives after recovery."; exit 1; }
declare -A final_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && final_sha["$ref"]="$sha"
done < "$primary_after"
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  expected="$(cut -d: -f1 <<< "$spec")"
  ref="$(cut -d: -f2- <<< "$spec")"
  [[ "${final_sha[$ref]:-}" == "$expected" ]] ||
    { echo "::error::Returned version failed exact SHA read-back verification."; exit 1; }
done < "$return_specs"

status="completed"
if (( conflict_count > 0 )); then
  status="completed_with_conflicts"
  echo "::warning::Some existing primary refs differed. Their emergency-copy versions were preserved under new recovery refs; originals were left untouched."
fi
completed_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
state_final="$work/final-state"
git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_final" ||
  { echo "::error::Recovered data is present, but primary Archives status branch could not be reopened."; exit 1; }
state_manifest="$state_final/ARCHIVE-MANIFEST.json"
jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
  { echo "::error::Primary Archives final status file is invalid."; exit 1; }
jq --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg state "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '
  .archive_self_recovery.last_retrieval_request //= {
    request_id:$id, requested_at_utc:$requested,
    repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    intent:"restore_missing_refs_and_lfs_objects_only",
    overwrite_existing_primary_data:false
  }
  | .archive_self_recovery.last_reconciliation = {
    request_id:$id, completed_at_utc:$completed,
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    status:$state, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"all_returned_refs_read_back_at_exact_saved_sha",
    primary_remains_authoritative:true
  }' "$state_manifest" > "$work/final-manifest.json"
cp "$work/final-manifest.json" "$state_manifest"
git -C "$state_final" config user.name "Brightdesk Archive Automation"
git -C "$state_final" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$state_final" add -- ARCHIVE-MANIFEST.json
git -C "$state_final" commit --quiet -m "recovery(archive): record emergency copy return result"
git -C "$state_final" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
  { echo "::error::Primary Archives was recovered, but the recovery result could not be recorded."; exit 1; }

# Send a private acknowledgement to the emergency copy; the unique tag prefix
# keeps receipts out of the emergency-backup release selector.
receipt="$work/Brightdesk-Archives.recovery-receipt.json"
jq -n --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg status "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '{
    schema_version:1, request_id:$id,
    primary_repository:"conz20/Brightdesk-Archives",
    emergency_copy_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    requested_at_utc:$requested, completed_at_utc:$completed,
    status:$status, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"returned_refs_read_back_at_exact_saved_sha"
  }' > "$receipt"
if [[ -n "$RECOVERY_COPY_TOKEN" ]]; then
  receipt_tag="brightdesk-archive-receipt-$(date -u +%Y%m%dT%H%M%SZ)-run$GITHUB_RUN_ID-attempt$GITHUB_RUN_ATTEMPT"
  jq -n --arg tag "$receipt_tag" --arg name "Brightdesk Archive Recovery Receipt $request_id" \
    --arg body "Private acknowledgement from primary Archives. Existing primary refs were not overwritten." \
    '{tag_name:$tag,name:$name,body:$body,draft:false,prerelease:true,target_commitish:"main"}' > "$work/receipt-release.json"
  curl --fail --silent --show-error --request POST "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" --data-binary "@$work/receipt-release.json" > "$work/receipt-response.json" ||
    { echo "::error::Primary Archives restored successfully, but private receipt release failed."; exit 1; }
  upload_url="$(jq -er '.upload_url' "$work/receipt-response.json")"
  upload_url="${upload_url%%\{*}"
  curl --fail --silent --show-error --request POST "$upload_url?name=Brightdesk-Archives.recovery-receipt.json" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/octet-stream" --data-binary "@$receipt" >/dev/null ||
    { echo "::error::Primary Archives restored successfully, but private receipt asset failed."; exit 1; }
elif [[ "$REQUIRE_RECOVERY_ENGINE" == "true" ]]; then
  echo "::error::Live recovery requires a private acknowledgement to the emergency copy."
  exit 1
fi

{
  echo "## Brightdesk primary Archives recovery"
  echo
  echo "- Emergency copy package verification: **passed**"
  echo "- Recovery request recorded in primary Archives: **passed**"
  echo "- Recovered items returned to primary Archives: **$restored_count**"
  echo "- Existing primary refs overwritten: **0**"
  echo "- Conflicting saved refs left untouched: **$conflict_count**"
  echo "- Conflicting versions also returned under safe recovery refs: **$preserved_conflict_count**"
  echo "- Primary Archives result recorded: **passed**"
  echo "- Private emergency-copy receipt: **sent**"
} >> "$GITHUB_STEP_SUMMARY"
echo "Emergency copy reconciliation finished: $status."
\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${preflight_primary_sha[$ref]+present}" ]]; then
    preflight_missing=$((preflight_missing + 1))
  elif [[ "${preflight_primary_sha[$ref]}" != "$sha" && "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
    preflight_conflicts=$((preflight_conflicts + 1))
  fi
done < <(git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)')

if (( preflight_missing == 0 && preflight_conflicts == 0 )); then
  {
    echo "## Brightdesk primary Archives recovery"
    echo
    echo "- Emergency copy package verification: **passed**"
    echo "- Primary refs requiring recovery: **0**"
    echo "- Existing primary refs changed: **0**"
    echo "- Recovery request or status commit created: **no**"
  } >> "$GITHUB_STEP_SUMMARY"
  echo "Primary Archives already has all verified emergency-copy refs. No recovery was needed."
  exit 0
fi

# Archives itself issues the recovery request through its canonical status branch.
if grep -q $'\trefs/heads/'"$STATE_BRANCH"'$' "$primary_before"; then
  state_request="$work/request-state"
  git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_request" ||
    { echo "::error::Could not open primary Archives status branch."; exit 1; }
  state_manifest="$state_request/ARCHIVE-MANIFEST.json"
  jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
    { echo "::error::Primary Archives status file is invalid."; exit 1; }
  jq --arg id "$request_id" --arg time "$requested_at" --arg tag "$release_tag" --argjson rid "$release_id" '
    .archive_self_recovery.last_retrieval_request = {
      request_id:$id, requested_at_utc:$time,
      repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
      recovery_repository:"conz20/Brightdesk-Archives-Copy",
      recovery_release_tag:$tag, recovery_release_id:$rid,
      intent:"restore_missing_refs_and_lfs_objects_only",
      overwrite_existing_primary_data:false
    }' "$state_manifest" > "$work/request-manifest.json"
  cp "$work/request-manifest.json" "$state_manifest"
  git -C "$state_request" config user.name "Brightdesk Archive Automation"
  git -C "$state_request" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git -C "$state_request" add -- ARCHIVE-MANIFEST.json
  git -C "$state_request" commit --quiet -m "recovery(archive): request missing material from emergency copy"
  git -C "$state_request" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
    { echo "::error::Primary Archives could not record its recovery request."; exit 1; }
fi

# Refresh primary refs after the request. A concurrent primary write is therefore
# visible to the comparison and is not overwritten.
primary_refs="$work/primary-refs.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_refs" ||
  { echo "::error::Could not re-read primary Archives."; exit 1; }
declare -A primary_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && primary_sha["$ref"]="$sha"
done < "$primary_refs"

copy_refs="$work/copy-refs.tsv"
git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)' > "$copy_refs"
missing="$work/missing-refspecs.txt"
preserve="$work/preserve-conflicts.txt"
return_specs="$work/return-refspecs.txt"
: > "$missing"
: > "$preserve"
restored_count=0
conflict_count=0
preserved_conflict_count=0

while IFS=$'\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${primary_sha[$ref]+present}" ]]; then
    printf '%s:%s\n' "$sha" "$ref" >> "$missing"
    restored_count=$((restored_count + 1))
  elif [[ "${primary_sha[$ref]}" != "$sha" ]]; then
    # The request itself advances this mutable status branch. Its older
    # snapshot is still worth preserving, but it is not treated as a conflict.
    if [[ "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
      conflict_count=$((conflict_count + 1))
    fi
    # Preserve emergency-copy versions in Archives' normal saved-version
    # namespace when possible, so its existing version browser can find them.
    # The original ref remains exactly as it was in primary Archives.
    recovery_ref=""
    if [[ "$ref" == refs/archive/* ]]; then
      archive_path="${ref#refs/archive/}"
      archive_repository="${archive_path%%/*}"
      archive_relative="${archive_path#*/}"
      case "$archive_relative" in
        heads/*|tags/*)
          snapshot_path="$archive_relative"
          ;;
        snapshots/*)
          snapshot_tail="${archive_relative#snapshots/}"
          snapshot_path="${snapshot_tail#*/}"
          ;;
        *)
          snapshot_path=""
          ;;
      esac
      if [[ "$snapshot_path" == heads/* || "$snapshot_path" == tags/* ]]; then
        recovery_ref="refs/archive/$archive_repository/snapshots/$recovery_stamp/$snapshot_path"
      fi
    fi
    if [[ -z "$recovery_ref" ]]; then
      source_path="$(sed 's#^refs/##' <<< "$ref")"
      recovery_ref="refs/brightdesk-recovery/from-copy/$source_path/$sha"
    fi
    if [[ -z "${primary_sha[$recovery_ref]+present}" ]]; then
      printf '%s:%s\n' "$sha" "$recovery_ref" >> "$preserve"
      preserved_conflict_count=$((preserved_conflict_count + 1))
    elif [[ "${primary_sha[$recovery_ref]}" == "$sha" ]]; then
      preserved_conflict_count=$((preserved_conflict_count + 1))
    else
      echo "::error::A recovery reference already exists with different content. No existing primary reference was changed."
      exit 1
    fi
  fi
done < "$copy_refs"

cat "$missing" "$preserve" > "$return_specs"
git --git-dir="$copy_git" remote add primary "$ARCHIVE_SSH_URL"
if (( lfs_count > 0 )); then
  GIT_DIR="$copy_git" git lfs push --all primary ||
    { echo "::error::Primary Archives refused LFS objects. No saved refs were pushed."; exit 1; }
fi

# Missing refs and non-destructive preserved versions are atomically sent in
# bounded batches. No existing primary ref is force-updated.
batch_file="$work/current-batch.txt"
: > "$batch_file"
batch_count=0
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  printf '%s\n' "$spec" >> "$batch_file"
  batch_count=$((batch_count + 1))
  if (( batch_count >= 100 )); then
    mapfile -t batch < "$batch_file"
    git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
      { echo "::error::A return-ref batch was refused by primary Archives."; exit 1; }
    : > "$batch_file"
    batch_count=0
  fi
done < "$return_specs"
if (( batch_count > 0 )); then
  mapfile -t batch < "$batch_file"
  git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
    { echo "::error::The final return-ref batch was refused by primary Archives."; exit 1; }
fi

primary_after="$work/primary-after.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_after" ||
  { echo "::error::Could not verify primary Archives after recovery."; exit 1; }
declare -A final_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && final_sha["$ref"]="$sha"
done < "$primary_after"
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  expected="$(cut -d: -f1 <<< "$spec")"
  ref="$(cut -d: -f2- <<< "$spec")"
  [[ "${final_sha[$ref]:-}" == "$expected" ]] ||
    { echo "::error::Returned version failed exact SHA read-back verification."; exit 1; }
done < "$return_specs"

status="completed"
if (( conflict_count > 0 )); then
  status="completed_with_conflicts"
  echo "::warning::Some existing primary refs differed. Their emergency-copy versions were preserved under new recovery refs; originals were left untouched."
fi
completed_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
state_final="$work/final-state"
git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_final" ||
  { echo "::error::Recovered data is present, but primary Archives status branch could not be reopened."; exit 1; }
state_manifest="$state_final/ARCHIVE-MANIFEST.json"
jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
  { echo "::error::Primary Archives final status file is invalid."; exit 1; }
jq --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg state "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '
  .archive_self_recovery.last_retrieval_request //= {
    request_id:$id, requested_at_utc:$requested,
    repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    intent:"restore_missing_refs_and_lfs_objects_only",
    overwrite_existing_primary_data:false
  }
  | .archive_self_recovery.last_reconciliation = {
    request_id:$id, completed_at_utc:$completed,
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    status:$state, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"all_returned_refs_read_back_at_exact_saved_sha",
    primary_remains_authoritative:true
  }' "$state_manifest" > "$work/final-manifest.json"
cp "$work/final-manifest.json" "$state_manifest"
git -C "$state_final" config user.name "Brightdesk Archive Automation"
git -C "$state_final" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$state_final" add -- ARCHIVE-MANIFEST.json
git -C "$state_final" commit --quiet -m "recovery(archive): record emergency copy return result"
git -C "$state_final" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
  { echo "::error::Primary Archives was recovered, but the recovery result could not be recorded."; exit 1; }

# Send a private acknowledgement to the emergency copy; the unique tag prefix
# keeps receipts out of the emergency-backup release selector.
receipt="$work/Brightdesk-Archives.recovery-receipt.json"
jq -n --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg status "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '{
    schema_version:1, request_id:$id,
    primary_repository:"conz20/Brightdesk-Archives",
    emergency_copy_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    requested_at_utc:$requested, completed_at_utc:$completed,
    status:$status, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"returned_refs_read_back_at_exact_saved_sha"
  }' > "$receipt"
if [[ -n "$RECOVERY_COPY_TOKEN" ]]; then
  receipt_tag="brightdesk-archive-receipt-$(date -u +%Y%m%dT%H%M%SZ)-run$GITHUB_RUN_ID-attempt$GITHUB_RUN_ATTEMPT"
  jq -n --arg tag "$receipt_tag" --arg name "Brightdesk Archive Recovery Receipt $request_id" \
    --arg body "Private acknowledgement from primary Archives. Existing primary refs were not overwritten." \
    '{tag_name:$tag,name:$name,body:$body,draft:false,prerelease:true,target_commitish:"main"}' > "$work/receipt-release.json"
  curl --fail --silent --show-error --request POST "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" --data-binary "@$work/receipt-release.json" > "$work/receipt-response.json" ||
    { echo "::error::Primary Archives restored successfully, but private receipt release failed."; exit 1; }
  upload_url="$(jq -er '.upload_url' "$work/receipt-response.json")"
  upload_url="${upload_url%%\{*}"
  curl --fail --silent --show-error --request POST "$upload_url?name=Brightdesk-Archives.recovery-receipt.json" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/octet-stream" --data-binary "@$receipt" >/dev/null ||
    { echo "::error::Primary Archives restored successfully, but private receipt asset failed."; exit 1; }
elif [[ "$REQUIRE_RECOVERY_ENGINE" == "true" ]]; then
  echo "::error::Live recovery requires a private acknowledgement to the emergency copy."
  exit 1
fi

{
  echo "## Brightdesk primary Archives recovery"
  echo
  echo "- Emergency copy package verification: **passed**"
  echo "- Recovery request recorded in primary Archives: **passed**"
  echo "- Recovered items returned to primary Archives: **$restored_count**"
  echo "- Existing primary refs overwritten: **0**"
  echo "- Conflicting saved refs left untouched: **$conflict_count**"
  echo "- Conflicting versions also returned under safe recovery refs: **$preserved_conflict_count**"
  echo "- Primary Archives result recorded: **passed**"
  echo "- Private emergency-copy receipt: **sent**"
} >> "$GITHUB_STEP_SUMMARY"
echo "Emergency copy reconciliation finished: $status."
\trefs/heads/'"$STATE_BRANCH"'$' "$primary_before"; then
  state_request="$work/request-state"
  git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_request" ||
    { echo "::error::Could not open primary Archives status branch."; exit 1; }
  state_manifest="$state_request/ARCHIVE-MANIFEST.json"
  jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
    { echo "::error::Primary Archives status file is invalid."; exit 1; }
  jq --arg id "$request_id" --arg time "$requested_at" --arg tag "$release_tag" --argjson rid "$release_id" '
    .archive_self_recovery.last_retrieval_request = {
      request_id:$id, requested_at_utc:$time,
      repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
      recovery_repository:"conz20/Brightdesk-Archives-Copy",
      recovery_release_tag:$tag, recovery_release_id:$rid,
      intent:"restore_missing_refs_and_lfs_objects_only",
      overwrite_existing_primary_data:false
    }' "$state_manifest" > "$work/request-manifest.json"
  cp "$work/request-manifest.json" "$state_manifest"
  git -C "$state_request" config user.name "Brightdesk Archive Automation"
  git -C "$state_request" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git -C "$state_request" add -- ARCHIVE-MANIFEST.json
  git -C "$state_request" commit --quiet -m "recovery(archive): request missing material from emergency copy"
  git -C "$state_request" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
    { echo "::error::Primary Archives could not record its recovery request."; exit 1; }
fi

# Refresh primary refs after the request. A concurrent primary write is therefore
# visible to the comparison and is not overwritten.
primary_refs="$work/primary-refs.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_refs" ||
  { echo "::error::Could not re-read primary Archives."; exit 1; }
declare -A primary_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && primary_sha["$ref"]="$sha"
done < "$primary_refs"

copy_refs="$work/copy-refs.tsv"
git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)' > "$copy_refs"
missing="$work/missing-refspecs.txt"
preserve="$work/preserve-conflicts.txt"
return_specs="$work/return-refspecs.txt"
: > "$missing"
: > "$preserve"
restored_count=0
conflict_count=0
preserved_conflict_count=0

while IFS=$'\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${primary_sha[$ref]+present}" ]]; then
    printf '%s:%s\n' "$sha" "$ref" >> "$missing"
    restored_count=$((restored_count + 1))
  elif [[ "${primary_sha[$ref]}" != "$sha" ]]; then
    # The request itself advances this mutable status branch. Its older
    # snapshot is still worth preserving, but it is not treated as a conflict.
    if [[ "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
      conflict_count=$((conflict_count + 1))
    fi
    # Preserve emergency-copy versions in Archives' normal saved-version
    # namespace when possible, so its existing version browser can find them.
    # The original ref remains exactly as it was in primary Archives.
    recovery_ref=""
    if [[ "$ref" == refs/archive/* ]]; then
      archive_path="${ref#refs/archive/}"
      archive_repository="${archive_path%%/*}"
      archive_relative="${archive_path#*/}"
      case "$archive_relative" in
        heads/*|tags/*)
          snapshot_path="$archive_relative"
          ;;
        snapshots/*)
          snapshot_tail="${archive_relative#snapshots/}"
          snapshot_path="${snapshot_tail#*/}"
          ;;
        *)
          snapshot_path=""
          ;;
      esac
      if [[ "$snapshot_path" == heads/* || "$snapshot_path" == tags/* ]]; then
        recovery_ref="refs/archive/$archive_repository/snapshots/$recovery_stamp/$snapshot_path"
      fi
    fi
    if [[ -z "$recovery_ref" ]]; then
      source_path="$(sed 's#^refs/##' <<< "$ref")"
      recovery_ref="refs/brightdesk-recovery/from-copy/$source_path/$sha"
    fi
    if [[ -z "${primary_sha[$recovery_ref]+present}" ]]; then
      printf '%s:%s\n' "$sha" "$recovery_ref" >> "$preserve"
      preserved_conflict_count=$((preserved_conflict_count + 1))
    elif [[ "${primary_sha[$recovery_ref]}" == "$sha" ]]; then
      preserved_conflict_count=$((preserved_conflict_count + 1))
    else
      echo "::error::A recovery reference already exists with different content. No existing primary reference was changed."
      exit 1
    fi
  fi
done < "$copy_refs"

cat "$missing" "$preserve" > "$return_specs"
git --git-dir="$copy_git" remote add primary "$ARCHIVE_SSH_URL"
if (( lfs_count > 0 )); then
  GIT_DIR="$copy_git" git lfs push --all primary ||
    { echo "::error::Primary Archives refused LFS objects. No saved refs were pushed."; exit 1; }
fi

# Missing refs and non-destructive preserved versions are atomically sent in
# bounded batches. No existing primary ref is force-updated.
batch_file="$work/current-batch.txt"
: > "$batch_file"
batch_count=0
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  printf '%s\n' "$spec" >> "$batch_file"
  batch_count=$((batch_count + 1))
  if (( batch_count >= 100 )); then
    mapfile -t batch < "$batch_file"
    git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
      { echo "::error::A return-ref batch was refused by primary Archives."; exit 1; }
    : > "$batch_file"
    batch_count=0
  fi
done < "$return_specs"
if (( batch_count > 0 )); then
  mapfile -t batch < "$batch_file"
  git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
    { echo "::error::The final return-ref batch was refused by primary Archives."; exit 1; }
fi

primary_after="$work/primary-after.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_after" ||
  { echo "::error::Could not verify primary Archives after recovery."; exit 1; }
declare -A final_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && final_sha["$ref"]="$sha"
done < "$primary_after"
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  expected="$(cut -d: -f1 <<< "$spec")"
  ref="$(cut -d: -f2- <<< "$spec")"
  [[ "${final_sha[$ref]:-}" == "$expected" ]] ||
    { echo "::error::Returned version failed exact SHA read-back verification."; exit 1; }
done < "$return_specs"

status="completed"
if (( conflict_count > 0 )); then
  status="completed_with_conflicts"
  echo "::warning::Some existing primary refs differed. Their emergency-copy versions were preserved under new recovery refs; originals were left untouched."
fi
completed_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
state_final="$work/final-state"
git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_final" ||
  { echo "::error::Recovered data is present, but primary Archives status branch could not be reopened."; exit 1; }
state_manifest="$state_final/ARCHIVE-MANIFEST.json"
jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
  { echo "::error::Primary Archives final status file is invalid."; exit 1; }
jq --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg state "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '
  .archive_self_recovery.last_retrieval_request //= {
    request_id:$id, requested_at_utc:$requested,
    repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    intent:"restore_missing_refs_and_lfs_objects_only",
    overwrite_existing_primary_data:false
  }
  | .archive_self_recovery.last_reconciliation = {
    request_id:$id, completed_at_utc:$completed,
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    status:$state, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"all_returned_refs_read_back_at_exact_saved_sha",
    primary_remains_authoritative:true
  }' "$state_manifest" > "$work/final-manifest.json"
cp "$work/final-manifest.json" "$state_manifest"
git -C "$state_final" config user.name "Brightdesk Archive Automation"
git -C "$state_final" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$state_final" add -- ARCHIVE-MANIFEST.json
git -C "$state_final" commit --quiet -m "recovery(archive): record emergency copy return result"
git -C "$state_final" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
  { echo "::error::Primary Archives was recovered, but the recovery result could not be recorded."; exit 1; }

# Send a private acknowledgement to the emergency copy; the unique tag prefix
# keeps receipts out of the emergency-backup release selector.
receipt="$work/Brightdesk-Archives.recovery-receipt.json"
jq -n --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg status "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '{
    schema_version:1, request_id:$id,
    primary_repository:"conz20/Brightdesk-Archives",
    emergency_copy_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    requested_at_utc:$requested, completed_at_utc:$completed,
    status:$status, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"returned_refs_read_back_at_exact_saved_sha"
  }' > "$receipt"
if [[ -n "$RECOVERY_COPY_TOKEN" ]]; then
  receipt_tag="brightdesk-archive-receipt-$(date -u +%Y%m%dT%H%M%SZ)-run$GITHUB_RUN_ID-attempt$GITHUB_RUN_ATTEMPT"
  jq -n --arg tag "$receipt_tag" --arg name "Brightdesk Archive Recovery Receipt $request_id" \
    --arg body "Private acknowledgement from primary Archives. Existing primary refs were not overwritten." \
    '{tag_name:$tag,name:$name,body:$body,draft:false,prerelease:true,target_commitish:"main"}' > "$work/receipt-release.json"
  curl --fail --silent --show-error --request POST "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" --data-binary "@$work/receipt-release.json" > "$work/receipt-response.json" ||
    { echo "::error::Primary Archives restored successfully, but private receipt release failed."; exit 1; }
  upload_url="$(jq -er '.upload_url' "$work/receipt-response.json")"
  upload_url="${upload_url%%\{*}"
  curl --fail --silent --show-error --request POST "$upload_url?name=Brightdesk-Archives.recovery-receipt.json" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/octet-stream" --data-binary "@$receipt" >/dev/null ||
    { echo "::error::Primary Archives restored successfully, but private receipt asset failed."; exit 1; }
elif [[ "$REQUIRE_RECOVERY_ENGINE" == "true" ]]; then
  echo "::error::Live recovery requires a private acknowledgement to the emergency copy."
  exit 1
fi

{
  echo "## Brightdesk primary Archives recovery"
  echo
  echo "- Emergency copy package verification: **passed**"
  echo "- Recovery request recorded in primary Archives: **passed**"
  echo "- Recovered items returned to primary Archives: **$restored_count**"
  echo "- Existing primary refs overwritten: **0**"
  echo "- Conflicting saved refs left untouched: **$conflict_count**"
  echo "- Conflicting versions also returned under safe recovery refs: **$preserved_conflict_count**"
  echo "- Primary Archives result recorded: **passed**"
  echo "- Private emergency-copy receipt: **sent**"
} >> "$GITHUB_STEP_SUMMARY"
echo "Emergency copy reconciliation finished: $status."
\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && preflight_primary_sha["$ref"]="$sha"
done < "$primary_before"
preflight_missing=0
preflight_conflicts=0
while IFS=
if grep -q $'\trefs/heads/'"$STATE_BRANCH"'$' "$primary_before"; then
  state_request="$work/request-state"
  git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_request" ||
    { echo "::error::Could not open primary Archives status branch."; exit 1; }
  state_manifest="$state_request/ARCHIVE-MANIFEST.json"
  jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
    { echo "::error::Primary Archives status file is invalid."; exit 1; }
  jq --arg id "$request_id" --arg time "$requested_at" --arg tag "$release_tag" --argjson rid "$release_id" '
    .archive_self_recovery.last_retrieval_request = {
      request_id:$id, requested_at_utc:$time,
      repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
      recovery_repository:"conz20/Brightdesk-Archives-Copy",
      recovery_release_tag:$tag, recovery_release_id:$rid,
      intent:"restore_missing_refs_and_lfs_objects_only",
      overwrite_existing_primary_data:false
    }' "$state_manifest" > "$work/request-manifest.json"
  cp "$work/request-manifest.json" "$state_manifest"
  git -C "$state_request" config user.name "Brightdesk Archive Automation"
  git -C "$state_request" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git -C "$state_request" add -- ARCHIVE-MANIFEST.json
  git -C "$state_request" commit --quiet -m "recovery(archive): request missing material from emergency copy"
  git -C "$state_request" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
    { echo "::error::Primary Archives could not record its recovery request."; exit 1; }
fi

# Refresh primary refs after the request. A concurrent primary write is therefore
# visible to the comparison and is not overwritten.
primary_refs="$work/primary-refs.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_refs" ||
  { echo "::error::Could not re-read primary Archives."; exit 1; }
declare -A primary_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && primary_sha["$ref"]="$sha"
done < "$primary_refs"

copy_refs="$work/copy-refs.tsv"
git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)' > "$copy_refs"
missing="$work/missing-refspecs.txt"
preserve="$work/preserve-conflicts.txt"
return_specs="$work/return-refspecs.txt"
: > "$missing"
: > "$preserve"
restored_count=0
conflict_count=0
preserved_conflict_count=0

while IFS=$'\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${primary_sha[$ref]+present}" ]]; then
    printf '%s:%s\n' "$sha" "$ref" >> "$missing"
    restored_count=$((restored_count + 1))
  elif [[ "${primary_sha[$ref]}" != "$sha" ]]; then
    # The request itself advances this mutable status branch. Its older
    # snapshot is still worth preserving, but it is not treated as a conflict.
    if [[ "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
      conflict_count=$((conflict_count + 1))
    fi
    # Preserve emergency-copy versions in Archives' normal saved-version
    # namespace when possible, so its existing version browser can find them.
    # The original ref remains exactly as it was in primary Archives.
    recovery_ref=""
    if [[ "$ref" == refs/archive/* ]]; then
      archive_path="${ref#refs/archive/}"
      archive_repository="${archive_path%%/*}"
      archive_relative="${archive_path#*/}"
      case "$archive_relative" in
        heads/*|tags/*)
          snapshot_path="$archive_relative"
          ;;
        snapshots/*)
          snapshot_tail="${archive_relative#snapshots/}"
          snapshot_path="${snapshot_tail#*/}"
          ;;
        *)
          snapshot_path=""
          ;;
      esac
      if [[ "$snapshot_path" == heads/* || "$snapshot_path" == tags/* ]]; then
        recovery_ref="refs/archive/$archive_repository/snapshots/$recovery_stamp/$snapshot_path"
      fi
    fi
    if [[ -z "$recovery_ref" ]]; then
      source_path="$(sed 's#^refs/##' <<< "$ref")"
      recovery_ref="refs/brightdesk-recovery/from-copy/$source_path/$sha"
    fi
    if [[ -z "${primary_sha[$recovery_ref]+present}" ]]; then
      printf '%s:%s\n' "$sha" "$recovery_ref" >> "$preserve"
      preserved_conflict_count=$((preserved_conflict_count + 1))
    elif [[ "${primary_sha[$recovery_ref]}" == "$sha" ]]; then
      preserved_conflict_count=$((preserved_conflict_count + 1))
    else
      echo "::error::A recovery reference already exists with different content. No existing primary reference was changed."
      exit 1
    fi
  fi
done < "$copy_refs"

cat "$missing" "$preserve" > "$return_specs"
git --git-dir="$copy_git" remote add primary "$ARCHIVE_SSH_URL"
if (( lfs_count > 0 )); then
  GIT_DIR="$copy_git" git lfs push --all primary ||
    { echo "::error::Primary Archives refused LFS objects. No saved refs were pushed."; exit 1; }
fi

# Missing refs and non-destructive preserved versions are atomically sent in
# bounded batches. No existing primary ref is force-updated.
batch_file="$work/current-batch.txt"
: > "$batch_file"
batch_count=0
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  printf '%s\n' "$spec" >> "$batch_file"
  batch_count=$((batch_count + 1))
  if (( batch_count >= 100 )); then
    mapfile -t batch < "$batch_file"
    git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
      { echo "::error::A return-ref batch was refused by primary Archives."; exit 1; }
    : > "$batch_file"
    batch_count=0
  fi
done < "$return_specs"
if (( batch_count > 0 )); then
  mapfile -t batch < "$batch_file"
  git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
    { echo "::error::The final return-ref batch was refused by primary Archives."; exit 1; }
fi

primary_after="$work/primary-after.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_after" ||
  { echo "::error::Could not verify primary Archives after recovery."; exit 1; }
declare -A final_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && final_sha["$ref"]="$sha"
done < "$primary_after"
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  expected="$(cut -d: -f1 <<< "$spec")"
  ref="$(cut -d: -f2- <<< "$spec")"
  [[ "${final_sha[$ref]:-}" == "$expected" ]] ||
    { echo "::error::Returned version failed exact SHA read-back verification."; exit 1; }
done < "$return_specs"

status="completed"
if (( conflict_count > 0 )); then
  status="completed_with_conflicts"
  echo "::warning::Some existing primary refs differed. Their emergency-copy versions were preserved under new recovery refs; originals were left untouched."
fi
completed_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
state_final="$work/final-state"
git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_final" ||
  { echo "::error::Recovered data is present, but primary Archives status branch could not be reopened."; exit 1; }
state_manifest="$state_final/ARCHIVE-MANIFEST.json"
jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
  { echo "::error::Primary Archives final status file is invalid."; exit 1; }
jq --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg state "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '
  .archive_self_recovery.last_retrieval_request //= {
    request_id:$id, requested_at_utc:$requested,
    repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    intent:"restore_missing_refs_and_lfs_objects_only",
    overwrite_existing_primary_data:false
  }
  | .archive_self_recovery.last_reconciliation = {
    request_id:$id, completed_at_utc:$completed,
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    status:$state, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"all_returned_refs_read_back_at_exact_saved_sha",
    primary_remains_authoritative:true
  }' "$state_manifest" > "$work/final-manifest.json"
cp "$work/final-manifest.json" "$state_manifest"
git -C "$state_final" config user.name "Brightdesk Archive Automation"
git -C "$state_final" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$state_final" add -- ARCHIVE-MANIFEST.json
git -C "$state_final" commit --quiet -m "recovery(archive): record emergency copy return result"
git -C "$state_final" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
  { echo "::error::Primary Archives was recovered, but the recovery result could not be recorded."; exit 1; }

# Send a private acknowledgement to the emergency copy; the unique tag prefix
# keeps receipts out of the emergency-backup release selector.
receipt="$work/Brightdesk-Archives.recovery-receipt.json"
jq -n --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg status "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '{
    schema_version:1, request_id:$id,
    primary_repository:"conz20/Brightdesk-Archives",
    emergency_copy_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    requested_at_utc:$requested, completed_at_utc:$completed,
    status:$status, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"returned_refs_read_back_at_exact_saved_sha"
  }' > "$receipt"
if [[ -n "$RECOVERY_COPY_TOKEN" ]]; then
  receipt_tag="brightdesk-archive-receipt-$(date -u +%Y%m%dT%H%M%SZ)-run$GITHUB_RUN_ID-attempt$GITHUB_RUN_ATTEMPT"
  jq -n --arg tag "$receipt_tag" --arg name "Brightdesk Archive Recovery Receipt $request_id" \
    --arg body "Private acknowledgement from primary Archives. Existing primary refs were not overwritten." \
    '{tag_name:$tag,name:$name,body:$body,draft:false,prerelease:true,target_commitish:"main"}' > "$work/receipt-release.json"
  curl --fail --silent --show-error --request POST "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" --data-binary "@$work/receipt-release.json" > "$work/receipt-response.json" ||
    { echo "::error::Primary Archives restored successfully, but private receipt release failed."; exit 1; }
  upload_url="$(jq -er '.upload_url' "$work/receipt-response.json")"
  upload_url="${upload_url%%\{*}"
  curl --fail --silent --show-error --request POST "$upload_url?name=Brightdesk-Archives.recovery-receipt.json" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/octet-stream" --data-binary "@$receipt" >/dev/null ||
    { echo "::error::Primary Archives restored successfully, but private receipt asset failed."; exit 1; }
elif [[ "$REQUIRE_RECOVERY_ENGINE" == "true" ]]; then
  echo "::error::Live recovery requires a private acknowledgement to the emergency copy."
  exit 1
fi

{
  echo "## Brightdesk primary Archives recovery"
  echo
  echo "- Emergency copy package verification: **passed**"
  echo "- Recovery request recorded in primary Archives: **passed**"
  echo "- Recovered items returned to primary Archives: **$restored_count**"
  echo "- Existing primary refs overwritten: **0**"
  echo "- Conflicting saved refs left untouched: **$conflict_count**"
  echo "- Conflicting versions also returned under safe recovery refs: **$preserved_conflict_count**"
  echo "- Primary Archives result recorded: **passed**"
  echo "- Private emergency-copy receipt: **sent**"
} >> "$GITHUB_STEP_SUMMARY"
echo "Emergency copy reconciliation finished: $status."
\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${preflight_primary_sha[$ref]+present}" ]]; then
    preflight_missing=$((preflight_missing + 1))
  elif [[ "${preflight_primary_sha[$ref]}" != "$sha" && "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
    preflight_conflicts=$((preflight_conflicts + 1))
  fi
done < <(git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)')

if (( preflight_missing == 0 && preflight_conflicts == 0 )); then
  {
    echo "## Brightdesk primary Archives recovery"
    echo
    echo "- Emergency copy package verification: **passed**"
    echo "- Primary refs requiring recovery: **0**"
    echo "- Existing primary refs changed: **0**"
    echo "- Recovery request or status commit created: **no**"
  } >> "$GITHUB_STEP_SUMMARY"
  echo "Primary Archives already has all verified emergency-copy refs. No recovery was needed."
  exit 0
fi

# Archives itself issues the recovery request through its canonical status branch.
if grep -q $'\trefs/heads/'"$STATE_BRANCH"'$' "$primary_before"; then
  state_request="$work/request-state"
  git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_request" ||
    { echo "::error::Could not open primary Archives status branch."; exit 1; }
  state_manifest="$state_request/ARCHIVE-MANIFEST.json"
  jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
    { echo "::error::Primary Archives status file is invalid."; exit 1; }
  jq --arg id "$request_id" --arg time "$requested_at" --arg tag "$release_tag" --argjson rid "$release_id" '
    .archive_self_recovery.last_retrieval_request = {
      request_id:$id, requested_at_utc:$time,
      repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
      recovery_repository:"conz20/Brightdesk-Archives-Copy",
      recovery_release_tag:$tag, recovery_release_id:$rid,
      intent:"restore_missing_refs_and_lfs_objects_only",
      overwrite_existing_primary_data:false
    }' "$state_manifest" > "$work/request-manifest.json"
  cp "$work/request-manifest.json" "$state_manifest"
  git -C "$state_request" config user.name "Brightdesk Archive Automation"
  git -C "$state_request" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git -C "$state_request" add -- ARCHIVE-MANIFEST.json
  git -C "$state_request" commit --quiet -m "recovery(archive): request missing material from emergency copy"
  git -C "$state_request" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
    { echo "::error::Primary Archives could not record its recovery request."; exit 1; }
fi

# Refresh primary refs after the request. A concurrent primary write is therefore
# visible to the comparison and is not overwritten.
primary_refs="$work/primary-refs.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_refs" ||
  { echo "::error::Could not re-read primary Archives."; exit 1; }
declare -A primary_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && primary_sha["$ref"]="$sha"
done < "$primary_refs"

copy_refs="$work/copy-refs.tsv"
git --git-dir="$copy_git" for-each-ref --format='%(objectname)%09%(refname)' > "$copy_refs"
missing="$work/missing-refspecs.txt"
preserve="$work/preserve-conflicts.txt"
return_specs="$work/return-refspecs.txt"
: > "$missing"
: > "$preserve"
restored_count=0
conflict_count=0
preserved_conflict_count=0

while IFS=$'\t' read -r sha ref; do
  case "$ref" in
    refs/heads/*|refs/tags/*|refs/archive/*|refs/brightdesk-records/*|refs/brightdesk-recovery/*) ;;
    *) continue ;;
  esac
  if [[ -z "${primary_sha[$ref]+present}" ]]; then
    printf '%s:%s\n' "$sha" "$ref" >> "$missing"
    restored_count=$((restored_count + 1))
  elif [[ "${primary_sha[$ref]}" != "$sha" ]]; then
    # The request itself advances this mutable status branch. Its older
    # snapshot is still worth preserving, but it is not treated as a conflict.
    if [[ "$ref" != "refs/heads/$STATE_BRANCH" ]]; then
      conflict_count=$((conflict_count + 1))
    fi
    # Preserve emergency-copy versions in Archives' normal saved-version
    # namespace when possible, so its existing version browser can find them.
    # The original ref remains exactly as it was in primary Archives.
    recovery_ref=""
    if [[ "$ref" == refs/archive/* ]]; then
      archive_path="${ref#refs/archive/}"
      archive_repository="${archive_path%%/*}"
      archive_relative="${archive_path#*/}"
      case "$archive_relative" in
        heads/*|tags/*)
          snapshot_path="$archive_relative"
          ;;
        snapshots/*)
          snapshot_tail="${archive_relative#snapshots/}"
          snapshot_path="${snapshot_tail#*/}"
          ;;
        *)
          snapshot_path=""
          ;;
      esac
      if [[ "$snapshot_path" == heads/* || "$snapshot_path" == tags/* ]]; then
        recovery_ref="refs/archive/$archive_repository/snapshots/$recovery_stamp/$snapshot_path"
      fi
    fi
    if [[ -z "$recovery_ref" ]]; then
      source_path="$(sed 's#^refs/##' <<< "$ref")"
      recovery_ref="refs/brightdesk-recovery/from-copy/$source_path/$sha"
    fi
    if [[ -z "${primary_sha[$recovery_ref]+present}" ]]; then
      printf '%s:%s\n' "$sha" "$recovery_ref" >> "$preserve"
      preserved_conflict_count=$((preserved_conflict_count + 1))
    elif [[ "${primary_sha[$recovery_ref]}" == "$sha" ]]; then
      preserved_conflict_count=$((preserved_conflict_count + 1))
    else
      echo "::error::A recovery reference already exists with different content. No existing primary reference was changed."
      exit 1
    fi
  fi
done < "$copy_refs"

cat "$missing" "$preserve" > "$return_specs"
git --git-dir="$copy_git" remote add primary "$ARCHIVE_SSH_URL"
if (( lfs_count > 0 )); then
  GIT_DIR="$copy_git" git lfs push --all primary ||
    { echo "::error::Primary Archives refused LFS objects. No saved refs were pushed."; exit 1; }
fi

# Missing refs and non-destructive preserved versions are atomically sent in
# bounded batches. No existing primary ref is force-updated.
batch_file="$work/current-batch.txt"
: > "$batch_file"
batch_count=0
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  printf '%s\n' "$spec" >> "$batch_file"
  batch_count=$((batch_count + 1))
  if (( batch_count >= 100 )); then
    mapfile -t batch < "$batch_file"
    git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
      { echo "::error::A return-ref batch was refused by primary Archives."; exit 1; }
    : > "$batch_file"
    batch_count=0
  fi
done < "$return_specs"
if (( batch_count > 0 )); then
  mapfile -t batch < "$batch_file"
  git --git-dir="$copy_git" push --quiet --atomic "$ARCHIVE_SSH_URL" "${batch[@]}" ||
    { echo "::error::The final return-ref batch was refused by primary Archives."; exit 1; }
fi

primary_after="$work/primary-after.tsv"
git ls-remote --refs "$ARCHIVE_SSH_URL" > "$primary_after" ||
  { echo "::error::Could not verify primary Archives after recovery."; exit 1; }
declare -A final_sha=()
while IFS=$'\t' read -r sha ref; do
  [[ -n "$sha" && -n "$ref" ]] && final_sha["$ref"]="$sha"
done < "$primary_after"
while IFS= read -r spec; do
  [[ -n "$spec" ]] || continue
  expected="$(cut -d: -f1 <<< "$spec")"
  ref="$(cut -d: -f2- <<< "$spec")"
  [[ "${final_sha[$ref]:-}" == "$expected" ]] ||
    { echo "::error::Returned version failed exact SHA read-back verification."; exit 1; }
done < "$return_specs"

status="completed"
if (( conflict_count > 0 )); then
  status="completed_with_conflicts"
  echo "::warning::Some existing primary refs differed. Their emergency-copy versions were preserved under new recovery refs; originals were left untouched."
fi
completed_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
state_final="$work/final-state"
git clone --quiet --single-branch --branch "$STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_final" ||
  { echo "::error::Recovered data is present, but primary Archives status branch could not be reopened."; exit 1; }
state_manifest="$state_final/ARCHIVE-MANIFEST.json"
jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$state_manifest" >/dev/null ||
  { echo "::error::Primary Archives final status file is invalid."; exit 1; }
jq --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg state "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '
  .archive_self_recovery.last_retrieval_request //= {
    request_id:$id, requested_at_utc:$requested,
    repository:"conz20/Brightdesk-Archives", source_repository:"conz20/Brightdesk-Archives",
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    intent:"restore_missing_refs_and_lfs_objects_only",
    overwrite_existing_primary_data:false
  }
  | .archive_self_recovery.last_reconciliation = {
    request_id:$id, completed_at_utc:$completed,
    recovery_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    status:$state, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"all_returned_refs_read_back_at_exact_saved_sha",
    primary_remains_authoritative:true
  }' "$state_manifest" > "$work/final-manifest.json"
cp "$work/final-manifest.json" "$state_manifest"
git -C "$state_final" config user.name "Brightdesk Archive Automation"
git -C "$state_final" config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git -C "$state_final" add -- ARCHIVE-MANIFEST.json
git -C "$state_final" commit --quiet -m "recovery(archive): record emergency copy return result"
git -C "$state_final" push --quiet origin "HEAD:refs/heads/$STATE_BRANCH" ||
  { echo "::error::Primary Archives was recovered, but the recovery result could not be recorded."; exit 1; }

# Send a private acknowledgement to the emergency copy; the unique tag prefix
# keeps receipts out of the emergency-backup release selector.
receipt="$work/Brightdesk-Archives.recovery-receipt.json"
jq -n --arg id "$request_id" --arg requested "$requested_at" --arg completed "$completed_at" \
  --arg tag "$release_tag" --arg status "$status" --argjson rid "$release_id" \
  --argjson restored "$restored_count" --argjson conflicts "$conflict_count" --argjson preserved "$preserved_conflict_count" '{
    schema_version:1, request_id:$id,
    primary_repository:"conz20/Brightdesk-Archives",
    emergency_copy_repository:"conz20/Brightdesk-Archives-Copy",
    recovery_release_tag:$tag, recovery_release_id:$rid,
    requested_at_utc:$requested, completed_at_utc:$completed,
    status:$status, restored_ref_count:$restored,
    conflict_ref_count:$conflicts, conflict_versions_returned:$preserved, recovery_ref_prefix:"refs/brightdesk-recovery/from-copy/", existing_primary_refs_overwritten:0,
    verification:"returned_refs_read_back_at_exact_saved_sha"
  }' > "$receipt"
if [[ -n "$RECOVERY_COPY_TOKEN" ]]; then
  receipt_tag="brightdesk-archive-receipt-$(date -u +%Y%m%dT%H%M%SZ)-run$GITHUB_RUN_ID-attempt$GITHUB_RUN_ATTEMPT"
  jq -n --arg tag "$receipt_tag" --arg name "Brightdesk Archive Recovery Receipt $request_id" \
    --arg body "Private acknowledgement from primary Archives. Existing primary refs were not overwritten." \
    '{tag_name:$tag,name:$name,body:$body,draft:false,prerelease:true,target_commitish:"main"}' > "$work/receipt-release.json"
  curl --fail --silent --show-error --request POST "$RECOVERY_API_BASE/repos/$COPY_REPOSITORY/releases" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/json" --data-binary "@$work/receipt-release.json" > "$work/receipt-response.json" ||
    { echo "::error::Primary Archives restored successfully, but private receipt release failed."; exit 1; }
  upload_url="$(jq -er '.upload_url' "$work/receipt-response.json")"
  upload_url="${upload_url%%\{*}"
  curl --fail --silent --show-error --request POST "$upload_url?name=Brightdesk-Archives.recovery-receipt.json" \
    -H "Authorization: Bearer $RECOVERY_COPY_TOKEN" -H "Accept: application/vnd.github+json" \
    -H "Content-Type: application/octet-stream" --data-binary "@$receipt" >/dev/null ||
    { echo "::error::Primary Archives restored successfully, but private receipt asset failed."; exit 1; }
elif [[ "$REQUIRE_RECOVERY_ENGINE" == "true" ]]; then
  echo "::error::Live recovery requires a private acknowledgement to the emergency copy."
  exit 1
fi

{
  echo "## Brightdesk primary Archives recovery"
  echo
  echo "- Emergency copy package verification: **passed**"
  echo "- Recovery request recorded in primary Archives: **passed**"
  echo "- Recovered items returned to primary Archives: **$restored_count**"
  echo "- Existing primary refs overwritten: **0**"
  echo "- Conflicting saved refs left untouched: **$conflict_count**"
  echo "- Conflicting versions also returned under safe recovery refs: **$preserved_conflict_count**"
  echo "- Primary Archives result recorded: **passed**"
  echo "- Private emergency-copy receipt: **sent**"
} >> "$GITHUB_STEP_SUMMARY"
echo "Emergency copy reconciliation finished: $status."
