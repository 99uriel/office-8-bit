@echo off
rem Elige la USB o carpeta donde se guarda la segunda copia de la oficina.
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (py -3 -B -m operativo.operativo_backup) else (python -B -m operativo.operativo_backup)
if errorlevel 1 pause
