#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir "$tmp/bin"
cat > "$tmp/bin/docker" <<'STUB'
#!/usr/bin/env bash
touch "$GL_TEST_DOCKER_CALLED"
exit 99
STUB
chmod +x "$tmp/bin/docker"
export GL_TEST_DOCKER_CALLED="$tmp/docker-called"
export PATH="$tmp/bin:$PATH"
dump="$tmp/fixture.dump"
printf 'test-only invalid dump\n' > "$dump"
reject() {
  local expected="$1"
  shift
  local code=0
  bash "$root/scripts/verify-restore.sh" "$@" > "$tmp/output" 2>&1 || code=$?
  [[ "$code" == "$expected" ]] || { cat "$tmp/output" >&2; exit 1; }
  [[ ! -e "$GL_TEST_DOCKER_CALLED" ]] || { echo "Docker called before integrity verification" >&2; exit 1; }
}
reject 2 "$tmp/missing.dump"
reject 2 "$dump"
printf 'invalid-checksum\n' > "$dump.sha256"
reject 2 "$dump"
printf '%064d  unrelated.dump\n' 0 > "$dump.sha256"
reject 1 "$dump"
sha256sum "$dump" > "$dump.sha256"
printf 'tampered\n' >> "$dump"
reject 1 "$dump"
echo 'PASS: missing, malformed and tampered backups rejected before Docker'

# A valid checksum must reach the isolated Docker boundary, not silently succeed.
sha256sum "$dump" > "$dump.sha256"
code=0
bash "$root/scripts/verify-restore.sh" "$dump" > "$tmp/output" 2>&1 || code=$?
[[ "$code" == 99 && -f "$GL_TEST_DOCKER_CALLED" ]] || { cat "$tmp/output" >&2; exit 1; }
echo 'PASS: verified checksum reaches simulated Docker boundary'
