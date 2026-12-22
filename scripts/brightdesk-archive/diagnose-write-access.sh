#!/usr/bin/env bash
set -Eeuo pipefail

: "${RUNNER_TEMP:?RUNNER_TEMP is required}"
: "${GITHUB_STEP_SUMMARY:?GITHUB_STEP_SUMMARY is required}"
: "${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}"
: "${GITHUB_RUN_ATTEMPT:?GITHUB_RUN_ATTEMPT is required}"

readonly API_BASE="https://api.github.com"
readonly ARCHIVE_REPOSITORY="conz20/Brightdesk-Archives"
readonly RECOVERY_REPOSITORY="conz20/Brightdesk-Archives-Copy"
readonly ARCHIVE_URL="https://github.com/conz20/Brightdesk-Archives.git"

private_repos=(
  Brightdesk-Notes Brightdesk-AI Brightdesk-Lists Brightdesk-Fonts
  Brightdesk-Localization Brightdesk-Engine Brightdesk-Common-Libs
  Brightdesk-Common-Actions Brightdesk-Release-Tools
  Brightdesk-Resource-Delivery Brightdesk-Services Brightdesk-Type-Preview
  Brightdesk-Printing Brightdesk-Voice
)

work="$RUNNER_TEMP/brightdesk-archive-app-diagnostic"
rm -rf "$work"
mkdir -p "$work"
api_probe_ref=""
recovery_probe_ref=""
git_probe_ref=""

api_request() {
  local token="$1" method="$2" path="$3" output="$4" data="${5:-}"
  local args=(
    --silent --show-error --output "$output" --write-out '%{http_code}'
    --request "$method"
    --header "Accept: application/vnd.github+json"
    --header "Authorization: Bearer $token"
    --header "X-GitHub-Api-Version: 2022-11-28"
  )
  if [[ -n "$data" ]]; then
    args+=(--header "Content-Type: application/json" --data "$data")
  fi
  curl "${args[@]}" "$API_BASE$path" || true
}

cleanup() {
  local failed=0 status
  if [[ -n "$git_probe_ref" ]]; then
    if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive ":$git_probe_ref"; then
      echo "::error::Could not remove diagnostic custom ref $git_probe_ref."
      failed=1
    fi
  fi
  if [[ -n "$api_probe_ref" ]]; then
    status="$(api_request "$ARCHIVE_WRITE_TOKEN" DELETE "/repos/$ARCHIVE_REPOSITORY/git/refs/heads/$api_probe_ref" "$work/archive-delete.json" || true)"
    if [[ "$status" != "204" ]]; then
      echo "::error::Could not remove diagnostic Archive branch $api_probe_ref (HTTP ${status:-unknown})."
      failed=1
    fi
  fi
  if [[ -n "$recovery_probe_ref" ]]; then
    status="$(api_request "$RECOVERY_WRITE_TOKEN" DELETE "/repos/$RECOVERY_REPOSITORY/git/refs/heads/$recovery_probe_ref" "$work/recovery-delete.json" || true)"
    if [[ "$status" != "204" ]]; then
      echo "::error::Could not remove diagnostic Brightdesk-Archives-Copy branch $recovery_probe_ref (HTTP ${status:-unknown})."
      failed=1
    fi
  fi
  rm -rf "$work"
  if (( failed > 0 )); then
    return 1
  fi
}
trap cleanup EXIT

cat > "$work/source-askpass.sh" <<'ASKPASS'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$SOURCE_READ_TOKEN_ACTIVE" ;;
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

source_failures=0
source_passed=0
private_index=0
echo "::group::Verify each private source repository separately"
for repository in "${private_repos[@]}"; do
  private_index=$((private_index + 1))
  private_label="$(printf 'Private source %02d' "$private_index")"
  token_variable="SOURCE_READ_TOKEN_${repository^^}"
  token_variable="${token_variable//-/_}"
  source_token="${!token_variable:-}"

  if [[ -z "$source_token" ]]; then
    echo "::error::GitHub App could not issue a Contents: Read token for $private_label. Check the App installation repository selection and Contents: Read permission."
    source_failures=$((source_failures + 1))
    continue
  fi

  if ! SOURCE_READ_TOKEN_ACTIVE="$source_token" GIT_ASKPASS="$work/source-askpass.sh" GIT_TERMINAL_PROMPT=0 \
    git ls-remote --refs "https://github.com/conz20/$repository.git" refs/heads/main > "$work/$repository.refs" 2> "$work/source-$private_index.err"; then
    echo "::error::The source-read App token cannot inspect $private_label. Check its Contents: Read permission and installation access."
    source_failures=$((source_failures + 1))
    continue
  fi

  if [[ ! -s "$work/$repository.refs" ]]; then
    echo "::error::No main branch ref was returned for $private_label."
    source_failures=$((source_failures + 1))
    continue
  fi

  source_passed=$((source_passed + 1))
done
echo "Source repository App access: $source_passed/14 readable."
if (( source_failures == 0 )); then
  echo "All 14 private source repositories are readable."
fi
echo "::endgroup::"

archive_failed=0
echo "::group::Probe Archive Contents write and custom Git ref writes"
if [[ -z "${ARCHIVE_WRITE_TOKEN:-}" ]]; then
  echo "::error::GitHub App could not issue the Contents: Write token for Brightdesk-Archives. Check App installation access and Contents: Write permission."
  archive_failed=1
else
  archive_status="$(api_request "$ARCHIVE_WRITE_TOKEN" GET "/repos/$ARCHIVE_REPOSITORY" "$work/archive.json")"
  if [[ "$archive_status" != "200" ]] || [[ "$(jq -r '.private // false' "$work/archive.json")" != "true" ]]; then
    echo "::error::The scoped Archive App token cannot read the private Brightdesk-Archives repository (HTTP $archive_status)."
    archive_failed=1
  else
    archive_default_branch="$(jq -r '.default_branch // empty' "$work/archive.json")"
    if [[ "$archive_default_branch" != "main" ]]; then
      echo "::error::Brightdesk-Archives default branch is not main; review the backup controller before proceeding."
      archive_failed=1
    fi
  fi

  if (( archive_failed == 0 )); then
    archive_main_status="$(api_request "$ARCHIVE_WRITE_TOKEN" GET "/repos/$ARCHIVE_REPOSITORY/branches/main" "$work/archive-main.json")"
    if [[ "$archive_main_status" != "200" ]]; then
      echo "::error::The Archive App token cannot read Brightdesk-Archives/main (HTTP $archive_main_status)."
      archive_failed=1
    else
      archive_main_sha="$(jq -r '.commit.sha // empty' "$work/archive-main.json")"
      if [[ ! "$archive_main_sha" =~ ^[0-9a-f]{40}$ ]]; then
        echo "::error::GitHub did not return a valid Brightdesk-Archives main SHA."
        archive_failed=1
      fi
    fi
  fi

  if (( archive_failed == 0 )); then
    api_probe_name="brightdesk-archive-api-probe-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
    api_payload="$(jq -cn --arg ref "refs/heads/$api_probe_name" --arg sha "$archive_main_sha" '{ref:$ref,sha:$sha}')"
    api_create_status="$(api_request "$ARCHIVE_WRITE_TOKEN" POST "/repos/$ARCHIVE_REPOSITORY/git/refs" "$work/archive-create.json" "$api_payload")"
    if [[ "$api_create_status" != "201" ]]; then
      echo "::error::Archive App token cannot create a temporary branch (HTTP $api_create_status)."
      archive_failed=1
    else
      api_probe_ref="$api_probe_name"
      api_delete_status="$(api_request "$ARCHIVE_WRITE_TOKEN" DELETE "/repos/$ARCHIVE_REPOSITORY/git/refs/heads/$api_probe_ref" "$work/archive-delete.json")"
      if [[ "$api_delete_status" != "204" ]]; then
        echo "::error::Archive API probe branch was created but cleanup failed (HTTP $api_delete_status)."
        archive_failed=1
      else
        api_probe_ref=""
      fi
    fi
  fi

  if (( archive_failed == 0 )); then
    if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git clone --bare --quiet "$ARCHIVE_URL" "$work/archive.git"; then
      echo "::error::The Archive App token cannot clone Brightdesk-Archives over Git HTTPS."
      archive_failed=1
    else
      git -C "$work/archive.git" remote add archive "$ARCHIVE_URL"
      git_probe_name="refs/archive/__diagnostics__/probe-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
      if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive "$archive_main_sha:$git_probe_name"; then
        echo "::error::The Archive App token cannot write to the refs/archive namespace."
        archive_failed=1
      else
        git_probe_ref="$git_probe_name"
        if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive ":$git_probe_ref"; then
          echo "::error::The Archive custom diagnostic ref could not be removed; cleanup will retry."
          archive_failed=1
        else
          git_probe_ref=""
        fi
      fi
    fi
  fi
fi
if (( archive_failed == 0 )); then
  echo "Archive Contents API write and custom Git ref write/read cleanup passed."
fi
echo "::endgroup::"

recovery_failed=0
echo "::group::Probe Brightdesk-Archives-Copy Contents write"
if [[ -z "${RECOVERY_WRITE_TOKEN:-}" ]]; then
  echo "::error::GitHub App could not issue the Contents: Write token for Brightdesk-Archives-Copy. Check App installation access and Contents: Write permission."
  recovery_failed=1
else
  recovery_status="$(api_request "$RECOVERY_WRITE_TOKEN" GET "/repos/$RECOVERY_REPOSITORY" "$work/recovery.json")"
  if [[ "$recovery_status" != "200" ]] || [[ "$(jq -r '.private // false' "$work/recovery.json")" != "true" ]]; then
    echo "::error::The scoped recovery App token cannot read the private Brightdesk-Archives-Copy repository (HTTP $recovery_status)."
    recovery_failed=1
  else
    recovery_main_status="$(api_request "$RECOVERY_WRITE_TOKEN" GET "/repos/$RECOVERY_REPOSITORY/branches/main" "$work/recovery-main.json")"
    if [[ "$recovery_main_status" != "200" ]]; then
      echo "::error::The recovery App token cannot read Brightdesk-Archives-Copy/main (HTTP $recovery_main_status)."
      recovery_failed=1
    else
      recovery_main_sha="$(jq -r '.commit.sha // empty' "$work/recovery-main.json")"
      if [[ ! "$recovery_main_sha" =~ ^[0-9a-f]{40}$ ]]; then
        echo "::error::GitHub did not return a valid Brightdesk-Archives-Copy main SHA."
        recovery_failed=1
      fi
    fi
  fi

  if (( recovery_failed == 0 )); then
    recovery_probe_name="brightdesk-archive-recovery-probe-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
    recovery_payload="$(jq -cn --arg ref "refs/heads/$recovery_probe_name" --arg sha "$recovery_main_sha" '{ref:$ref,sha:$sha}')"
    recovery_create_status="$(api_request "$RECOVERY_WRITE_TOKEN" POST "/repos/$RECOVERY_REPOSITORY/git/refs" "$work/recovery-create.json" "$recovery_payload")"
    if [[ "$recovery_create_status" != "201" ]]; then
      echo "::error::Recovery App token cannot create a temporary Brightdesk-Archives-Copy branch (HTTP $recovery_create_status)."
      recovery_failed=1
    else
      recovery_probe_ref="$recovery_probe_name"
      recovery_delete_status="$(api_request "$RECOVERY_WRITE_TOKEN" DELETE "/repos/$RECOVERY_REPOSITORY/git/refs/heads/$recovery_probe_ref" "$work/recovery-delete.json")"
      if [[ "$recovery_delete_status" != "204" ]]; then
        echo "::error::Recovery App token created a probe branch but cleanup failed (HTTP $recovery_delete_status)."
        recovery_failed=1
      else
        recovery_probe_ref=""
      fi
    fi
  fi
fi
if (( recovery_failed == 0 )); then
  echo "Brightdesk-Archives-Copy Contents write probe passed and its temporary branch was removed."
fi
echo "::endgroup::"

total_failures=$((source_failures + archive_failed + recovery_failed))
{
  echo "## Brightdesk GitHub App access diagnostic"
  echo
  echo "- Source repository App access: $source_passed/14 readable"
  if (( archive_failed == 0 )); then
    echo "- Brightdesk-Archives: Contents write and custom refs/archive write/read/delete passed"
  else
    echo "- Brightdesk-Archives: App write access unavailable or failed"
  fi
  if (( recovery_failed == 0 )); then
    echo "- Brightdesk-Archives-Copy: Contents write probe passed"
  else
    echo "- Brightdesk-Archives-Copy: App write access unavailable or failed"
  fi
  echo "- Authentication: short-lived, repository-scoped GitHub App installation tokens"
  echo "- Temporary diagnostic refs: removed when created"
  echo
  echo "No source backup, archive snapshot, Safe checkpoint or recovery release was created."
} >> "$GITHUB_STEP_SUMMARY"

if (( total_failures > 0 )); then
  echo "::error::GitHub App access diagnostic found $total_failures access failure(s). No backup was created."
  exit 1
fi

echo "GitHub App source-read, Archive-write and Brightdesk-Archives-Copy-write access checks passed. No backup was created."
