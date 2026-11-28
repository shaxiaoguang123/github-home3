#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .venv/bin/activate ]] || source .venv/bin/activate
if [[ ! -d frontend/dist ]]; then (cd frontend && npm ci && npm run build); fi
exec python -m uvicorn backend.main:app --host 127.0.0.1 --port "${PORT:-8000}"
