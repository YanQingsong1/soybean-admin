@echo off
echo ========================================
echo   SoybeanAdmin Launcher
echo ========================================
echo.

cd /d "%~dp0"

echo [1/2] Starting backend...
start "SoybeanAdmin Backend" /d "%~dp0backend" cmd /k "pnpm start:dev"

echo [2/2] Starting frontend...
start "SoybeanAdmin Frontend" /d "%~dp0frontend" cmd /k "pnpm dev"

echo.
echo Services are starting in new windows...
echo Press any key to close this window (services will keep running)
pause >nul
