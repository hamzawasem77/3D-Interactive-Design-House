@echo off
cd /d "%~dp0"
start "Home Architecture Server" cmd /k "set PORT=8765&& node server.js"
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:8765/
