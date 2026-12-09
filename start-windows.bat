@echo off
taskkill /F /IM node.exe >nul 2>&1
cd /d "%~dp0backend"
if not exist .env copy .env.example .env
call npm install
call node seed.js
start "Backend" cmd /k npm run dev
cd /d "%~dp0frontend"
call npm install
start "Frontend" cmd /k npm run dev
echo Open http://localhost:5173
