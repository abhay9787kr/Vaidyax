#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
echo "VaidyaX workspace root: $ROOT_DIR"
echo "Frontend: cd frontend && npm run dev"
echo "Backend:  cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000"
