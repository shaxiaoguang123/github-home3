#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .venv/bin/activate ]] || source .venv/bin/activate
python -m uvicorn backend.main:app --reload --port "${PORT:-8000}" &
backend_pid=$!
trap 'kill "$backend_pid" 2>/dev/null || true' EXIT
(cd frontend && npm run dev -- --port "${FRONTEND_PORT:-5173}")
