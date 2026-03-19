@echo off
echo.
echo  ============================================
echo   OMNIAGENT UI — STARTUP SEQUENCE
echo  ============================================
echo.

:: Check if we're in the right directory
if not exist "OmniAgent\services.py" (
  echo ERROR: Run this from the agenticAI root directory
  pause
  exit /b 1
)

echo [1/3] Starting Mock Services (port 8000)...
start "OmniAgent: Services" cmd /k "cd OmniAgent && python -m uvicorn services:app --port 8000"
timeout /t 2 /nobreak >nul

echo [2/3] Starting WebSocket API Bridge (port 8001)...
start "OmniAgent: API Bridge" cmd /k "cd OmniAgent && python -m uvicorn agent_api:app --port 8001"
timeout /t 3 /nobreak >nul

echo [3/3] Starting React UI (port 5173)...
start "OmniAgent: React UI" cmd /k "cd ui && npm run dev"
timeout /t 3 /nobreak >nul

echo.
echo  ============================================
echo   All services started!
echo   Open: http://localhost:5173
echo  ============================================
echo.
start "" "http://localhost:5173"
pause
