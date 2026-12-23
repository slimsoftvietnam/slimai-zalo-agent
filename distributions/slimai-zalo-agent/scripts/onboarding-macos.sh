#!/bin/bash
set -euo pipefail
source "$(dirname "$0")/macos-env.sh"
if [[ ! -f "$SLIMAI_ZALO_DATA/installation.json" ]]; then
 "$SKILL_ROOT/scripts/setup-macos.sh"
fi
node "$SKILL_ROOT/scripts/doctor.mjs" --root "$SLIMAI_ZALO_DATA" --json
"$SKILL_ROOT/scripts/zalo.sh" --json status
echo 'Nếu loggedIn=false và chưa có phiên, chạy scripts/zalo.sh login --qr-url.'
