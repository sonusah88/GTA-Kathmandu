@echo off
setlocal
cd /d "%~dp0"

echo ==================================================
echo   GTA Kathmandu - 1:1 PC Edition Launcher
echo ==================================================

if not exist "web_twin\node_modules\three\build\three.module.js" (
  echo Installing Three.js runtime dependency...
  pushd web_twin
  where npm >nul 2>nul
  if errorlevel 1 (
    echo ERROR: Node.js / npm is required on first launch to install Three.js.
    echo Download Node.js LTS from https://nodejs.org/ and re-run this file.
    popd
    pause
    exit /b 1
  )
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    popd
    pause
    exit /b 1
  )
  popd
)

where py >nul 2>nul
if not errorlevel 1 (
  py -3 web_twin\server.py --open --auto-port
  exit /b %errorlevel%
)

where python >nul 2>nul
if not errorlevel 1 (
  python web_twin\server.py --open --auto-port
  exit /b %errorlevel%
)

where node >nul 2>nul
if not errorlevel 1 (
  node web_twin\play_node.mjs --open
  exit /b %errorlevel%
)

echo ERROR: Neither Python 3 nor Node.js was found on PATH.
pause
exit /b 1
