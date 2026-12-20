#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if command -v python3 >/dev/null; then exec python3 scripts/setup.py; fi
if command -v py >/dev/null; then exec py -3 scripts/setup.py; fi
exec python scripts/setup.py
