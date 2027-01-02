#!/usr/bin/env bash
# Prove a complete live recovery with one harmless, made-up item.
#
#   prepare  add the item (a small file and a genuine Git LFS file) to primary
#            under its own rehearsal name; the normal backup then copies it
#   remove   take only that item away again, so just the emergency copy has it
#   confirm  after the normal recovery has run, check that primary serves the
#            exact item again and has recorded the exchange. With
#            REHEARSAL_OLDER_COPY=true it must have come from an older
#            recovery point, because the newest one does not hold it
#
# Real saved versions are never read, changed or removed. The item stays in
# primary afterwards as evidence of the rehearsal.
set -Eeuo pipefail
set +x
: "${RUNNER_TEMP:?}" "${GITHUB_STEP_SUMMARY:?}" "${GITHUB_RUN_ID:?}" "${GITHUB_RUN_ATTEMPT:?}" "${ARCHIVE_SSH_URL:?}"
export GIT_TERMINAL_PROMPT=0

phase="${1:-}"
ref="refs/brightdesk-recovery/rehearsal/$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
[[ "$ref" =~ ^refs/brightdesk-recovery/rehearsal/[0-9]+-[0-9]+$ ]] || { echo "::error::The rehearsal name is invalid."; exit 1; }
memory="$RUNNER_TEMP/brightdesk-rehearsal-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
work="$(mktemp -d "$RUNNER_TEMP/brightdesk-rehearse.XXXXXX" 2> /dev/null || { mkdir -p "$RUNNER_TEMP" && mktemp -d "$RUNNER_TEMP/brightdesk-rehearse.XXXXXX"; })"
trap 'code=$?; trap - EXIT; rm -rf "$work"; exit "$code"' EXIT
stop() { echo "::error::$1"; exit 1; }
in_primary() { git ls-remote --refs "$ARCHIVE_SSH_URL" "$ref" 2> "$work/log" | cut -f1; }

case "$phase" in
  prepare)
    git init --bare --quiet "$work/item.git"
    cd "$work/item.git"
    printf 'Brightdesk recovery rehearsal %s. This is not real work.\n' "$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" > "$work/payload"
    head -c 4096 /dev/urandom >> "$work/payload"
    oid="$(sha256sum "$work/payload" | cut -d' ' -f1)"
    mkdir -p "lfs/objects/${oid:0:2}/${oid:2:2}"
    cp "$work/payload" "lfs/objects/${oid:0:2}/${oid:2:2}/$oid"
    pointer="$(printf 'version https://git-lfs.github.com/spec/v1\noid sha256:%s\nsize %s\n' "$oid" "$(stat -c '%s' "$work/payload")" | git hash-object -w --stdin)"
    note="$(printf 'Made-up item for a Brightdesk recovery rehearsal.\n' | git hash-object -w --stdin)"
    tree="$(printf '100644 blob %s\tREHEARSAL.txt\n100644 blob %s\tlarge-file.bin\n' "$note" "$pointer" | git mktree)"
    commit="$(GIT_AUTHOR_NAME='Brightdesk Archive rehearsal' GIT_AUTHOR_EMAIL='rehearsal@invalid' \
      GIT_COMMITTER_NAME='Brightdesk Archive rehearsal' GIT_COMMITTER_EMAIL='rehearsal@invalid' \
      git commit-tree "$tree" -m 'Brightdesk recovery rehearsal item')"
    git remote add primary "$ARCHIVE_SSH_URL"
    git lfs push --object-id primary "$oid" > "$work/log" 2>&1 || stop "Primary Archives did not accept the rehearsal's large file."
    git push --quiet --force-with-lease="$ref:" primary "$commit:$ref" 2> "$work/log" || stop "Primary Archives did not accept the rehearsal item."
    [[ "$(in_primary)" == "$commit" ]] || stop "The rehearsal item did not read back exactly."
    printf '%s %s\n' "$commit" "$oid" > "$memory"
    echo "The rehearsal item is in primary Archives."
    ;;
  remove)
    read -r commit oid < "$memory" || stop "There is no rehearsal item to remove."
    git init --bare --quiet "$work/item.git"
    # The lease makes primary refuse unless it still holds exactly our own item.
    git -C "$work/item.git" push --quiet --force-with-lease="$ref:$commit" "$ARCHIVE_SSH_URL" ":$ref" 2> "$work/log" ||
      stop "The rehearsal item was changed by something else and was left alone."
    [[ -z "$(in_primary)" ]] || stop "The rehearsal item could not be removed."
    echo "The rehearsal item now exists only in the emergency copy."
    ;;
  confirm)
    read -r commit oid < "$memory" || stop "There is no rehearsal item to confirm."
    [[ "$(in_primary)" == "$commit" ]] || stop "The rehearsal item did not return to primary Archives at its exact commit."
    git init --bare --quiet "$work/item.git"
    cd "$work/item.git"
    git remote add primary "$ARCHIVE_SSH_URL"
    git fetch --quiet --no-tags primary "$ref:refs/heads/item" 2> "$work/log" || stop "The returned item could not be fetched."
    git fsck --full --no-reflogs --no-progress > "$work/log" 2>&1 || stop "The returned item is damaged."
    git lfs fetch primary refs/heads/item > "$work/log" 2>&1 || stop "The returned large file could not be fetched."
    [[ "$(sha256sum "lfs/objects/${oid:0:2}/${oid:2:2}/$oid" | cut -d' ' -f1)" == "$oid" ]] || stop "The returned large file is damaged."
    git fetch --quiet --no-tags primary refs/heads/brightdesk-archive-state 2> "$work/log" || stop "Primary's status could not be read."
    git show FETCH_HEAD:ARCHIVE-MANIFEST.json | jq -e --arg ref "$ref" --arg commit "$commit" '
      .archive_self_recovery.last_reconciliation
      | .acknowledgement.status == "confirmed" and .existing_primary_refs_overwritten == 0
      and any(.source_recovery_points[].items[]; .ref == $ref and .commit_sha == $commit and .saved_as == $ref)' > /dev/null ||
      stop "Primary Archives did not record the rehearsal's return and receipt."
    if [[ "${REHEARSAL_OLDER_COPY:-false}" == "true" ]]; then
      git show FETCH_HEAD:ARCHIVE-MANIFEST.json | jq -e --arg ref "$ref" '
        .archive_self_recovery.last_reconciliation
        | .recovery_release_tag as $newest
        | [.source_recovery_points[] | select(any(.items[]; .ref == $ref)) | .release_tag]
        | length > 0 and all(.[]; . != $newest)' > /dev/null ||
        stop "The rehearsal item did not come from an older recovery point."
    fi
    {
      echo "## Brightdesk live recovery rehearsal"
      echo
      echo "- Made-up item removed from primary, held only by the emergency copy: **yes**"
      echo "- Item returned to primary at its exact commit: **passed**"
      [[ "${REHEARSAL_OLDER_COPY:-false}" != "true" ]] || echo "- Item found in an older recovery point, not the newest: **passed**"
      echo "- Genuine Git LFS file served by primary and checksum-verified: **passed**"
      echo "- Request, result and private receipt recorded in primary: **passed**"
      echo "- Real saved versions changed: **none**"
    } >> "$GITHUB_STEP_SUMMARY"
    echo "Live recovery rehearsal passed."
    ;;
  *) stop "Use prepare, remove or confirm." ;;
esac
