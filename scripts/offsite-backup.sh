#!/usr/bin/env bash
# Explicit REC-only transfer; no scheduler or production activation.
set -euo pipefail
umask 077
started=$SECONDS
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
[[ $# == 2 ]] || { echo "Usage: bash scripts/offsite-backup.sh rec-crypt:relative/path backups/rec/file.dump" >&2; exit 2; }
remote="$1"
file="$2"
[[ "$remote" =~ ^[A-Za-z0-9_-]+:[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*$ ]] || exit 2
[[ "$file" =~ ^backups/rec/[A-Za-z0-9_-]+\.dump$ && -f "$file" && -f "$file.sha256" && ! -L "$file" && ! -L "$file.sha256" ]] || exit 2
[[ "${GL_OFFSITE_REC_APPROVED:-}" == YES ]] || { echo "REC transfer requires explicit approval" >&2; exit 2; }
# A fresh process with a private config; no environment-based remote overrides.
if env | cut -d= -f1 | grep -Eq '^RCLONE_CONFIG_'; then echo "Remote overrides forbidden" >&2; exit 2; fi
config="$(rclone config file | tail -n 1)"
[[ -f "$config" && ! -L "$config" && "$(stat -c %a "$config")" == 600 ]] || exit 2
# Read only the remote type from the config, never print its contents.
name="${remote%%:*}"
type="$(rclone config show "$name" | awk -F= '$1 ~ /^[[:space:]]*type[[:space:]]*$/ {gsub(/[[:space:]]/,"",$2); print $2}')"
[[ "$type" == crypt ]] || { echo "Encrypted remote required" >&2; exit 2; }
bash scripts/verify-restore.sh "$file"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
base="${file##*/}"
rclone copyto --immutable "$file" "$remote/$base"
rclone copyto --immutable "$file.sha256" "$remote/$base.sha256"
rclone copyto "$remote/$base" "$tmp/$base"
rclone copyto "$remote/$base.sha256" "$tmp/$base.sha256"
cmp -s "$file" "$tmp/$base"
cmp -s "$file.sha256" "$tmp/$base.sha256"
bash scripts/verify-restore.sh "$tmp/$base"
echo "offsite_roundtrip_elapsed_seconds=$((SECONDS-started))"
echo "REC encrypted transfer and isolated restoration verified"
