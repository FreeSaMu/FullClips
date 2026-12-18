@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================================
echo   Instalador de FullClips (Aplicacion de Escritorio)
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [1/5] Instalando Node.js LTS...
  winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
)

if not exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
  py -3.12 --version >nul 2>nul
  if errorlevel 1 (
    python --version 2>nul | findstr /R "3\.1[123]\." >nul
    if errorlevel 1 (
      echo [2/5] Instalando Python 3.12...
      winget install Python.Python.3.12 --accept-package-agreements --accept-source-agreements
    )
  )
)

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo [3/5] Instalando FFmpeg...
  winget install Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
)

for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "(@([Environment]::GetEnvironmentVariable('Path','Machine'),[Environment]::GetEnvironmentVariable('Path','User')) -join ';')"`) do set "PATH=%%P"

echo [4/5] Instalando dependencias, entorno Python y compilando interfaz...
call npm install
if errorlevel 1 goto :fail
call npm run setup
if errorlevel 1 goto :fail
call npm run setup:faces
if errorlevel 1 echo Aviso: no se pudieron instalar las herramientas de rostro (opcionales).
call npm run build
if errorlevel 1 goto :fail

echo [5/5] Creando icono y acceso directo en el Escritorio...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\create-shortcut.ps1"
if errorlevel 1 goto :fail

echo.
echo Listo. Ya puedes abrir "FullClips" desde el Escritorio o haciendo doble clic en "Abrir FullClips.vbs".
pause
exit /b 0

:fail
echo.
echo Ocurrio un problema durante la instalacion. Revisa los mensajes anteriores.
pause
exit /b 1
