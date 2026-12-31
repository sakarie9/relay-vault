@echo off
setlocal
cd /d "%~dp0"
set "runtime=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"
if exist "%runtime%" (
  "%runtime%" preview.py
) else (
  python preview.py
)
if errorlevel 1 pause
