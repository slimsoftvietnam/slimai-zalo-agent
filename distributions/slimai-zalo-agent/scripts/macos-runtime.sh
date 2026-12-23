#!/bin/bash
set -euo pipefail
source "$(dirname "$0")/macos-env.sh"
config="$SLIMAI_ZALO_DATA/installation.json"
[[ -f "$config" ]] || { echo 'Chạy setup-macos.sh trước.' >&2; exit 1; }
runtime="$(node -e 'const fs=require("fs");process.stdout.write(JSON.parse(fs.readFileSync(process.argv[1],"utf8")).runtime)' "$config")"
export SLIMAI_ZALO_HOME="$SLIMAI_ZALO_DATA/auth"
export SLIMAI_ZALO_KEYCHAIN_HELPER="$runtime/keychain-helper"
unset SLIMAI_ZALO_CLIENT
