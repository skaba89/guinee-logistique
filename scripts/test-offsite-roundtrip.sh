#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/scripts" "$tmp/backups/rec" "$tmp/bin" "$tmp/remote"
cp "$root/scripts/offsite-backup.sh" "$tmp/scripts/"
printf fixture > "$tmp/backups/rec/test.dump"
(cd "$tmp/backups/rec" && sha256sum test.dump > test.dump.sha256)
printf '[test]\ntype = crypt\n' > "$tmp/config"
chmod 600 "$tmp/config"
export PATH="$tmp/bin:$PATH" GL_TEST_CONFIG="$tmp/config" GL_TEST_REMOTE="$tmp/remote" GL_TEST_RESTORE_LOG="$tmp/restores" GL_OFFSITE_REC_APPROVED=YES
cat > "$tmp/bin/rclone" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
case "$*" in
 'config file') printf 'Configuration file:\n%s\n' "$GL_TEST_CONFIG";;
 'config show test') printf '[test]\ntype = crypt\n';;
 *) 
  [[ "$1" == copyto ]] || exit 99
  shift
  if [[ "$1" == --immutable ]]; then
    shift
    [[ "$2" == test:rec/* ]] || exit 99
    dest="$GL_TEST_REMOTE/${2##*/}"
    [[ ! -e "$dest" ]] || cmp -s "$1" "$dest"
    cp "$1" "$dest"
  else
    [[ "$1" == test:rec/* ]] || exit 99
    cp "$GL_TEST_REMOTE/${1##*/}" "$2"
    if [[ "${GL_TEST_TAMPER:-}" == YES && "$1" == *.dump ]]; then printf tampered >> "$2"; fi
  fi
 ;;
esac
STUB
cat > "$tmp/scripts/verify-restore.sh" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
(cd "$(dirname "$1")" && sha256sum -c "$(basename "$1").sha256" >/dev/null)
printf 'verified\n' >> "$GL_TEST_RESTORE_LOG"
STUB
chmod +x "$tmp/bin/rclone"
bash "$tmp/scripts/offsite-backup.sh" test:rec backups/rec/test.dump
[[ "$(wc -l < "$GL_TEST_RESTORE_LOG")" == 2 ]]
export GL_TEST_TAMPER=YES
if bash "$tmp/scripts/offsite-backup.sh" test:rec backups/rec/test.dump; then echo 'Tampered copy accepted' >&2; exit 1; fi
[[ "$(wc -l < "$GL_TEST_RESTORE_LOG")" == 3 ]]
echo 'PASS: simulated roundtrip and tamper rejection'
