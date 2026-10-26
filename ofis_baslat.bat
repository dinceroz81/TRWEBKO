@echo off
rem TRWEBKO - Ofis + Oyun Sunucusu + Istemci. Claude Code kapansa da calismaya devam eder.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\start_office.ps1" %*
timeout /t 5 >nul
