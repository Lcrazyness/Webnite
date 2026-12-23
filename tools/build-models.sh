#!/bin/sh
# Rebuild every salvager model. Set PYTHON to an interpreter that has bpy installed.
set -e
cd "$(dirname "$0")/.."
"${PYTHON:-python3}" tools/blender/build_salvagers.py "$@" | grep -E 'BUILT|Error|error' || true
node tools/compress-models.mjs
