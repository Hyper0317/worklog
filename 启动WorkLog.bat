@echo off
chcp 65001 >nul

powershell.exe -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:3101/login' -UseBasicParsing -TimeoutSec 2; exit $(if ($r.StatusCode -eq 200) { 0 } else { 1 }) } catch { exit 1 }"
if errorlevel 1 (
  schtasks.exe /Run /TN "WorkLog Server" >nul 2>&1
  for /L %%i in (1,1,60) do (
    timeout.exe /t 1 /nobreak >nul
    powershell.exe -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:3101/login' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
    if not errorlevel 1 goto ready
  )
)

:ready
start "" "http://localhost:3101/login"
