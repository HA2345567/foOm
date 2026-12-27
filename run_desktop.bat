@echo off
title foOm Desktop Screen Recorder
cd /d "d:\Documents\foOm"
echo ========================================================
echo   Starting foOm Desktop Screen Recorder (tauri dev)...
echo ========================================================
set PATH=C:\Users\Harsh\AppData\Roaming\npm\node_modules\bun\bin;%USERPROFILE%\.cargo\bin;%PATH%
bun run dev:tauri
echo.
echo Process exited with code %ERRORLEVEL%.
pause
