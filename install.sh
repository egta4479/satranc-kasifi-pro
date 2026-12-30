#!/bin/sh
set -eu
root=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
if [ "$(id -u)" != 0 ]; then echo 'sudo bash install.sh ile çalıştırın.' >&2; exit 1; fi
for cmd in python3 docker openssl ip git; do
  command -v "$cmd" >/dev/null || { echo "Eksik bağımlılık: $cmd. Önce güvenilir sistem paketinden kurun." >&2; exit 1; }
done
exec python3 "$root/deploy/kasif-manager.py" install "$@"
