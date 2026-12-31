#!/usr/bin/env python3
"""Safely reconcile missing Archive refs and Git LFS objects from the private copy.

The emergency package is treated as untrusted until every manifest, checksum,
Git bundle, ref and LFS payload check passes. Existing primary refs are never
force-updated: a differing older ref is retained under an immutable recovery
namespace instead.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path, PurePosixPath
from typing import Any

API_BASE = os.environ.get("GITHUB_API_URL", "https://api.github.com").rstrip("/")
ARCHIVE_REPOSITORY = "conz20/Brightdesk-Archives"
RECOVERY_REPOSITORY = "conz20/Brightdesk-Archives-Copy"
ARCHIVE_URL = "https://github.com/conz20/Brightdesk-Archives.git"
STATE_BRANCH = "brightdesk-archive-state"
BUNDLE_NAME = "Brightdesk-Archives.bundle"
CHECKSUM_NAME = "Brightdesk-Archives.bundle.sha256"
MANIFEST_NAME = "Brightdesk-Archives.recovery.json"
LFS_PART_PREFIX = "Brightdesk-Archives-LFS.part."
SHA1 = re.compile(r"^[0-9a-f]{40}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
LFS_PATH = re.compile(r"^([0-9a-f]{2})/([0-9a-f]{2})/([0-9a-f]{64})$")
RECOVERY_TAG = re.compile(r"^brightdesk-archive-recovery-[A-Za-z0-9._-]+$")


class ReconcileError(Exception):
    """A failed integrity, compatibility or safe-write check."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, file_pointer, code, message, headers, new_url):
        return None


def require_env(name: str) -> str:
    value = os.environ.get(name, "")
    if not value:
        raise ReconcileError(f"Required workflow setting {name} is missing.")
    return value


def api_request(path: str, token: str) -> Any:
    request = urllib.request.Request(
        API_BASE + path,
        headers={
            "Authorization": "Bearer " + token,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "Brightdesk-Archive-Reconciler",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return json.loads(response.read())
    except (urllib.error.URLError, json.JSONDecodeError) as error:
        raise ReconcileError("GitHub could not provide the recovery metadata.") from error


def download_asset(asset_id: int, token: str, destination: Path) -> None:
    request = urllib.request.Request(
        f"{API_BASE}/repos/{RECOVERY_REPOSITORY}/releases/assets/{asset_id}",
        headers={
            "Authorization": "Bearer " + token,
            "Accept": "application/octet-stream",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "Brightdesk-Archive-Reconciler",
        },
    )
    opener = urllib.request.build_opener(NoRedirect)
    try:
        try:
            response = opener.open(request, timeout=120)
        except urllib.error.HTTPError as error:
            if error.code not in (301, 302, 303, 307, 308):
                raise ReconcileError("A private recovery asset could not be downloaded.") from error
            location = error.headers.get("Location", "")
            parsed = urllib.parse.urlparse(location)
            if parsed.scheme != "https" or parsed.hostname != "release-assets.githubusercontent.com":
                raise ReconcileError("GitHub returned an unexpected recovery-asset download location.")
            response = urllib.request.urlopen(
                urllib.request.Request(location, headers={"User-Agent": "Brightdesk-Archive-Reconciler"}),
                timeout=300,
            )
        with response, destination.open("xb") as output:
            shutil.copyfileobj(response, output, length=4 * 1024 * 1024)
    except (OSError, urllib.error.URLError) as error:
        raise ReconcileError("A private recovery asset download was interrupted.") from error


def digest_file(path: Path) -> tuple[int, str]:
    digest = hashlib.sha256()
    length = 0
    with path.open("rb") as stream:
        while block := stream.read(4 * 1024 * 1024):
            length += len(block)
            digest.update(block)
    return length, digest.hexdigest()


def git(args: list[str], *, cwd: Path | None = None, env: dict[str, str] | None = None,
        check: bool = True) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        ["git", *args], cwd=cwd, env=env, text=True,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False,
    )
    if check and result.returncode != 0:
        # Git diagnostics are intentionally not copied into public workflow logs.
        raise ReconcileError(f"Git operation failed safely: {args[0]}.")
    return result


def credential_environment(work: Path, token: str) -> dict[str, str]:
    askpass = work / "git-askpass.sh"
    askpass.write_text(
        "#!/bin/sh\n"
        "case \"$1\" in\n"
        "  *Username*) printf '%s\\n' 'x-access-token' ;;\n"
        "  *Password*) printf '%s\\n' \"$BRIGHTDESK_GIT_TOKEN\" ;;\n"
        "  *) exit 1 ;;\n"
        "esac\n",
        encoding="utf-8",
    )
    askpass.chmod(stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)
    env = os.environ.copy()
    for key in list(env):
        if key.upper().startswith("GIT_"):
            env.pop(key, None)
    env.update({
        "GIT_ASKPASS": str(askpass),
        "BRIGHTDESK_GIT_TOKEN": token,
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": os.devnull,
        "GIT_OPTIONAL_LOCKS": "0",
        "GIT_NO_REPLACE_OBJECTS": "1",
        "GIT_ALLOW_PROTOCOL": "https:file",
        "GIT_LFS_SKIP_SMUDGE": "1",
        "LC_ALL": "C",
    })
    return env


def parse_refs(text: str) -> dict[str, str]:
    refs: dict[str, str] = {}
    for line in text.splitlines():
        fields = line.split()
        if len(fields) != 2 or not SHA1.fullmatch(fields[0]):
            raise ReconcileError("A Git ref listing was malformed.")
        sha, name = fields
        if name in refs:
            raise ReconcileError("A Git ref appeared more than once.")
        refs[name] = sha
    return refs


def bundle_refs(mirror: Path) -> dict[str, str]:
    result = git(["for-each-ref", "--format=%(objectname) %(refname)", "refs/"], cwd=mirror)
    return parse_refs(result.stdout)


def remote_refs(env: dict[str, str]) -> dict[str, str]:
    result = git(["ls-remote", "--refs", ARCHIVE_URL], env=env)
    return parse_refs(result.stdout)


def managed_ref(name: str) -> bool:
    return name.startswith(("refs/archive/", "refs/heads/", "refs/tags/"))


def target_for_ref(name: str, sha: str, existing: dict[str, str], release_id: int) -> tuple[str, str]:
    """Return add/same/preserve and the safe destination ref."""
    if not managed_ref(name):
        return "unsupported", ""
    current = existing.get(name)
    if current == sha:
        return "same", name
    if current is None:
        return "add", name
    preserved = f"refs/brightdesk-recovery/{release_id}/{name}"
    if not git(["check-ref-format", preserved], check=False).returncode == 0:
        raise ReconcileError("A preserved recovery ref name was invalid.")
    return "preserve", preserved


def push_ref(mirror: Path, env: dict[str, str], sha: str, target: str) -> None:
    result = git(["push", "--quiet", ARCHIVE_URL, f"{sha}:{target}"], cwd=mirror, env=env, check=False)
    if result.returncode == 0:
        return
    # A concurrent writer may have created the exact ref. Accept only that case.
    current = remote_refs(env)
    if current.get(target) != sha:
        raise ReconcileError("A safe ref write was rejected or raced with another Archive update.")


def validate_manifest(manifest: Any, tag: str, release_repository: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(manifest, dict):
        raise ReconcileError("The recovery manifest is not a JSON object.")
    if manifest.get("schema_version") != 2:
        raise ReconcileError("The recovery manifest version is not supported.")
    if manifest.get("source_repository") != ARCHIVE_REPOSITORY:
        raise ReconcileError("The recovery package names a different source repository.")
    if manifest.get("private_recovery_repository") != RECOVERY_REPOSITORY:
        raise ReconcileError("The recovery package names a different emergency destination.")
    if not RECOVERY_TAG.fullmatch(tag) or not tag.startswith("brightdesk-archive-recovery-"):
        raise ReconcileError("The recovery release tag is not recognised.")
    if release_repository.get("private") is not True:
        raise ReconcileError("The emergency recovery repository is not confirmed private.")
    if not SHA1.fullmatch(str(manifest.get("archive_head", ""))):
        raise ReconcileError("The recovery manifest archive head is invalid.")
    if not isinstance(manifest.get("git_ref_count"), int) or manifest["git_ref_count"] <= 0:
        raise ReconcileError("The recovery manifest ref count is invalid.")
    if not isinstance(manifest.get("bundle_bytes"), int) or manifest["bundle_bytes"] <= 0:
        raise ReconcileError("The recovery manifest bundle size is invalid.")
    if not SHA256.fullmatch(str(manifest.get("bundle_sha256", ""))):
        raise ReconcileError("The recovery manifest bundle checksum is invalid.")
    verification = manifest.get("verification")
    if not isinstance(verification, dict) or not verification:
        raise ReconcileError("The recovery manifest has no verification record.")
    if any(value not in ("passed", "not_present") for value in verification.values()):
        raise ReconcileError("The emergency package has an incomplete verification record.")
    lfs = manifest.get("git_lfs")
    if not isinstance(lfs, dict):
        raise ReconcileError("The recovery manifest Git LFS section is missing.")
    count = lfs.get("object_count")
    payload_bytes = lfs.get("payload_bytes")
    archive_bytes = lfs.get("archive_bytes")
    parts = lfs.get("chunks")
    if not isinstance(count, int) or count < 0 or not isinstance(payload_bytes, int) or payload_bytes < 0:
        raise ReconcileError("The recovery manifest Git LFS totals are invalid.")
    if not isinstance(archive_bytes, int) or archive_bytes < 0 or not isinstance(parts, list):
        raise ReconcileError("The recovery manifest Git LFS archive information is invalid.")
    return manifest


def newest_releases(releases: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        [item for item in releases
         if not item.get("draft", True)
         and item.get("prerelease") is True
         and isinstance(item.get("tag_name"), str)
         and item["tag_name"].startswith("brightdesk-archive-recovery-")],
        key=lambda item: item.get("created_at", ""),
        reverse=True,
    )


def asset_map(release: dict[str, Any]) -> dict[str, dict[str, Any]]:
    assets = release.get("assets")
    if not isinstance(assets, list):
        raise ReconcileError("The emergency release asset list is missing.")
    result: dict[str, dict[str, Any]] = {}
    for asset in assets:
        name = asset.get("name")
        if not isinstance(name, str) or name in result:
            raise ReconcileError("The emergency release has duplicate or invalid asset names.")
        if not isinstance(asset.get("id"), int) or not isinstance(asset.get("size"), int):
            raise ReconcileError("An emergency release asset has invalid metadata.")
        result[name] = asset
    return result


def validate_lfs_archive(manifest: dict[str, Any], assets: dict[str, dict[str, Any]],
                         token: str, work: Path, mirror: Path) -> dict[str, int]:
    lfs = manifest["git_lfs"]
    count = lfs["object_count"]
    parts = lfs["chunks"]
    payload_bytes = lfs["payload_bytes"]
    archive_bytes = lfs["archive_bytes"]
    if count == 0:
        if parts or payload_bytes != 0 or archive_bytes != 0:
            raise ReconcileError("The zero-object Git LFS manifest contains unexpected payload data.")
        return {}
    if not parts or not SHA256.fullmatch(str(lfs.get("archive_sha256", ""))):
        raise ReconcileError("The Git LFS archive manifest is incomplete.")
    names: list[str] = []
    total = 0
    for index, part in enumerate(parts):
        expected_name = f"{LFS_PART_PREFIX}{index:04d}"
        if not isinstance(part, dict) or part.get("name") != expected_name:
            raise ReconcileError("Git LFS recovery parts are not numbered in order.")
        if not isinstance(part.get("bytes"), int) or part["bytes"] <= 0:
            raise ReconcileError("A Git LFS recovery part has an invalid size.")
        if not SHA256.fullmatch(str(part.get("sha256", ""))):
            raise ReconcileError("A Git LFS recovery part checksum is invalid.")
        asset = assets.get(expected_name)
        if not asset or asset["size"] != part["bytes"]:
            raise ReconcileError("A Git LFS recovery part is missing or has the wrong size.")
        names.append(expected_name)
        total += part["bytes"]
    if total != archive_bytes:
        raise ReconcileError("Git LFS recovery parts do not match the archive size.")
    tar_path = work / "Brightdesk-Archives-LFS.readback.tar"
    expected_tar_sha = lfs["archive_sha256"]
    with tar_path.open("xb") as tar_out:
        for part in parts:
            path = work / part["name"]
            download_asset(assets[part["name"]]["id"], token, path)
            length, digest = digest_file(path)
            if length != part["bytes"] or digest != part["sha256"]:
                raise ReconcileError("A downloaded Git LFS recovery part failed its size or SHA-256 check.")
            with path.open("rb") as source:
                shutil.copyfileobj(source, tar_out, length=4 * 1024 * 1024)
    tar_length, tar_digest = digest_file(tar_path)
    if tar_length != archive_bytes or tar_digest != expected_tar_sha:
        raise ReconcileError("The reassembled Git LFS archive failed its size or SHA-256 check.")

    local_media = git(["lfs", "env"], cwd=mirror).stdout
    media_line = next((line for line in local_media.splitlines() if line.startswith("LocalMediaDir=")), "")
    media_value = media_line.partition("=")[2].strip()
    if not media_value:
        raise ReconcileError("Git LFS did not report its local object store.")
    media = Path(media_value)
    if not media.is_absolute():
        media = mirror / media
    media.mkdir(parents=True, exist_ok=True)

    found: dict[str, int] = {}
    total_found_bytes = 0
    try:
        with tarfile.open(tar_path, mode="r:") as archive:
            members = archive.getmembers()
            if len(members) != count:
                raise ReconcileError("The Git LFS archive contains an unexpected number of entries.")
            for member in members:
                match = LFS_PATH.fullmatch(member.name)
                if not member.isfile() or match is None:
                    raise ReconcileError("The Git LFS archive contains a link, directory or unsafe path.")
                oid = match.group(3)
                if match.group(1) != oid[:2] or match.group(2) != oid[2:4] or oid in found:
                    raise ReconcileError("The Git LFS archive contains a duplicate or mismatched object path.")
                source = archive.extractfile(member)
                if source is None:
                    raise ReconcileError("A Git LFS object could not be read from the emergency copy.")
                folder = media / oid[:2] / oid[2:4]
                folder.mkdir(parents=True, exist_ok=True)
                destination = folder / oid
                temporary = folder / (oid + ".brightdesk-partial")
                digest = hashlib.sha256()
                size = 0
                flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
                descriptor = os.open(temporary, flags, 0o600)
                try:
                    with os.fdopen(descriptor, "wb") as output:
                        while block := source.read(4 * 1024 * 1024):
                            size += len(block)
                            digest.update(block)
                            output.write(block)
                        output.flush()
                        os.fsync(output.fileno())
                except Exception:
                    temporary.unlink(missing_ok=True)
                    raise
                if size != member.size or digest.hexdigest() != oid:
                    temporary.unlink(missing_ok=True)
                    raise ReconcileError("A Git LFS payload failed its content-addressed SHA-256 or size check.")
                if destination.exists():
                    existing_size, existing_hash = digest_file(destination)
                    if existing_size != size or existing_hash != oid:
                        temporary.unlink(missing_ok=True)
                        raise ReconcileError("A local Git LFS object conflicts with verified recovery data.")
                    temporary.unlink()
                else:
                    os.replace(temporary, destination)
                found[oid] = size
                total_found_bytes += size
    except (tarfile.TarError, OSError) as error:
        if isinstance(error, ReconcileError):
            raise
        raise ReconcileError("The Git LFS recovery archive could not be safely read.") from error
    if len(found) != count or total_found_bytes != payload_bytes:
        raise ReconcileError("The Git LFS payload count or total size does not match the manifest.")
    pointer_output = git(["lfs", "ls-files", "--all", "--long"], cwd=mirror).stdout
    pointer_oids = {
        fields[0].lower()
        for line in pointer_output.splitlines()
        if len(fields := line.split()) >= 2 and SHA256.fullmatch(fields[0].lower())
    }
    if pointer_oids != set(found):
        raise ReconcileError("The Git LFS recovery payloads do not exactly match the saved Git pointers.")
    return found


def verify_package(release: dict[str, Any], recovery_repo: dict[str, Any], token: str,
                   work: Path) -> tuple[Path, dict[str, str], dict[str, int], dict[str, Any]]:
    tag = release["tag_name"]
    assets = asset_map(release)
    for required in (MANIFEST_NAME, BUNDLE_NAME, CHECKSUM_NAME):
        if required not in assets:
            raise ReconcileError(f"The emergency release is missing {required}.")
    manifest_path = work / MANIFEST_NAME
    download_asset(assets[MANIFEST_NAME]["id"], token, manifest_path)
    manifest = validate_manifest(json.loads(manifest_path.read_text(encoding="utf-8")), tag, recovery_repo)
    if assets[BUNDLE_NAME]["size"] != manifest["bundle_bytes"]:
        raise ReconcileError("The Git bundle asset size does not match its manifest.")
    bundle = work / BUNDLE_NAME
    checksum = work / CHECKSUM_NAME
    download_asset(assets[BUNDLE_NAME]["id"], token, bundle)
    download_asset(assets[CHECKSUM_NAME]["id"], token, checksum)
    length, digest = digest_file(bundle)
    if length != manifest["bundle_bytes"] or digest != manifest["bundle_sha256"]:
        raise ReconcileError("The emergency Git bundle failed its exact size or SHA-256 check.")
    expected_sidecar = f'{manifest["bundle_sha256"]}  {BUNDLE_NAME}\n'.encode()
    if checksum.read_bytes() != expected_sidecar:
        raise ReconcileError("The Git bundle checksum sidecar does not match the recovery manifest.")
    git(["bundle", "verify", str(bundle)], cwd=work)
    mirror = work / "archive.git"
    git(["clone", "--mirror", "--quiet", str(bundle), str(mirror)], cwd=work)
    git(["fsck", "--full", "--no-reflogs", "--no-progress"], cwd=mirror)
    refs = bundle_refs(mirror)
    if len(refs) != manifest["git_ref_count"]:
        raise ReconcileError("The restored Git bundle ref count does not match its manifest.")
    if not refs or manifest["archive_head"] not in set(refs.values()):
        head_check = git(["cat-file", "-e", manifest["archive_head"] + "^{commit}"], cwd=mirror, check=False)
        if head_check.returncode != 0:
            raise ReconcileError("The archive head recorded in the manifest is missing from the bundle.")
    lfs_objects = validate_lfs_archive(manifest, assets, token, work, mirror)
    return mirror, refs, lfs_objects, manifest


def restore_refs(mirror: Path, refs: dict[str, str], token_env: dict[str, str],
                 release_id: int) -> tuple[list[dict[str, str]], list[dict[str, str]], int]:
    current = remote_refs(token_env)
    added: list[dict[str, str]] = []
    preserved: list[dict[str, str]] = []
    unsupported = 0
    for name, sha in sorted(refs.items()):
        action, destination = target_for_ref(name, sha, current, release_id)
        if action == "unsupported":
            unsupported += 1
            continue
        if action == "same":
            continue
        push_ref(mirror, token_env, sha, destination)
        current[destination] = sha
        record = {"source_ref": name, "commit_sha": sha, "restored_ref": destination}
        (added if action == "add" else preserved).append(record)
    return added, preserved, unsupported


def verify_lfs_readback(mirror: Path, token_env: dict[str, str], expected: dict[str, int],
                        work: Path) -> None:
    if not expected:
        return
    readback = work / "lfs-readback.git"
    git(["clone", "--mirror", "--quiet", str(mirror), str(readback)], cwd=work)
    git(["remote", "set-url", "origin", ARCHIVE_URL], cwd=readback)
    git(["lfs", "fetch", "--all", "origin"], cwd=readback, env=token_env)
    env = token_env
    media_line = next((line for line in git(["lfs", "env"], cwd=readback, env=env).stdout.splitlines()
                       if line.startswith("LocalMediaDir=")), "")
    media_value = media_line.partition("=")[2].strip()
    if not media_value:
        raise ReconcileError("Git LFS read-back did not expose its local object store.")
    media = Path(media_value)
    if not media.is_absolute():
        media = readback / media
    for oid, expected_size in expected.items():
        path = media / oid[:2] / oid[2:4] / oid
        if not path.is_file() or path.is_symlink():
            raise ReconcileError("A restored Git LFS payload could not be read back from the primary archive.")
        length, digest = digest_file(path)
        if length != expected_size or digest != oid:
            raise ReconcileError("A restored Git LFS payload failed primary-archive read-back verification.")


def append_recovery_receipt(token_env: dict[str, str], receipt: dict[str, Any]) -> None:
    for attempt in range(3):
        with tempfile.TemporaryDirectory(prefix="brightdesk-archive-state-") as temp:
            work = Path(temp)
            state = work / "state"
            git(["clone", "--quiet", "--single-branch", "--branch", STATE_BRANCH,
                 ARCHIVE_URL, str(state)], cwd=work, env=token_env)
            path = state / "ARCHIVE-MANIFEST.json"
            try:
                manifest = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as error:
                raise ReconcileError("The primary Archive state manifest could not be read safely.") from error
            if (manifest.get("repository_count") != 29
                    or not isinstance(manifest.get("repositories"), list)
                    or len(manifest["repositories"]) != 29
                    or manifest.get("archive_repository") != ARCHIVE_REPOSITORY):
                raise ReconcileError("The primary Archive state manifest failed its 29-repository scope check.")
            section = manifest.setdefault("recovery_reconciliation", {"events": []})
            if not isinstance(section, dict):
                raise ReconcileError("The primary Archive recovery-reconciliation record is malformed.")
            events = section.setdefault("events", [])
            if not isinstance(events, list):
                raise ReconcileError("The primary Archive recovery event history is malformed.")
            if any(isinstance(item, dict) and item.get("event_id") == receipt["event_id"] for item in events):
                return
            events.append(receipt)
            path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            git(["config", "user.name", "Brightdesk Archive Automation"], cwd=state)
            git(["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"], cwd=state)
            git(["add", "--", "ARCHIVE-MANIFEST.json"], cwd=state)
            changed = git(["diff", "--cached", "--quiet"], cwd=state, check=False)
            if changed.returncode == 0:
                return
            git(["commit", "--quiet", "-m", "recovery(archive): record verified emergency reconciliation"], cwd=state)
            pushed = git(["push", "--quiet", "origin", f"HEAD:refs/heads/{STATE_BRANCH}"],
                         cwd=state, env=token_env, check=False)
            if pushed.returncode != 0:
                continue
            git(["fetch", "--quiet", "origin", f"refs/heads/{STATE_BRANCH}:refs/remotes/origin/{STATE_BRANCH}"],
                cwd=state, env=token_env)
            persisted = git(["show", f"origin/{STATE_BRANCH}:ARCHIVE-MANIFEST.json"], cwd=state).stdout
            verified = json.loads(persisted)
            stored = verified.get("recovery_reconciliation", {}).get("events", [])
            if any(isinstance(item, dict) and item.get("event_id") == receipt["event_id"] for item in stored):
                return
    raise ReconcileError("The primary Archive recovery receipt could not be committed and read back after three safe retries.")


def main() -> int:
    archive_token = require_env("ARCHIVE_WRITE_TOKEN")
    recovery_token = require_env("RECOVERY_READ_TOKEN")
    run_id = require_env("GITHUB_RUN_ID")
    attempt = require_env("GITHUB_RUN_ATTEMPT")
    with tempfile.TemporaryDirectory(prefix="brightdesk-emergency-reconcile-") as temp:
        work = Path(temp)
        recovery_repo = api_request("/repos/" + RECOVERY_REPOSITORY, recovery_token)
        archive_repo = api_request("/repos/" + ARCHIVE_REPOSITORY, archive_token)
        if recovery_repo.get("private") is not True or archive_repo.get("private") is not True:
            raise ReconcileError("Both the primary and emergency Archives repositories must be confirmed private.")
        releases = api_request("/repos/" + RECOVERY_REPOSITORY + "/releases?per_page=100", recovery_token)
        candidates = newest_releases(releases if isinstance(releases, list) else [])
        if not candidates:
            raise ReconcileError("No published private Brightdesk emergency recovery release is available.")
        errors: list[str] = []
        chosen: dict[str, Any] | None = None
        package: tuple[Path, dict[str, str], dict[str, int], dict[str, Any]] | None = None
        for release in candidates:
            candidate_dir = work / ("candidate-" + str(release["id"]))
            candidate_dir.mkdir()
            try:
                package = verify_package(release, recovery_repo, recovery_token, candidate_dir)
                chosen = release
                break
            except (ReconcileError, ValueError, OSError) as error:
                errors.append(str(release.get("id", "unknown")))
                shutil.rmtree(candidate_dir, ignore_errors=True)
        if chosen is None or package is None:
            raise ReconcileError("No published emergency recovery point passed every integrity check.")
        mirror, refs, lfs_objects, manifest = package
        git_env = credential_environment(work, archive_token)
        git(["remote", "set-url", "origin", ARCHIVE_URL], cwd=mirror)
        added, preserved, unsupported = restore_refs(mirror, refs, git_env, int(chosen["id"]))
        lfs_push = "not_present"
        if lfs_objects:
            lfs_push = "passed"
            git(["lfs", "push", "--all", "origin"], cwd=mirror, env=git_env)
            verify_lfs_readback(mirror, git_env, lfs_objects, work)
        final_refs = remote_refs(git_env)
        for name, sha in refs.items():
            if not managed_ref(name):
                continue
            expected = final_refs.get(name)
            if expected == sha:
                continue
            alias = f"refs/brightdesk-recovery/{chosen['id']}/{name}"
            if final_refs.get(alias) != sha:
                raise ReconcileError("A recovery ref is missing after primary-archive read-back.")
        event_id = f"reconcile-{run_id}-{attempt}"
        receipt = {
            "event_id": event_id,
            "event_type": "emergency_copy_reconciled",
            "timestamp_utc": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
            "source_repository": ARCHIVE_REPOSITORY,
            "recovery_repository": RECOVERY_REPOSITORY,
            "recovery_release_id": chosen["id"],
            "recovery_release_tag": chosen["tag_name"],
            "recovery_workflow_run_id": manifest.get("workflow_run_id"),
            "recovery_bundle_sha256": manifest["bundle_sha256"],
            "verified_source_ref_count": len(refs),
            "restored_missing_ref_count": len(added),
            "preserved_conflicting_ref_count": len(preserved),
            "unsupported_ref_count": unsupported,
            "restored_lfs_object_count": len(lfs_objects),
            "verification": {
                "private_recovery_repository": "passed",
                "recovery_manifest_and_assets": "passed",
                "bundle_checksum_and_git_fsck": "passed",
                "primary_ref_readback": "passed",
                "git_lfs_readback": lfs_push,
            },
            "rejected_newer_recovery_points": errors,
        }
        if added or preserved or lfs_objects:
            append_recovery_receipt(git_env, receipt)
        summary = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary:
            with open(summary, "a", encoding="utf-8") as output:
                output.write("## Brightdesk emergency Archive reconciliation\n\n")
                output.write("- Emergency copy integrity: **passed**\n")
                output.write(f"- Missing primary refs restored: **{len(added)}**\n")
                output.write(f"- Older conflicting refs preserved without overwrite: **{len(preserved)}**\n")
                output.write(f"- Git LFS objects restored and read back: **{len(lfs_objects)}**\n")
                output.write(f"- Rejected damaged newer recovery points before fallback: **{len(errors)}**\n")
                output.write("- Existing primary refs were never force-updated.\n")
        print("Brightdesk emergency Archive reconciliation completed with verified primary read-back.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except ReconcileError as error:
        print("::error::" + str(error), file=sys.stderr)
        raise SystemExit(1)
