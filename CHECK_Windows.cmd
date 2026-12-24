@echo off
setlocal
cd /d "%~dp0"
set "MINIOS_CHECK_AUTO="
if /i "%~1"=="--auto" set "MINIOS_CHECK_AUTO=1"
set "PYTHONUTF8=1"
rem Use a working interpreter with Playwright; some hosts have a stale py launcher.
if not defined VIRTUAL_ENV goto try_local
set "LAB_PY=%VIRTUAL_ENV%\Scripts\python.exe"
if not exist "%LAB_PY%" goto try_local
"%LAB_PY%" -c "import playwright.sync_api" >nul 2>nul
if not errorlevel 1 goto run
:try_local
set "LAB_PY=%CD%\.venv\Scripts\python.exe"
if not exist "%LAB_PY%" goto try_path
"%LAB_PY%" -c "import playwright.sync_api" >nul 2>nul
if not errorlevel 1 goto run
:try_path
set "LAB_PY=python.exe"
python.exe -c "import playwright.sync_api" >nul 2>nul
if not errorlevel 1 goto run
py.exe -3 -c "import playwright.sync_api" >nul 2>nul
if errorlevel 1 goto missing
py.exe -3 acceptance\windows.py
set "RC=%ERRORLEVEL%"
goto finish
:run
"%LAB_PY%" acceptance\windows.py
set "RC=%ERRORLEVEL%"
goto finish
:missing
echo No working Windows Python with Playwright was found.
echo Activate your existing test environment or see docs\Host-Verification.md.
echo To start the app without testing, use START_MiniOS_Lab.cmd.
set "RC=2"
:finish
echo Acceptance exit code %RC%
if not defined MINIOS_CHECK_AUTO pause
exit /b %RC%
