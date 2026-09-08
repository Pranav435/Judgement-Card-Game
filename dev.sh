#!/usr/bin/env bash
# Development: Flask on one port, Vite with hot reload on another.
# The API port is resolved up front so Vite's proxy always points at it.
set -euo pipefail
cd "$(dirname "$0")"

[ -d .venv ] || { python3 -m venv .venv && ./.venv/bin/pip install -q -r backend/requirements-dev.txt; }
[ -d frontend/node_modules ] || (cd frontend && npm install)

API_PORT=$(cd backend && PORT="${PORT:-5001}" ../.venv/bin/python -c \
  "import os, app; print(app.find_port(int(os.environ['PORT'])))")
echo "→ API on http://localhost:${API_PORT}"

# STRICT_PORT pins the server to the port we just told Vite about: better a
# clear failure than a server quietly moving out from under the proxy.
PORT="$API_PORT" STRICT_PORT=1 ./.venv/bin/python backend/app.py &
API_PID=$!
trap 'kill $API_PID 2>/dev/null || true' EXIT INT TERM

cd frontend && VITE_API="http://localhost:${API_PORT}" npm run dev
