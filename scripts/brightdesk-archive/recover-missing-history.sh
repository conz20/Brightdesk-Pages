#!/usr/bin/env bash
# Return save points that only an older emergency copy still holds.
#
# reconcile-archive-copy.sh compares primary Archives with the newest copy. An
# item lost before the newest copy was made is missing from that copy as well.
# This script looks through every earlier recovery point, then asks
# reconcile-archive-copy.sh to verify the right one and return only the items
# that are missing. Nothing in primary is overwritten or removed.
#
# It ends with an error, so the watchdog raises an alert, whenever a copy is
# damaged, copies disagree, or something missing could not be returned.
set -Eeuo pipefail
set +x
: "${RUNNER_TEMP:?}" "${GITHUB_STEP_SUMMARY:?}" "${GITHUB_RUN_ID:?}" "${GITHUB_RUN_ATTEMPT:?}"
: "${RECOVERY_COPY_TOKEN:?Access to the private emergency copy is required}"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Each round downloads one full copy. Anything left over waits for the next run.
readonly MAX_ROUNDS=8
mkdir -p "$RUNNER_TEMP"
work="$(mktemp -d "$RUNNER_TEMP/brightdesk-older-copies.XXXXXX")"
trap 'rm -rf "$work"' EXIT
plan="$work/plan.json"
value() { jq -er "$1" "$plan"; }

if [[ "${RECOVERY_VERIFY_ONLY:-false}" == "true" ]]; then
  node "$here/find-older-recovery-points.js" --inventory-only --cache "$work/lists" --out "$plan"
  {
    echo "## Brightdesk older recovery points (read-only)"
    echo
    echo "- Saved recovery points whose contents list could be read: **$(value .readable) of $(value .recovery_points)**"
    echo "- Primary Archives read or changed: **no**"
  } >> "$GITHUB_STEP_SUMMARY"
  [[ "$(value .readable)" == "$(value .recovery_points)" ]] ||
    { echo "::error::At least one saved recovery point is damaged or unusable."; exit 1; }
  echo "Every saved recovery point could be listed. No primary data was changed."
  exit 0
fi

: "${ARCHIVE_SSH_URL:?The primary Archives address is required}"
excluded=()
rounds=0
failed=0
: > "$work/requested.tsv"
while :; do
  git ls-remote --refs "$ARCHIVE_SSH_URL" > "$work/primary.tsv" ||
    { echo "::error::Could not read primary Archives. Nothing was restored."; exit 1; }
  node "$here/find-older-recovery-points.js" --primary-refs "$work/primary.tsv" \
    --cache "$work/lists" --out "$plan" "${excluded[@]}"
  if [[ "$(jq -r '.selected == null' "$plan")" == "true" ]] || (( rounds >= MAX_ROUNDS )); then
    break
  fi
  rounds=$((rounds + 1))
  tag="$(value .selected.tag)"
  jq -r '.selected.refs[]' "$plan" > "$work/only-refs.tsv"
  wanted="$(wc -l < "$work/only-refs.tsv" | tr -d '[:space:]')"
  echo "Round $rounds: $wanted missing item(s) found in an older recovery point."
  cat "$work/only-refs.tsv" >> "$work/requested.tsv"
  if ! RECOVERY_RELEASE_TAG="$tag" RECOVERY_ONLY_REFS_FILE="$work/only-refs.tsv" \
    bash "$here/reconcile-archive-copy.sh"; then
    failed=$((failed + 1))
    echo "::warning::An older recovery point could not be used. Looking for the same items in another one."
  fi
  # A used copy has nothing more to give, and a failed one must not be retried
  # in this run, so the search always moves on.
  excluded+=(--exclude "$tag")
done

left="$(value .missing)"
conflicts="$(value .conflicts)"
unreadable=$(( $(value .recovery_points) - $(value .readable) ))
damaged=$((unreadable + failed))
# Count what primary really holds now, not what was asked for.
returned="$(LC_ALL=C comm -12 <(LC_ALL=C sort -u "$work/requested.tsv") <(LC_ALL=C sort -u "$work/primary.tsv") | wc -l | tr -d '[:space:]')"
{
  echo "## Brightdesk older recovery points"
  echo
  echo "- Recovery points searched: **$(value .readable) of $(value .recovery_points)**"
  echo "- Missing items returned to primary Archives: **$returned**"
  echo "- Missing items still not returned: **$left**"
  echo "- Fixed save points that differ between copies (not changed): **$conflicts**"
  echo "- Recovery points damaged or unusable: **$damaged**"
  echo "- Archives' own removed branches or tags left alone: **$(value .own_removed)**"
  echo "- Existing primary refs overwritten: **0**"
} >> "$GITHUB_STEP_SUMMARY"

code=0
if (( damaged > 0 )); then
  echo "::error::$damaged saved recovery point(s) are damaged or unusable. Check the emergency copy."
  code=1
fi
if (( conflicts > 0 )); then
  echo "::error::$conflicts saved item(s) differ between copies. Nothing was chosen automatically; a person must decide."
  code=1
fi
if (( left > 0 )); then
  echo "::error::$left missing item(s) could not be returned in this run."
  code=1
fi
echo "Older recovery points checked. Returned: $returned. Still missing: $left."
exit "$code"
