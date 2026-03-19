#!/usr/bin/env bash
# OmniAgent UI — startup script (Linux/Mac/WSL/Git Bash)

set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo ""
echo " ============================================"
echo "  OMNIAGENT UI — STARTUP SEQUENCE"
echo " ============================================"
echo ""

echo "[1/3] Starting Mock Services on port 8000..."
cd OmniAgent
python -m uvicorn services:app --port 8000 &
SERVICES_PID=$!
sleep 2

echo "[2/3] Starting WebSocket API Bridge on port 8001..."
python -m uvicorn agent_api:app --port 8001 &
BRIDGE_PID=$!
sleep 2

echo "[3/3] Starting React Dev Server on port 5173..."
cd "$ROOT/ui"
npm run dev &
UI_PID=$!

echo ""
echo " ============================================"
echo "  All services started!"
echo "  Open: http://localhost:5173"
echo " ============================================"
echo ""
echo "  PIDs: services=$SERVICES_PID  bridge=$BRIDGE_PID  ui=$UI_PID"
echo "  Press Ctrl+C to stop all"

wait
