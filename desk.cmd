@echo off
rem Тазы прямо на рабочем столе, без окна. Свою таблицу CSV можно перетащить на этот файл
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Сначала поставьте Node.js с сайта nodejs.org и запустите ещё раз.
  pause
  exit /b 1
)
node "%~dp0tools\desk.mjs" %1
