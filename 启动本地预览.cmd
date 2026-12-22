@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist\index.html" (
  echo 第一次运行，正在构建游戏，请稍等…
  call npm run build
  if errorlevel 1 (
    echo 构建失败，请确认已经运行过 npm install。
    pause
    exit /b 1
  )
)
node serve.mjs --port 1226 --open
pause
