@echo off
cd /d "%~dp0"
if not exist ".env" copy ".env.example" ".env" >nul
echo Starte Absatz-Monitoring...
docker compose up -d --build
timeout /t 3 >nul
start http://localhost:8090
