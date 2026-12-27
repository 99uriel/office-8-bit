@echo off
rem Elige la USB o carpeta donde se guarda la segunda copia de la oficina.
cd /d "%~dp0"
rem Primero «py»: en Windows 11 «python» puede ser solo el atajo vacío de la Microsoft Store.
where py >nul 2>nul
if errorlevel 1 (python -B -m operativo.operativo_backup) else (py -3 -B -m operativo.operativo_backup)
if errorlevel 1 pause
