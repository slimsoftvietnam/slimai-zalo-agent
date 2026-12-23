#!/bin/bash
set -euo pipefail
source "$(dirname "$0")/macos-env.sh"
[[ "$(uname -s)" == Darwin ]] || { echo 'Chỉ dành cho macOS.' >&2; exit 1; }
node -e 'if (+process.versions.node.split(".")[0]<24) process.exit(1)' || { echo 'Cần Node.js 24 trở lên.' >&2; exit 1; }
command -v npm >/dev/null
command -v clang >/dev/null || { echo 'Cần Xcode Command Line Tools (xcode-select --install).' >&2; exit 1; }
node "$SKILL_ROOT/scripts/verify-package.mjs"
umask 077
case "$SLIMAI_ZALO_DATA" in /|"$HOME"|"$HOME/Library"|"$HOME/Documents") echo 'Chọn thư mục dữ liệu riêng của SlimAI.' >&2; exit 1 ;; esac
if [[ -d "$SLIMAI_ZALO_DATA" && ! -f "$SLIMAI_ZALO_DATA/installation.json" && ! -f "$SLIMAI_ZALO_DATA/.slimai-data-root" && -n "$(ls -A "$SLIMAI_ZALO_DATA")" ]]; then
 echo 'Thư mục dữ liệu không trống và chưa được xác định là SlimAI.' >&2; exit 1
fi
mkdir -p "$SLIMAI_ZALO_DATA"
[[ ! -L "$SLIMAI_ZALO_DATA" ]] || { echo 'DataRoot là liên kết, dừng.' >&2; exit 1; }
chmod 700 "$SLIMAI_ZALO_DATA"
touch "$SLIMAI_ZALO_DATA/.slimai-data-root"
if [[ -e "$SLIMAI_ZALO_DATA/dispatch.lock" || -e "$SLIMAI_ZALO_DATA/listener.lock" ]]; then
 echo 'Có khóa vận hành. Dừng đúng tiến trình trước khi cài.' >&2; exit 1
fi
mkdir "$SLIMAI_ZALO_DATA/maintenance.lock" || { echo 'Đang bảo trì.' >&2; exit 1; }
trap 'rmdir "$SLIMAI_ZALO_DATA/maintenance.lock"' EXIT
release="$SLIMAI_ZALO_DATA/releases/runtime-$(date -u +%Y%m%d%H%M%S)-$$"
mkdir -p "$release"
cp -R "$SKILL_ROOT/assets/cli/." "$release/"
clang "$SKILL_ROOT/assets/keychain.c" -framework Security -framework CoreFoundation -o "$release/keychain-helper"
(cd "$release" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
node "$release/src/index.js" --version
node - "$release" <<'NODE'
const fs=require('fs'),path=require('path');
const root=process.env.SLIMAI_ZALO_DATA,config=path.join(root,'installation.json');
if(fs.existsSync(config))fs.copyFileSync(config,config+'.previous');
fs.writeFileSync(config+'.new',JSON.stringify({node:process.execPath,runtime:process.argv[2],data:root,version:'1.5.0'}),{mode:0o600});
fs.renameSync(config+'.new',config);
NODE
echo 'Đã cài runtime macOS. Chạy onboarding-macos.sh để bắt đầu.'
