@echo off
setlocal
rem Daktilo: cift tikla, site tarayicida acilir. Pencereyi kapatinca sunucu durur.
cd /d "%~dp0"
title Daktilo
if not exist "node_modules\vite\package.json" (
  echo Ilk acilis: gerekli paketler kuruluyor...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto :fail
)
if not exist "dist\index.html" (
  echo Ilk acilis: site derleniyor...
  call npm run build
  if errorlevel 1 goto :fail
)
call "node_modules\.bin\vite.cmd" preview --port 4173 --strictPort --host 127.0.0.1 --open
goto :eof

:fail
echo.
echo Site acilamadi. Yukaridaki hatayi kontrol et.
pause
