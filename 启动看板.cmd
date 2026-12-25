@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Node.js 20+ is required. & pause & exit /b 1)
if not defined WS_DASHBOARD_PORT set WS_DASHBOARD_PORT=4178
start "WS Dashboard" /min node server.mjs
powershell -NoProfile -Command "$u='http://127.0.0.1:%WS_DASHBOARD_PORT%'; foreach($i in 1..12){try{Invoke-WebRequest ($u+'/api/board') -UseBasicParsing -TimeoutSec 1 | Out-Null; Start-Process ($u+'/'); exit 0}catch{Start-Sleep -Milliseconds 350}}; Write-Host 'Dashboard did not start. Run npm start for details.'; exit 1"
if errorlevel 1 pause
