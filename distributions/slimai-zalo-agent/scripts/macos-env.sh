#!/bin/bash
# Sourced by macOS entry points.
SKILL_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export SLIMAI_ZALO_DATA="${SLIMAI_ZALO_DATA:-$HOME/Library/Application Support/SlimAI/ZaloAgent}"
