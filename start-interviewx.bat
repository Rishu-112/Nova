@echo off
rem Starts the InterviewX backend (port 8000) and frontend (port 5173), then opens the browser.
rem Close the two server windows to stop the app.
title InterviewX launcher
cd /d "%~dp0"

if not exist "backend\.venv\Scripts\python.exe" (
  echo Python environment not found. Run once:
  echo   cd backend ^&^& python -m venv .venv ^&^& .venv\Scripts\pip install -r requirements.txt
  pause
  exit /b 1
)
if not exist "frontend\node_modules" (
  echo Installing frontend packages (first run only)...
  pushd frontend && call npm install && popd
)

start "InterviewX API (port 8000)" /d "%~dp0backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --port 8000 --reload"
start "InterviewX web (port 5173)" /d "%~dp0frontend" cmd /k "npx vite --port 5173"

echo Waiting for the servers to start...
timeout /t 6 /nobreak >nul
start "" http://localhost:5173
