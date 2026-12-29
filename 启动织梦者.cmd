@echo off
cd /d "%~dp0"
if not exist ".tmp" mkdir ".tmp"
set "TEMP=%CD%\.tmp"
set "TMP=%TEMP%"
if "%~1"=="--check" (node preview.mjs --check) else (node preview.mjs --open)
if errorlevel 1 pause
