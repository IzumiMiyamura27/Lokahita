@echo off
title Lokahita AI Service (FastAPI)
echo Starting Lokahita Python AI Service on http://localhost:8100 ...
cd /d "%~dp0"
call .venv\Scripts\activate.bat
cd ai-service
python -m uvicorn main:app --host 0.0.0.0 --port 8100 --reload
pause
