@echo off
setlocal
node "%~dp0..\tools\homr\setup.cjs"
set "RESULT=%ERRORLEVEL%"
pause
exit /b %RESULT%
