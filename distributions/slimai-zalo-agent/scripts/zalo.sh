#!/bin/bash
source "$(dirname "$0")/macos-runtime.sh"
exec node "$runtime/src/index.js" "$@"
