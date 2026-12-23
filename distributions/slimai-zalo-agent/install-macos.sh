#!/bin/bash
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
[[ "$(uname -s)" == Darwin ]] || { echo 'Dùng INSTALL.cmd trên Windows.' >&2; exit 1; }
node "$root/scripts/verify-package.mjs"
base="$HOME/.codex/skills"
mkdir -p "$base"
target="$base/slimai-zalo-agent"
if [[ "$root" != "$target" ]]; then
 stage="$(mktemp -d "$base/.slimai-stage.XXXXXX")"
 cp -R "$root/." "$stage/"
 node "$stage/scripts/verify-package.mjs"
 if [[ -e "$target" ]]; then mv "$target" "$base/slimai-zalo-agent-backup-$(date -u +%Y%m%d%H%M%S)-$$"; fi
 mv "$stage" "$target"
fi
"$target/scripts/onboarding-macos.sh"
