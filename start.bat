@echo off
REM ============================================================
REM  Canopee - lance le backend (Supabase) + le frontend
REM  Double-clique sur ce fichier pour tout demarrer.
REM ============================================================
title Canopee - lanceur

echo Demarrage de Canopee...
echo.

REM 1) Backend FastAPI (port 8000) - parle a Supabase
start "Canopee - Backend (8000)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python.exe -m uvicorn app.main:app --port 8000"

REM 2) Petite pause pour laisser le backend demarrer avant le frontend
timeout /t 4 /nobreak >nul

REM 3) Frontend Vite (port 5173)
start "Canopee - Frontend (5173)" cmd /k "cd /d "%~dp0web-app" && npm run dev"

echo.
echo Deux fenetres se sont ouvertes :
echo   - "Canopee - Backend (8000)"  : doit rester ouverte
echo   - "Canopee - Frontend (5173)" : attends la ligne "Local: http://localhost:5173/"
echo.
echo Ensuite, ouvre http://localhost:5173 dans ton navigateur et connecte-toi
echo   email    : mariama.kane@canopee.sn
echo   mot passe: Canopee2026!
echo.
echo Pour tout arreter : ferme les deux fenetres.
echo.
pause
