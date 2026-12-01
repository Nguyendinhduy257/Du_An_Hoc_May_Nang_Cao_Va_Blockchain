@echo off
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
python MaNguon\BlockChain\start_project.py
if errorlevel 1 (
    echo.
    echo Khoi dong that bai. Xem nhan [STOP:...] va [SAN:...] o phia tren.
    pause
)
