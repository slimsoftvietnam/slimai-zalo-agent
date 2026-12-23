#!/bin/bash
set -euo pipefail
source "$(dirname "$0")/macos-env.sh"
case "${1:-}" in
 doctor|diagnostics|report|reconcile|troubleshoot) ;;
 campaign|monitor|friends|bulletin|history) source "$SKILL_ROOT/scripts/macos-runtime.sh" ;;
 *) echo 'Dùng run.sh doctor|campaign|monitor|friends|bulletin|history|report|diagnostics|reconcile|troubleshoot ...' >&2; exit 1 ;;
esac
name="$1";shift
if [[ "$name" == doctor ]]; then exec node "$SKILL_ROOT/scripts/$name.mjs" --root "$SLIMAI_ZALO_DATA" "$@"; fi
exec node "$SKILL_ROOT/scripts/$name.mjs" "$@"
