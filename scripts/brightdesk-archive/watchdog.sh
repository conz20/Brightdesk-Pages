#!/usr/bin/env bash
set -Eeuo pipefail

: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
: "${GH_TOKEN:?GH_TOKEN is required}"
: "${GITHUB_STEP_SUMMARY:?GITHUB_STEP_SUMMARY is required}"

readonly ISSUE_TITLE="Brightdesk archive automation needs attention"
# The mirror, backup and recovery each run once a day; GitHub may start them late.
readonly FULL_MIRROR_MAX_AGE_SECONDS=108000
readonly SELF_RECOVERY_MAX_AGE_SECONDS=108000
readonly COPY_RETURN_MAX_AGE_SECONDS=108000
readonly DRILL_MAX_AGE_SECONDS=777600
alerts=()
latest_full=""
latest_self=""
latest_return=""
latest_drill=""

add_alert() {
  alerts+=("$1")
}

latest_successful_run() {
  local workflow_file="$1"
  local marker="$2"
  local runs_json
  runs_json="$(gh api --paginate "repos/$GITHUB_REPOSITORY/actions/workflows/$workflow_file/runs?branch=main&per_page=100" | jq -s '[.[] | .workflow_runs[]]')"
  jq -r --arg marker "$marker" '
    [.[] | select((.display_title // "" | ascii_downcase | contains($marker)))
      | select(.conclusion == "success")
      | .created_at]
    | sort
    | last // empty
  ' <<< "$runs_json"
}

# A failure stays an alert until the same job next succeeds. Cancelled and skipped
# runs prove nothing either way.
check_latest_result() {
  local label="$1" workflow_file="$2" marker="$3" latest
  latest="$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/$workflow_file/runs?branch=main&status=completed&per_page=100" |
    jq -c --arg marker "$marker" '
      [.workflow_runs[] | select(.display_title // "" | ascii_downcase | contains($marker))
        | select(.conclusion != "cancelled" and .conclusion != "skipped")]
      | sort_by(.created_at) | last // empty')"
  [[ -n "$latest" ]] || return 0
  if [[ "$(jq -r '.conclusion' <<< "$latest")" != "success" ]]; then
    add_alert "$label finished with status $(jq -r '.conclusion // "unknown"' <<< "$latest") in its latest run. The run shows the reason: $(jq -r '.html_url' <<< "$latest")"
  fi
}

check_age() {
  local label="$1"
  local timestamp="$2"
  local max_age="$3"
  local now epoch age
  now="$(date -u +%s)"
  if [[ -z "$timestamp" ]]; then
    add_alert "$label has no successful run recorded yet."
    return
  fi
  epoch="$(date -u -d "$timestamp" +%s)"
  age=$((now - epoch))
  if (( age > max_age )); then
    add_alert "$label last succeeded at $timestamp UTC, beyond its allowed interval."
  fi
}

if [[ -n "${EVENT_WORKFLOW_NAME:-}" && "${EVENT_CONCLUSION:-}" != "success" && "${EVENT_CONCLUSION:-}" != "skipped" ]]; then
  add_alert "${EVENT_WORKFLOW_NAME} finished with status ${EVENT_CONCLUSION:-unknown}. Run: ${EVENT_RUN_URL:-not available}"
fi

if [[ "${SCHEDULE_CHECK:-false}" == "true" ]]; then
  if [[ "${BACKUP_ENABLED:-false}" != "true" ]]; then
    add_alert "The primary portfolio backup schedule is disabled."
  else
    latest_full="$(latest_successful_run "brightdesk-archive-sync.yml" "full mirror")"
    check_age "The full 28-repository mirror" "$latest_full" "$FULL_MIRROR_MAX_AGE_SECONDS"
    check_latest_result "The full 28-repository mirror" "brightdesk-archive-sync.yml" "full mirror"
  fi

  if [[ "${SELF_RECOVERY_ENABLED:-false}" == "true" ]]; then
    latest_self="$(latest_successful_run "brightdesk-archive-self-recovery.yml" "self-recovery")"
    check_age "The private Archive self-recovery" "$latest_self" "$SELF_RECOVERY_MAX_AGE_SECONDS"
    check_latest_result "The private Archive self-recovery" "brightdesk-archive-self-recovery.yml" "self-recovery"
  else
    add_alert "The private Archive self-recovery schedule is disabled."
  fi

  if [[ "${COPY_RETURN_ENABLED:-false}" == "true" ]]; then
    latest_return="$(latest_successful_run "brightdesk-archive-copy-reconciliation.yml" "recovery reconciliation")"
    check_age "The return of missing material from the emergency copy" "$latest_return" "$COPY_RETURN_MAX_AGE_SECONDS"
    check_latest_result "The return of missing material from the emergency copy" "brightdesk-archive-copy-reconciliation.yml" "recovery reconciliation"
    latest_drill="$(latest_successful_run "brightdesk-archive-copy-reconciliation.yml" "recovery drill")"
    check_age "The recovery drill" "$latest_drill" "$DRILL_MAX_AGE_SECONDS"
    check_latest_result "The recovery drill" "brightdesk-archive-copy-reconciliation.yml" "recovery drill"
  fi
fi

issues_json="$(gh api "repos/$GITHUB_REPOSITORY/issues?state=open&per_page=100")"
issue_number="$(jq -r --arg title "$ISSUE_TITLE" '[.[] | select(.title == $title and .pull_request == null) | .number] | first // empty' <<< "$issues_json")"
issue_body=""
if [[ -n "$issue_number" ]]; then
  issue_body="$(jq -r --argjson number "$issue_number" '.[] | select(.number == $number) | .body // ""' <<< "$issues_json")"
fi

if (( ${#alerts[@]} > 0 )); then
  body="## Archive automation alert

One or more GitHub-hosted Brightdesk archive checks need attention.

$(printf -- '- %s\n' "${alerts[@]}")

- Latest successful full mirror: ${latest_full:-not found}
- Latest successful private self-recovery: ${latest_self:-not checked}
- Latest successful return check: ${latest_return:-not checked}
- Latest successful recovery drill: ${latest_drill:-not checked}

This alert intentionally contains no private repository list, commit IDs, credentials or backup contents. Open Brightdesk-Pages → Actions to inspect the latest workflow runs."
  if [[ -n "$issue_number" ]]; then
    if [[ "$issue_body" != "$body" ]]; then
      gh api --method PATCH "repos/$GITHUB_REPOSITORY/issues/$issue_number" -f body="$body" >/dev/null
      issue_action="updated existing alert issue #$issue_number"
    else
      issue_action="existing alert issue #$issue_number is unchanged"
    fi
  else
    created="$(gh api --method POST "repos/$GITHUB_REPOSITORY/issues" -f title="$ISSUE_TITLE" -f body="$body")"
    issue_number="$(jq -r '.number' <<< "$created")"
    issue_action="created alert issue #$issue_number"
  fi
  {
    echo "## Brightdesk archive watchdog"
    echo
    echo "- Status: **attention required**"
    echo "- Result: $issue_action"
    printf -- '- %s\n' "${alerts[@]}"
  } >> "$GITHUB_STEP_SUMMARY"
  echo "Brightdesk archive watchdog: $issue_action."
else
  if [[ -n "$issue_number" ]]; then
    gh api --method PATCH "repos/$GITHUB_REPOSITORY/issues/$issue_number" -f state=closed >/dev/null
    issue_action="closed recovered alert issue #$issue_number"
  else
    issue_action="no alert"
  fi
  {
    echo "## Brightdesk archive watchdog"
    echo
    echo "- Status: **healthy**"
    echo "- Latest successful full mirror: ${latest_full:-not checked}"
    echo "- Latest successful private self-recovery: ${latest_self:-not checked}"
    echo "- Latest successful return check: ${latest_return:-not checked}"
    echo "- Latest successful recovery drill: ${latest_drill:-not checked}"
    echo "- Result: $issue_action"
  } >> "$GITHUB_STEP_SUMMARY"
  echo "Brightdesk archive watchdog: $issue_action."
fi
