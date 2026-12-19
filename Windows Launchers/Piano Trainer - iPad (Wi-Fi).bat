@echo off
setlocal
for %%I in ("%~dp0..") do set "ROOT=%%~fI"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo Node.js is required to run this launcher.
  echo.
  echo Please install Node.js from:
  echo https://nodejs.org
  echo.
  pause
  exit /b 1
)

if /I "%~1"=="--console" goto run
start "Piano Trainer - iPad/Tablet (Wi-Fi)" /min "%ComSpec%" /d /c ""%~f0" --console"
exit /b %errorlevel%

:run
echo Piano Trainer - iPad/Tablet (Wi-Fi)
echo Hosts the Piano Trainer app on your LAN for iPad/tablet use.
echo Node.js is required for this launcher.
echo.
set "PIANO_TRAINER_APP_HOST=0.0.0.0"
node "%ROOT%\local-web-server.js" --open
if errorlevel 1 (
  pause
  exit /b 1
)
