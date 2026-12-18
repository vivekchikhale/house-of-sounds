@echo off
setlocal
cd /d "%~dp0"
echo House of Sounds local preview
echo.
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is required. Install it from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%a in ('node -p "process.versions.node"') do (
  set "NODE_MAJOR=%%a"
)
if %NODE_MAJOR% LSS 24 goto old_node
if not exist ".env" if exist ".env.example" copy /y ".env.example" ".env" >nul
if not exist "node_modules" (
  echo Installing project dependencies. This may take a few minutes...
  call npm ci
  if errorlevel 1 (
    echo.
    echo Dependency installation failed. Check your internet connection and Node.js installation.
    pause
    exit /b 1
  )
)
start "House of Sounds server" cmd /k "cd /d ""%~dp0"" && npm run dev -- --host 127.0.0.1 --port 8080 --strictPort"
where curl.exe >nul 2>nul
if errorlevel 1 (
  timeout /t 12 /nobreak >nul
  goto open_site
)
echo Waiting for House of Sounds to be ready...
for /l %%i in (1,1,30) do (
  curl.exe --silent --fail --max-time 1 http://127.0.0.1:8080 -o NUL >nul 2>nul
  if not errorlevel 1 goto open_site
  timeout /t 1 /nobreak >nul
)
echo The app did not respond. Check the House of Sounds server window for an error.
pause
exit /b 1
:open_site
where brave.exe >nul 2>nul
if not errorlevel 1 (
  start "" brave.exe http://127.0.0.1:8080
  exit /b 0
)
where chrome.exe >nul 2>nul
if not errorlevel 1 (
  start "" chrome.exe http://127.0.0.1:8080
  exit /b 0
)
start "" http://127.0.0.1:8080
exit /b 0
:old_node
echo Node.js 24 or newer is required. Install Node.js LTS from https://nodejs.org/ and reopen this file.
pause
exit /b 1

