@echo off
title PDFAsAIChat - Servidor Local
set PORT=8000
set URL=http://localhost:%PORT%

cd /d "%~dp0"

echo ==========================================
echo   Iniciando PDFAsAIChat en %URL%
echo   Cierra esta ventana o presiona Ctrl+C para detener
echo ==========================================

where python >nul 2>&1
if %errorlevel%==0 (
    start "" "%URL%"
    python -m http.server %PORT%
    goto :end
)

where py >nul 2>&1
if %errorlevel%==0 (
    start "" "%URL%"
    py -m http.server %PORT%
    goto :end
)

where npx >nul 2>&1
if %errorlevel%==0 (
    start "" "%URL%"
    npx --yes serve -l %PORT% .
    goto :end
)

echo.
echo Error: No se encontro Python ni Node.js (npx).
echo Instala Python 3 desde python.org para ejecutar el servidor local.
pause

:end