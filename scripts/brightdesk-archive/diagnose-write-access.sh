#!/usr/bin/env bash
set -Eeuo pipefail

: "${RUNNER_TEMP:?RUNNER_TEMP is required}"
: "${GITHUB_STEP_SUMMARY:?GITHUB_STEP_SUMMARY is required}"
: "${GITHUB_RUN_ID:?GITHUB_RUN_ID is required}"
: "${GITHUB_RUN_ATTEMPT:?GITHUB_RUN_ATTEMPT is required}"
: "${ARCHIVE_WRITE_TOKEN:?ARCHIVE_WRITE_TOKEN is required}"

work="$RUNNER_TEMP/brightdesk-archive-write-diagnostic"
rm -rf "$work"
mkdir -p "$work"
trap 'rm -rf "$work"' EXIT

api_base="https://api.github.com"
repo_api="$api_base/repos/conz20/Brightdesk-Archives"
archive_url="https://github.com/conz20/Brightdesk-Archives.git"

api_request() {
  local token="$1"
  local method="$2"
  local path="$3"
  local output="$4"
  local data="${5:-}"
  local args=(
    --silent --show-error
    --output "$output"
    --write-out '%{http_code}'
    --request "$method"
    --header "Accept: application/vnd.github+json"
    --header "Authorization: Bearer $token"
    --header "X-GitHub-Api-Version: 2022-11-28"
  )
  if [[ -n "$data" ]]; then
    args+=(--header "Content-Type: application/json" --data "$data")
  fi
  curl "${args[@]}" "$api_base$path"
}

api_error() {
  local file="$1"
  local fallback="$2"
  local message
  message="$(jq -r '.message // empty' "$file" 2>/dev/null || true)"
  printf '%s' "${message:-$fallback}"
}

echo "::group::Check archive token identity"
if ! user_status="$(api_request "$ARCHIVE_WRITE_TOKEN" GET /user "$work/user.json")"; then
  echo "::error::GitHub API request failed while checking the archive token identity."
  exit 1
fi
if [[ "$user_status" != "200" ]]; then
  echo "::error::Archive token identity check returned HTTP $user_status: $(api_error "$work/user.json" 'No response message')."
  exit 1
fi
token_login="$(jq -r '.login // empty' "$work/user.json")"
if [[ "$token_login" != "conz20" ]]; then
  echo "::error::The archive token authenticated as '$token_login', not the repository owner 'conz20'."
  exit 1
fi
echo "Archive token authenticated as conz20."
echo "::endgroup::"

echo "::group::List private repositories visible to the archive token"
if ! visible_repos_status="$(api_request "$ARCHIVE_WRITE_TOKEN" GET '/user/repos?visibility=private&affiliation=owner&per_page=100' "$work/visible-repositories.json")"; then
  echo "::error::GitHub API request failed while listing repositories visible to the archive token."
  exit 1
fi
if [[ "$visible_repos_status" != "200" ]]; then
  echo "::error::Could not list private repositories visible to the archive token (HTTP $visible_repos_status): $(api_error "$work/visible-repositories.json" 'No response message')."
  exit 1
fi
if jq -e 'any(.[]; .full_name == "conz20/Brightdesk-Archives")' "$work/visible-repositories.json" >/dev/null; then
  archive_in_visible_list=true
  echo "Brightdesk-Archives appears in the archive token's private repository access list."
else
  archive_in_visible_list=false
  echo "::warning::Brightdesk-Archives is absent from the private repositories GitHub lists as accessible to this token."
fi
echo "::endgroup::"

echo "::group::Compare archive and recovery credentials using read-only repository checks"
ARCHIVE_AND_RECOVERY_TOKENS_MATCH=false
recovery_token_valid=false
recovery_release_tools_status="not-checked"
recovery_archive_status="not-checked"

if [[ -z "${RECOVERY_WRITE_TOKEN:-}" ]]; then
  echo "::warning::The recovery Actions secret is empty. The archive repository check will continue."
else
  if [[ "$ARCHIVE_WRITE_TOKEN" == "$RECOVERY_WRITE_TOKEN" ]]; then
    ARCHIVE_AND_RECOVERY_TOKENS_MATCH=true
    echo "The archive and recovery Actions secrets contain the same credential."
  else
    echo "The archive and recovery Actions secrets contain different credentials."
  fi

  if ! recovery_user_status="$(api_request "$RECOVERY_WRITE_TOKEN" GET /user "$work/recovery-user.json")"; then
    echo "::warning::The recovery token identity request failed. The archive repository check will continue."
  elif [[ "$recovery_user_status" != "200" ]]; then
    echo "::warning::The recovery token returned HTTP $recovery_user_status: $(api_error "$work/recovery-user.json" 'No response message'). The archive repository check will continue."
  else
    recovery_login="$(jq -r '.login // empty' "$work/recovery-user.json")"
    if [[ "$recovery_login" == "conz20" ]]; then
      recovery_token_valid=true
      echo "The recovery token authenticated as conz20."
    else
      echo "::warning::The recovery token authenticated as '$recovery_login', not conz20. The archive repository check will continue."
    fi
  fi
fi

if [[ "$recovery_token_valid" == "true" ]]; then
  if ! recovery_release_tools_status="$(api_request "$RECOVERY_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Release-Tools "$work/recovery-release-tools.json")"; then
    recovery_release_tools_status="request-failed"
    echo "::warning::Could not check the recovery token's intended repository."
  elif [[ "$recovery_release_tools_status" == "200" ]]; then
    echo "The recovery token can see Brightdesk-Release-Tools."
  else
    echo "::warning::The recovery token's Brightdesk-Release-Tools check returned HTTP $recovery_release_tools_status."
  fi

  if ! recovery_archive_status="$(api_request "$RECOVERY_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Archives "$work/recovery-archive.json")"; then
    recovery_archive_status="request-failed"
    echo "::warning::Could not check whether the recovery token can see Brightdesk-Archives."
  elif [[ "$recovery_archive_status" == "200" ]]; then
    echo "::warning::The recovery token can also see Brightdesk-Archives; its scope is broader than intended."
  elif [[ "$recovery_archive_status" == "404" ]]; then
    echo "The recovery token cannot see Brightdesk-Archives."
  else
    echo "::warning::The recovery token's Brightdesk-Archives check returned HTTP $recovery_archive_status."
  fi
fi

if ! archive_release_tools_status="$(api_request "$ARCHIVE_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Release-Tools "$work/archive-release-tools.json")"; then
  archive_release_tools_status="request-failed"
  echo "::warning::The archive token's Brightdesk-Release-Tools check could not be completed."
elif [[ "$archive_release_tools_status" == "200" ]]; then
  echo "The archive-write secret can see Brightdesk-Release-Tools."
elif [[ "$archive_release_tools_status" == "404" ]]; then
  echo "The archive-write secret cannot see Brightdesk-Release-Tools."
else
  echo "::warning::The archive token's Brightdesk-Release-Tools metadata check returned HTTP $archive_release_tools_status."
fi
echo "::endgroup::"

echo "::group::Check whether the archive repository is visible to this token"
if ! repository_status="$(api_request "$ARCHIVE_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Archives "$work/repository.json")"; then
  echo "::error::GitHub API request failed while checking archive repository visibility."
  exit 1
fi
if [[ "$repository_status" != "200" ]]; then
  if [[ "$repository_status" == "404" && "$archive_in_visible_list" == "false" ]]; then
    echo "::error::GitHub confirms Brightdesk-Archives is not in the private repositories accessible to the archive token. This is an effective token-scope/selection problem, not a Git push or Contents-write failure."
  elif [[ "$repository_status" == "404" && "$ARCHIVE_AND_RECOVERY_TOKENS_MATCH" == "true" ]]; then
    echo "::error::The two configured Actions secrets contain the same credential, but that credential cannot see Brightdesk-Archives."
  elif [[ "$repository_status" == "404" && "$archive_release_tools_status" == "200" ]]; then
    echo "::error::The configured archive-write credential can see Brightdesk-Release-Tools but not Brightdesk-Archives. It is scoped to the wrong private repository for this backup."
  elif [[ "$repository_status" == "404" && "$recovery_token_valid" == "false" ]]; then
    echo "::error::The archive token authenticated as conz20 but cannot see Brightdesk-Archives. Its Brightdesk-Release-Tools visibility result was $archive_release_tools_status. The separate recovery secret was not accepted by GitHub, so it could not serve as a control credential."
  elif [[ "$repository_status" == "404" ]]; then
    echo "::error::The configured archive-write credential cannot see Brightdesk-Archives. Its effective repository access does not match the intended archive-only scope."
  else
    echo "::error::The token authenticated as conz20, but GitHub returned HTTP $repository_status for Brightdesk-Archives metadata: $(api_error "$work/repository.json" 'No response message')."
  fi
  exit 1
fi
repository_private="$(jq -r '.private // false' "$work/repository.json")"
if [[ "$repository_private" != "true" ]]; then
  echo "::error::Brightdesk-Archives was unexpectedly reported as non-private."
  exit 1
fi
echo "Brightdesk-Archives is visible to the archive token."
echo "::endgroup::"

echo "::group::Check archive Contents write permission through the GitHub API"
if ! branch_status="$(api_request "$ARCHIVE_WRITE_TOKEN" GET /repos/conz20/Brightdesk-Archives/branches/main "$work/main-branch.json")"; then
  echo "::error::GitHub API request failed while reading the archive main branch."
  exit 1
fi
if [[ "$branch_status" != "200" ]]; then
  echo "::error::Could not read Brightdesk-Archives/main (HTTP $branch_status): $(api_error "$work/main-branch.json" 'No response message')."
  exit 1
fi
main_sha="$(jq -r '.commit.sha // empty' "$work/main-branch.json")"
if [[ ! "$main_sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo "::error::GitHub did not return a valid archive main commit SHA."
  exit 1
fi

api_probe_branch="brightdesk-archive-api-probe-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
api_probe_ref="refs/heads/$api_probe_branch"
api_payload="$(jq -cn --arg ref "$api_probe_ref" --arg sha "$main_sha" '{ref:$ref,sha:$sha}')"
if ! create_status="$(api_request "$ARCHIVE_WRITE_TOKEN" POST /repos/conz20/Brightdesk-Archives/git/refs "$work/api-create.json" "$api_payload")"; then
  echo "::error::GitHub API request failed while testing archive Contents write permission."
  exit 1
fi
if [[ "$create_status" != "201" ]]; then
  echo "::error::Archive token could not create a temporary test ref through the GitHub API (HTTP $create_status): $(api_error "$work/api-create.json" 'No response message')."
  exit 1
fi
if ! delete_status="$(api_request "$ARCHIVE_WRITE_TOKEN" DELETE "/repos/conz20/Brightdesk-Archives/git/refs/heads/$api_probe_branch" "$work/api-delete.json")"; then
  echo "::error::The API test ref was created but its cleanup request failed. Remove refs/heads/$api_probe_branch from Brightdesk-Archives."
  exit 1
fi
if [[ "$delete_status" != "204" ]]; then
  echo "::error::The API test ref was created but GitHub did not remove it (HTTP $delete_status). Remove refs/heads/$api_probe_branch from Brightdesk-Archives."
  exit 1
fi
echo "GitHub API accepted and removed a temporary ref. Contents write permission is working."
echo "::endgroup::"

cat > "$work/archive-askpass.sh" <<'ASKPASS'
#!/bin/sh
case "$1" in
  *Username*) printf '%s\n' 'x-access-token' ;;
  *Password*) printf '%s\n' "$ARCHIVE_WRITE_TOKEN" ;;
  *) exit 1 ;;
esac
ASKPASS
chmod 700 "$work/archive-askpass.sh"

echo "::group::Check Git-over-HTTPS branch writes"
if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git clone --bare --quiet "$archive_url" "$work/archive.git"; then
  echo "::error::Archive token could not clone Brightdesk-Archives over Git HTTPS."
  exit 1
fi
git -C "$work/archive.git" remote add archive "$archive_url"

git_probe_branch="brightdesk-archive-git-probe-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
git_probe_ref="refs/heads/$git_probe_branch"
if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive "$main_sha:$git_probe_ref"; then
  echo "::error::GitHub API write permission passed, but Git-over-HTTPS could not create a temporary branch."
  exit 1
fi
if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive ":$git_probe_ref"; then
  echo "::error::Git-over-HTTPS created the test branch but could not remove it. Remove $git_probe_ref from Brightdesk-Archives."
  exit 1
fi
echo "Git-over-HTTPS successfully created and removed a temporary branch."
echo "::endgroup::"

echo "::group::Check custom refs/archive namespace writes"
custom_ref="refs/archive/__diagnostics__/probe-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive "$main_sha:$custom_ref"; then
  echo "::error::Git-over-HTTPS branch writes work, but GitHub rejected the custom refs/archive namespace."
  exit 1
fi

# The mirror relies on Git-over-HTTPS to advertise and read back custom refs.
# Verify the exact temporary ref and object SHA before considering this probe passed.
if ! custom_readback="$(GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" ls-remote --refs archive "$custom_ref")"; then
  if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive ":$custom_ref"; then
    echo "::error::Custom refs/archive read-back failed and cleanup failed. Remove $custom_ref from Brightdesk-Archives."
    exit 1
  fi
  echo "::error::GitHub accepted the custom refs/archive write but Git-over-HTTPS could not read it back."
  exit 1
fi
custom_readback_sha="$(awk -v target="$custom_ref" '$2 == target { print $1; exit }' <<< "$custom_readback")"
if [[ "$custom_readback_sha" != "$main_sha" ]]; then
  if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive ":$custom_ref"; then
    echo "::error::Custom refs/archive SHA verification failed and cleanup failed. Remove $custom_ref from Brightdesk-Archives."
    exit 1
  fi
  echo "::error::GitHub did not return the exact custom refs/archive probe and commit SHA."
  exit 1
fi

if ! GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" push --quiet archive ":$custom_ref"; then
  echo "::error::GitHub accepted the test refs/archive write but could not remove it. Remove $custom_ref from Brightdesk-Archives."
  exit 1
fi
if ! custom_remaining="$(GIT_ASKPASS="$work/archive-askpass.sh" GIT_TERMINAL_PROMPT=0 git -C "$work/archive.git" ls-remote --refs archive "$custom_ref")"; then
  echo "::error::The custom refs/archive probe was deleted, but its removal could not be verified. Check $custom_ref in Brightdesk-Archives."
  exit 1
fi
if [[ -n "$custom_remaining" ]]; then
  echo "::error::The custom refs/archive probe is still visible after cleanup. Remove $custom_ref from Brightdesk-Archives."
  exit 1
fi
echo "Git-over-HTTPS successfully created, read back by exact SHA and removed a temporary refs/archive ref."
echo "::endgroup::"

{
  echo "## Archive write credential diagnostic"
  echo
  echo "- Authenticated account: conz20"
  echo "- GitHub API Contents write: passed"
  echo "- Git-over-HTTPS branch write: passed"
  echo "- Git-over-HTTPS refs/archive write: passed"
  echo "- All temporary refs were removed."
} >> "$GITHUB_STEP_SUMMARY"

echo "Archive token identity, Contents write permission and both Git push namespaces passed. No backup was created."
