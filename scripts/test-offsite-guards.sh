#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/scripts" "$tmp/backups/rec" "$tmp/bin"
cp "$root/scripts/offsite-backup.sh" "$tmp/scripts/"
printf fixture > "$tmp/backups/rec/test.dump"
sha256sum "$tmp/backups/rec/test.dump" > "$tmp/backups/rec/test.dump.sha256"
cat > "$tmp/bin/rclone" <<'STUB'
#!/usr/bin/env bash
case "$*" in
 'config file') printf 'Configuration file:\n%s\n' "$GL_TEST_CONFIG";;
 'config show test') printf '[test]\ntype = b2\n';;
 *) touch "$GL_TEST_TRANSFER"; exit 99;;
esac
STUB
chmod +x "$tmp/bin/rclone"
printf '[test]\ntype = b2\n' > "$tmp/config"
chmod 600 "$tmp/config"
export PATH="$tmp/bin:$PATH" GL_TEST_CONFIG="$tmp/config" GL_TEST_TRANSFER="$tmp/transfer"
unset GL_OFFSITE_REC_APPROVED
reject() {
 local code=0
 bash "$tmp/scripts/offsite-backup.sh" "$@" > "$tmp/output" 2>&1 || code=$?
 [[ "$code" == 2 && ! -e "$GL_TEST_TRANSFER" ]] || { cat "$tmp/output" >&2; exit 1; }
}
reject test:rec backups/rec/test.dump
export GL_OFFSITE_REC_APPROVED=YES
reject test:rec backups/prod/test.dump
reject test:../rec backups/rec/test.dump
reject test:rec backups/rec/test.dump
chmod 644 "$tmp/config"
reject test:rec backups/rec/test.dump
echo 'PASS: offsite transfer guards reject unauthorized, invalid and unencrypted destinations'
