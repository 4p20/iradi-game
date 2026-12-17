@echo off
title IRADI - Server & Public HTTPS Tunnel
cd /d "%~dp0"

echo [IRADI] Checking production build...
if not exist "server\dist\index.js" (
  call npm run build
)

echo [IRADI] Starting Node server on port 3000...
start "IRADI Server" cmd /k "node server\dist\index.js"

timeout /t 2 /nobreak >nul

echo [IRADI] Opening public HTTPS link (localhost.run)...
ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:127.0.0.1:3000 nokey@localhost.run
pause
