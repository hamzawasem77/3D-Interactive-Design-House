@echo off
cd /d "%~dp0"
echo Starting local preview server at http://127.0.0.1:8085 ...
start "" "http://127.0.0.1:8085"
python -m http.server 8085 --bind 127.0.0.1
pause
