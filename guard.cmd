@echo off
rem Ночной сторож двойным щелчком. То же самое, что npm run guard
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Сначала поставьте Node.js с сайта nodejs.org и запустите ещё раз.
  pause
  exit /b 1
)
node tools\guard.mjs %*
pause
