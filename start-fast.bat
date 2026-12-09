@echo off
taskkill /F /IM node.exe >nul 2>&1
cd /d "%~dp0backend"
if not exist .env copy .env.example .env
call npm install
call node seed.js
cd /d "%~dp0frontend"
call npm install
call npm run build
cd /d "%~dp0backend"
echo Open http://localhost:5000
npm start
