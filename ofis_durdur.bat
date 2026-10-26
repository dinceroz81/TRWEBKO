@echo off
rem TRWEBKO - ofis, oyun sunucusu ve istemciyi kapatir (portlar 3333, 8080, 5173 + office_manager)
powershell -NoProfile -ExecutionPolicy Bypass -Command "foreach($p in 3333,8080,5173){Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | ForEach-Object{Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue}}; Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object{$_.CommandLine -like '*office_manager.mjs*' -or $_.CommandLine -like '*agent-office.mjs*supervise*'} | ForEach-Object{Stop-Process -Id $_.ProcessId -Force}"
echo Durduruldu.
timeout /t 3 >nul
