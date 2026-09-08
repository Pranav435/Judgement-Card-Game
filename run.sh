#!/usr/bin/env bash
# One command to play: builds the UI if needed, then serves everything.
# Starts on $PORT (default 5001), or the next free port if that one is taken.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d .venv ]; then
  echo "→ creating the Python environment"
  python3 -m venv .venv
  ./.venv/bin/pip install -q --upgrade pip
  ./.venv/bin/pip install -q -r backend/requirements-dev.txt
fi

if [ ! -f backend/static/index.html ] || [ "${REBUILD:-0}" = "1" ]; then
  echo "→ building the interface"
  (cd frontend && [ -d node_modules ] || npm install --silent)
  (cd frontend && npm run build --silent)
fi

# app.py picks the port and prints the address it settled on.
exec ./.venv/bin/python backend/app.py
