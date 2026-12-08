#!/usr/bin/env bash
set -Eeuo pipefail

: "${RUNNER_TEMP:?RUNNER_TEMP is required}"
: "${GITHUB_STEP_SUMMARY:?GITHUB_STEP_SUMMARY is required}"
: "${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}"
: "${GITHUB_RUN_ATTEMPT:?GITHUB_RUN_ATTEMPT is required}"
: "${ARCHIVE_READ_TOKEN:?The scoped Archive Contents: read App token is required}"
: "${ARCHIVE_SSH_KEY_PATH:?The Archive-only SSH deploy key path is required}"
: "${GIT_SSH_COMMAND:?Strict Archive SSH configuration is required}"
: "${RECOVERY_WRITE_TOKEN:?The scoped Release-Tools Contents: write App token is required}"

readonly ARCHIVE_URL="https://github.com/conz20/Brightdesk-Archives.git"
readonly ARCHIVE_SSH_URL="git@github.com:conz20/Brightdesk-Archives.git"
readonly ARCHIVE_STATE_BRANCH="brightdesk-archive-state"
readonly RECOVERY_REPOSITORY="conz20/Brightdesk-Release-Tools"
readonly API_BASE="https://api.github.com"
readonly MAX_RELEASE_ASSET_BYTES=2147483647

work="$RUNNER_TEMP/brightdesk-archive-self-recovery"
rm -rf "$work"
mkdir -p "$work"
trap 'rm -rf "$work"' EXIT

# The archive token is only used to read Brightdesk-Archives. The second
# credential only creates a private recovery release in Brightdesk-Release-Tools.
cat > "$work/archive-askpass.sh" <<'ASKPASS'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$ARCHIVE_READ_TOKEN" ;;
  *) exit 1 ;;
esac
ASKPASS
chmod 700 "$work/archive-askpass.sh"

stamp="$(date -u +%Y%m%dT%H%M%SZ)-run${GITHUB_RUN_ID}-attempt${GITHUB_RUN_ATTEMPT}"
bundle="$work/Brightdesk-Archives.bundle"
checksum="$work/Brightdesk-Archives.bundle.sha256"
manifest="$work/Brightdesk-Archives.recovery.json"
restore_bundle="$work/Brightdesk-Archives.roundtrip.bundle"
checksum_restore="$work/Brightdesk-Archives.bundle.sha256.readback"
manifest_restore="$work/Brightdesk-Archives.recovery.json.readback"
archive_dir="$work/archive.git"
restore_dir="$work/restore.git"

verify_archive_refs_unchanged() {
  local stage="$1"
  local live_refs="$work/live-archive-refs.txt"

  if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 \
    git ls-remote --refs "$ARCHIVE_URL" > "$live_refs"; then
    echo "::error::Could not re-read Brightdesk-Archives refs during self-recovery ($stage). Refusing to publish."
    return 1
  fi

  LC_ALL=C sort -o "$live_refs" "$live_refs"
  if ! diff -u "$work/expected-refs.txt" "$live_refs" > "$work/archive-ref-drift.diff"; then
    echo "::error::Archive refs changed during self-recovery ($stage). No recovery release will be published."
    return 1
  fi

  echo "Brightdesk-Archives refs remained unchanged ($stage)."
}

echo "::group::Clone and validate the complete private archive"
if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 \
  git clone --mirror --quiet "$ARCHIVE_URL" "$archive_dir" 2> "$work/archive-clone.err"; then
  echo "::error::Could not read Brightdesk-Archives. No recovery asset was created."
  exit 1
fi

if ! git -C "$archive_dir" fsck --full --no-reflogs > "$work/archive-fsck.log" 2>&1; then
  echo "::error::Brightdesk-Archives failed git fsck. No recovery asset was created."
  exit 1
fi

git -C "$archive_dir" for-each-ref --format='%(objectname)%09%(refname)' | LC_ALL=C sort > "$work/expected-refs.txt"
ref_count="$(wc -l < "$work/expected-refs.txt" | tr -d '[:space:]')"
if (( ref_count == 0 )); then
  echo "::error::Brightdesk-Archives has no refs. No recovery asset was created."
  exit 1
fi

if ! git -C "$archive_dir" show-ref --verify --quiet "refs/heads/$ARCHIVE_STATE_BRANCH"; then
  echo "::error::The canonical Archive state branch is missing from the verified recovery source. Refusing to create or update it here."
  exit 1
fi

verify_archive_refs_unchanged "after source clone"

if ! git -C "$archive_dir" bundle create "$bundle" --all > "$work/bundle-create.log" 2>&1; then
  echo "::error::Could not create the complete Git bundle for Brightdesk-Archives."
  exit 1
fi
if ! git bundle verify "$bundle" > "$work/bundle-verify.log" 2>&1; then
  echo "::error::The generated Brightdesk-Archives Git bundle did not pass verification."
  exit 1
fi

bundle_bytes="$(stat -c '%s' "$bundle")"
if (( bundle_bytes <= 0 || bundle_bytes > MAX_RELEASE_ASSET_BYTES )); then
  echo "::error::The archive bundle is empty or exceeds GitHub's under-2-GiB per-file release-asset limit. No asset was uploaded."
  exit 1
fi

bundle_sha256="$(sha256sum "$bundle" | awk '{print $1}')"
printf '%s  %s\n' "$bundle_sha256" "Brightdesk-Archives.bundle" > "$checksum"

git clone --mirror --quiet "$bundle" "$restore_dir" > "$work/bundle-restore-clone.log" 2>&1
if ! git -C "$restore_dir" fsck --full --no-reflogs > "$work/local-restore-fsck.log" 2>&1; then
  echo "::error::A local round-trip restore from the generated bundle failed git fsck."
  exit 1
fi
git -C "$restore_dir" for-each-ref --format='%(objectname)%09%(refname)' | LC_ALL=C sort > "$work/local-restore-refs.txt"
if ! diff -u "$work/expected-refs.txt" "$work/local-restore-refs.txt" > "$work/local-restore-refs.diff"; then
  echo "::error::The generated bundle did not restore every archive ref at its exact object SHA."
  exit 1
fi
echo "::endgroup::"

jq -n \
  --arg repository "conz20/Brightdesk-Archives" \
  --arg recovery_repository "$RECOVERY_REPOSITORY" \
  --arg created_at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --arg workflow_run_id "$GITHUB_RUN_ID" \
  --arg workflow_run_attempt "$GITHUB_RUN_ATTEMPT" \
  --arg archive_head "$(git -C "$archive_dir" rev-parse HEAD)" \
  --arg bundle_sha256 "$bundle_sha256" \
  --arg bundle_name "Brightdesk-Archives.bundle" \
  --argjson refs "$ref_count" \
  --argjson bytes "$bundle_bytes" \
  '{
    schema_version: 1,
    source_repository: $repository,
    private_recovery_repository: $recovery_repository,
    created_at_utc: $created_at,
    workflow_run_id: $workflow_run_id,
    workflow_run_attempt: $workflow_run_attempt,
    archive_head: $archive_head,
    git_ref_count: $refs,
    bundle_file: $bundle_name,
    bundle_bytes: $bytes,
    bundle_sha256: $bundle_sha256,
    verification: {
      source_git_fsck: "passed",
      bundle_verify: "passed",
      local_restore_git_fsck: "passed",
      local_restore_exact_ref_sha_comparison: "passed"
    },
    exclusions: [
      "Git LFS objects are not contained in a Git bundle and require separate handling.",
      "GitHub issues, pull requests, discussions, settings, Actions logs and release assets are not Git refs and are not contained in this bundle."
    ]
  }' > "$manifest"

release_tag="brightdesk-archive-recovery-$stamp"
release_name="Brightdesk Archive Recovery $stamp"
release_body="Private Git recovery point for conz20/Brightdesk-Archives. Contains the complete Git ref/object bundle, SHA-256 checksum and recovery manifest. The workflow verifies the source object database, bundle, uploaded asset read-back, and a restored mirror with exact ref/SHA comparison. This is GitHub-hosted recovery storage in the private Brightdesk-Release-Tools repository. Git LFS objects and GitHub metadata are tracked separately."

release_payload="$(jq -n \
  --arg tag "$release_tag" \
  --arg name "$release_name" \
  --arg body "$release_body" \
  '{tag_name:$tag, name:$name, body:$body, draft:true, prerelease:true, target_commitish:"main"}')"

echo "::group::Create a private recovery release"
release_response="$(curl --fail-with-body --silent --show-error \
  --request POST "$API_BASE/repos/$RECOVERY_REPOSITORY/releases" \
  --header "Authorization: Bearer $RECOVERY_WRITE_TOKEN" \
  --header "Accept: application/vnd.github+json" \
  --header "X-GitHub-Api-Version: 2022-11-28" \
  --header "Content-Type: application/json" \
  --data "$release_payload")"

release_id="$(jq -er '.id' <<< "$release_response")"
upload_url="$(jq -er '.upload_url' <<< "$release_response")"
upload_url="${upload_url%%\{*}"

upload_asset() {
  local file="$1"
  local asset_name="$2"
  local encoded_name
  encoded_name="$(jq -rn --arg name "$asset_name" '$name | @uri')"
  curl --fail-with-body --silent --show-error \
    --request POST "$upload_url?name=$encoded_name" \
    --header "Authorization: Bearer $RECOVERY_WRITE_TOKEN" \
    --header "Accept: application/vnd.github+json" \
    --header "X-GitHub-Api-Version: 2022-11-28" \
    --header "Content-Type: application/octet-stream" \
    --data-binary "@$file"
}

bundle_upload="$(upload_asset "$bundle" "Brightdesk-Archives.bundle")"
checksum_upload="$(upload_asset "$checksum" "Brightdesk-Archives.bundle.sha256")"
manifest_upload="$(upload_asset "$manifest" "Brightdesk-Archives.recovery.json")"

bundle_asset_id="$(jq -er '.id' <<< "$bundle_upload")"
checksum_asset_id="$(jq -er '.id' <<< "$checksum_upload")"
manifest_asset_id="$(jq -er '.id' <<< "$manifest_upload")"

# Read all release assets back, not only the Git bundle. This catches a
# truncated checksum or recovery manifest before the release is published.
curl --fail-with-body --silent --show-error --location \
  --header "Authorization: Bearer $RECOVERY_WRITE_TOKEN" \
  --header "Accept: application/octet-stream" \
  --header "X-GitHub-Api-Version: 2022-11-28" \
  "$API_BASE/repos/$RECOVERY_REPOSITORY/releases/assets/$checksum_asset_id" \
  --output "$checksum_restore"
if ! cmp -s "$checksum" "$checksum_restore"; then
  echo "::error::Private recovery release checksum asset read-back did not match the original."
  exit 1
fi
curl --fail-with-body --silent --show-error --location \
  --header "Authorization: Bearer $RECOVERY_WRITE_TOKEN" \
  --header "Accept: application/octet-stream" \
  --header "X-GitHub-Api-Version: 2022-11-28" \
  "$API_BASE/repos/$RECOVERY_REPOSITORY/releases/assets/$manifest_asset_id" \
  --output "$manifest_restore"
if ! cmp -s "$manifest" "$manifest_restore"; then
  echo "::error::Private recovery release manifest asset read-back did not match the original."
  exit 1
fi

# Read the uploaded bundle back from the private release and prove that its
# checksum, bundle structure, object database, refs and SHAs survived upload.
curl --fail-with-body --silent --show-error --location \
  --header "Authorization: Bearer $RECOVERY_WRITE_TOKEN" \
  --header "Accept: application/octet-stream" \
  --header "X-GitHub-Api-Version: 2022-11-28" \
  "$API_BASE/repos/$RECOVERY_REPOSITORY/releases/assets/$bundle_asset_id" \
  --output "$restore_bundle"

uploaded_sha256="$(sha256sum "$restore_bundle" | awk '{print $1}')"
if [[ "$uploaded_sha256" != "$bundle_sha256" ]]; then
  echo "::error::Private release asset read-back SHA-256 did not match the original archive bundle."
  exit 1
fi
if ! git bundle verify "$restore_bundle" > "$work/remote-bundle-verify.log" 2>&1; then
  echo "::error::The private release asset read-back is not a valid Git bundle."
  exit 1
fi

rm -rf "$restore_dir"
git clone --mirror --quiet "$restore_bundle" "$restore_dir"
if ! git -C "$restore_dir" fsck --full --no-reflogs > "$work/remote-restore-fsck.log" 2>&1; then
  echo "::error::The Git bundle downloaded from the private recovery release failed git fsck."
  exit 1
fi
git -C "$restore_dir" for-each-ref --format='%(objectname)%09%(refname)' | LC_ALL=C sort > "$work/remote-restore-refs.txt"
if ! diff -u "$work/expected-refs.txt" "$work/remote-restore-refs.txt" > "$work/remote-restore-refs.diff"; then
  echo "::error::The private release asset did not restore every archive ref at its exact object SHA."
  exit 1
fi

verify_archive_refs_unchanged "after uploaded bundle verification"

release_final="$(curl --fail-with-body --silent --show-error \
  --request PATCH "$API_BASE/repos/$RECOVERY_REPOSITORY/releases/$release_id" \
  --header "Authorization: Bearer $RECOVERY_WRITE_TOKEN" \
  --header "Accept: application/vnd.github+json" \
  --header "X-GitHub-Api-Version: 2022-11-28" \
  --header "Content-Type: application/json" \
  --data '{"draft":false,"prerelease":true}')"

if [[ "$(jq -r '.draft' <<< "$release_final")" != "false" ]]; then
  echo "::error::The verified private recovery release could not be published."
  exit 1
fi
echo "::endgroup::"

# Record the successful second-copy round trip in the canonical Archive state
# branch. The private Archive App token remains read-only; the dedicated
# Archive-only deploy key is the sole destination write credential.
state_dir="$work/archive-state"
manifest_persisted=false
recovery_verified_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
release_url="$(jq -r '.html_url // empty' <<< "$release_final")"

for attempt in 1 2 3; do
  rm -rf "$state_dir"
  if ! GIT_SSH_COMMAND="$GIT_SSH_COMMAND" GIT_TERMINAL_PROMPT=0 \
    git clone --quiet --single-branch --branch "$ARCHIVE_STATE_BRANCH" "$ARCHIVE_SSH_URL" "$state_dir" 2> "$work/archive-state-clone.err"; then
    echo "::error::Could not open the canonical Archive state branch for self-recovery metadata. No main-branch fallback was attempted."
    exit 1
  fi
  git -C "$state_dir" config user.name "Brightdesk Archive Automation"
  git -C "$state_dir" config user.email "41898282+github-actions[bot]@users.noreply.github.com"

  manifest_path="$state_dir/ARCHIVE-MANIFEST.json"
  if ! jq -e '.repository_count == 29 and (.repositories | length == 29) and (.archive_self_recovery | type == "object")' "$manifest_path" >/dev/null; then
    echo "::error::The canonical Archive state manifest is not valid for a self-recovery status update."
    exit 1
  fi

  jq \
    --arg timestamp "$recovery_verified_at" \
    --arg run_id "$GITHUB_RUN_ID" \
    --arg attempt "$GITHUB_RUN_ATTEMPT" \
    --arg destination "$RECOVERY_REPOSITORY" \
    --arg release_tag "$release_tag" \
    --arg release_url "$release_url" \
    --arg bundle_sha256 "$bundle_sha256" \
    --argjson release_id "$release_id" \
    --argjson bundle_bytes "$bundle_bytes" \
    --argjson refs "$ref_count" \
    '.archive_self_recovery.status = "verified"
     | .archive_self_recovery.last_verified_recovery = {
         timestamp_utc:$timestamp,
         workflow_run_id:$run_id,
         workflow_run_attempt:$attempt,
         destination_repository:$destination,
         release_id:$release_id,
         release_tag:$release_tag,
         release_url:$release_url,
         bundle_bytes:$bundle_bytes,
         bundle_sha256:$bundle_sha256,
         git_ref_count:$refs,
         verification:"all_release_assets_read_back_and_fresh_restore_passed"
       }' \
    "$manifest_path" > "$work/archive-manifest-updated.json"
  cp "$work/archive-manifest-updated.json" "$manifest_path"
  git -C "$state_dir" add -- ARCHIVE-MANIFEST.json

  if ! git -C "$state_dir" diff --cached --quiet; then
    git -C "$state_dir" commit --quiet -m "backup(archive): record verified self-recovery $release_tag"
  fi

  if ! GIT_SSH_COMMAND="$GIT_SSH_COMMAND" GIT_TERMINAL_PROMPT=0 \
    git -C "$state_dir" push --quiet origin "HEAD:$ARCHIVE_STATE_BRANCH"; then
    echo "::warning::Archive state changed during self-recovery metadata update (attempt $attempt); refreshing and retrying."
    continue
  fi

  if ! GIT_SSH_COMMAND="$GIT_SSH_COMMAND" GIT_TERMINAL_PROMPT=0 git -C "$state_dir" fetch --quiet origin "$ARCHIVE_STATE_BRANCH" ||
     ! git -C "$state_dir" show FETCH_HEAD:ARCHIVE-MANIFEST.json > "$work/archive-manifest-readback.json" ||
     ! cmp -s "$work/archive-manifest-updated.json" "$work/archive-manifest-readback.json"; then
    echo "::warning::The canonical Archive state manifest read-back did not match (attempt $attempt); refreshing and retrying."
    continue
  fi

  manifest_commit_sha="$(git -C "$state_dir" rev-parse FETCH_HEAD)"
  manifest_persisted=true
  break
done

if [[ "$manifest_persisted" != "true" ]]; then
  echo "::error::The canonical Archive state manifest update failed after three safe retries."
  exit 1
fi

{
  echo "## Brightdesk archive self-recovery"
  echo
  echo "- Private secondary copy: **created**"
  echo "- Bundle checksum and fresh restore verification: **passed**"
  echo "- All private release assets read back byte-for-byte: **passed**"
  echo "- Archive state-branch recovery status update and exact read-back: **passed**"
  echo "- Archive metadata commit: $manifest_commit_sha"
  echo "- Release visibility: private prerelease"
  echo
  echo "This public workflow summary intentionally omits private refs, commit SHAs, checksums, release tags and asset identifiers."
} >> "$GITHUB_STEP_SUMMARY"

echo "Brightdesk-Archives has a verified private GitHub recovery copy in Brightdesk-Release-Tools."
