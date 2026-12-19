@echo off
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" goto launch
where py >nul 2>nul
if errorlevel 1 (python -m venv .venv) else (py -3 -m venv .venv)
if errorlevel 1 goto fail
:launch
".venv\Scripts\python.exe" -c "import yt_dlp,imageio_ffmpeg" 2>nul
if errorlevel 1 ".venv\Scripts\python.exe" -m pip install "yt-dlp[default]" imageio-ffmpeg
if errorlevel 1 goto fail
".venv\Scripts\python.exe" local.py
exit /b
:fail
echo Install Python 3.12 from python.org, check your internet connection and retry.
pause
