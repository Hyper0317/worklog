@echo off
chcp 65001 >nul
title WorkLog
cd /d "%~dp0web"

echo 正在检查生产构建...
if not exist ".next\BUILD_ID" (
  echo 首次启动，正在构建（约 30 秒，之后无需再构建）...
  set NEXT_TELEMETRY_DISABLED=1
  call npm run build
  if errorlevel 1 (
    echo 构建失败，请把本窗口信息发给开发者
    pause
    exit /b 1
  )
)

echo 启动 WorkLog...
start "" http://localhost:3101/login
set NEXT_TELEMETRY_DISABLED=1
call npx next start -p 3101
pause
