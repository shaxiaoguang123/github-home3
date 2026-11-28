#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ ! -f .venv/bin/activate ]] || source .venv/bin/activate
python -m ruff check backend migrations
python -m pytest -q
(cd frontend && npm run lint && npm test && npm run build)
python tests/browser.py
