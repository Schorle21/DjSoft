#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "==> Installing backend dependencies..."
cd "$ROOT/backend"
pip3 install -r requirements.txt -q --break-system-packages 2>/dev/null || pip install -r requirements.txt -q

echo "==> Starting backend on http://localhost:8000"
python3 main.py &
BACKEND_PID=$!

echo "==> Installing frontend dependencies..."
cd "$ROOT/frontend"
npm install --silent

echo "==> Starting frontend on http://localhost:5173"
npm run dev &
FRONTEND_PID=$!

echo ""
echo "  DJSoft is running!"
echo "  Open: http://localhost:5173"
echo ""
echo "  Press Ctrl+C to stop."

cleanup() {
  echo ""
  echo "Stopping..."
  kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
  wait 2>/dev/null
  echo "Done."
}
trap cleanup INT TERM

wait
