@echo off
setlocal

set "SCRIPT_DIR=%~dp0"
set "SEARCH_DIR=%SCRIPT_DIR%"
set "ROOT="

:find_root
if exist "%SEARCH_DIR%local-web-server.js" set "ROOT=%SEARCH_DIR%"
if exist "%SEARCH_DIR%helper\server.js" set "ROOT=%SEARCH_DIR%"
if defined ROOT goto root_found
for %%I in ("%SEARCH_DIR%..") do set "PARENT=%%~fI\"
if /I "%PARENT%"=="%SEARCH_DIR%" goto root_not_found
set "SEARCH_DIR=%PARENT%"
goto find_root

:root_not_found
echo.
echo Could not locate the Piano Trainer project root.
echo Please keep this launcher inside the project folder.
echo.
pause
exit /b 1

:root_found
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
start "Piano Trainer - Desktop" /min "%ComSpec%" /d /c ""%~f0" --console"
exit /b %errorlevel%

:run
echo Piano Trainer - This Computer
echo Starts the Piano Trainer app on this computer only.
echo Node.js is required for this launcher.
echo.
set "PIANO_TRAINER_APP_HOST=127.0.0.1"
node "%ROOT%local-web-server.js" --open
if errorlevel 1 (
  pause
  exit /b 1
)
