@echo off
setlocal
cd /d "%~dp0"
echo ============================================
echo   MiniOS Lab  ·  本地 Linux 实验
echo   首次运行会用 g++ 编译观测器与实时引擎
echo   启动成功后，请用浏览器打开窗口中显示的地址
echo ============================================

if not exist "start.sh" (
  echo.
  echo [错误] 当前文件夹里没有 start.sh。
  echo   请先把整个压缩包解压到同一个文件夹，
  echo   再双击解压出来的 START_MiniOS_Lab.cmd。
  echo   不要在压缩包窗口里直接双击运行。
  echo.
  pause
  exit /b 1
)

where wsl.exe >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 未检测到 WSL。
  echo   请在管理员 PowerShell 里运行:  wsl --install
  echo   完成安装并重启电脑后，再双击本脚本。
  echo.
  pause
  exit /b 1
)

wsl.exe --cd "%CD%" -- bash ./start.sh
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" (
  echo.
  echo 启动失败，请把上方报错发给开发者。
  echo 最常见原因是 Ubuntu 内缺少编译工具，可打开 Ubuntu 运行:
  echo   sudo apt update ^&^& sudo apt install -y build-essential python3 binutils procps util-linux
  echo 或确认已安装 WSL 并设置默认发行版:
  echo   wsl --install -d Ubuntu
)
echo.
pause
exit /b %RC%