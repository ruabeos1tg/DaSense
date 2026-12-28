@echo off
title DaSense
cd /d "%~dp0backend" 2>nul
if not exist "app.py" goto noextract
set "PY=.venv\Scripts\python.exe"
set "BASE="

rem Moi truong cu bi hong (vi du do chuyen thu muc) thi tao lai
if not exist ".venv" goto find
"%PY%" -c "import sys" >nul 2>nul
if errorlevel 1 rmdir /s /q ".venv"
if exist ".venv\installed_v2.txt" goto run
if exist "%PY%" goto libs

:find
echo [1/3] Tim Python phu hop (3.9 den 3.12)...
call :try py -3.11
call :try py -3.9
call :try py -3.10
call :try py -3.12
call :try python
call :try "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
call :try "%LOCALAPPDATA%\Programs\Python\Python39\python.exe"
if defined BASE goto venv

echo May chua co Python phu hop. Dang tu cai Python 3.11, vui long doi...
winget install -e --id Python.Python.3.11 --scope user --accept-package-agreements --accept-source-agreements
call :try "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
call :try py -3.11
if defined BASE goto venv
goto nopython

:venv
echo Dung: %BASE%
%BASE% -m venv .venv
if not exist "%PY%" goto failed

:libs
echo [2/3] Cai thu vien, lan dau co the mat vai phut...
"%PY%" -m pip install uv
if errorlevel 1 goto failed
"%PY%" -m uv pip install --python "%PY%" -r requirements.txt
if errorlevel 1 goto failed
echo ok> ".venv\installed_v2.txt"

:run
echo [3/3] Dang khoi dong. Trinh duyet se tu mo khi website san sang.
echo GIU NGUYEN cua so nay trong luc dung website.
start "" /min powershell -NoProfile -Command "for($i=0;$i -lt 150;$i++){try{$null=Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5000/api/health;Start-Process http://127.0.0.1:5000;break}catch{Start-Sleep 2}}"
"%PY%" app.py
echo.
echo Website da dung. Neu co loi, chup man hinh cua so nay.
pause
exit /b

:try
if defined BASE exit /b
%* -c "import sys; sys.exit(0 if sys.version_info[:2] in [(3,9),(3,10),(3,11),(3,12)] and sys.maxsize.bit_length() == 63 else 1)" >nul 2>nul
if errorlevel 1 exit /b
set BASE=%*
exit /b

:noextract
echo Khong thay file du an. Hay giai nen file zip truoc khi chay.
pause
exit /b 1

:nopython
echo.
echo Khong tu cai duoc Python. Hay vao python.org, tai Python 3.11.9 ban Windows installer 64-bit,
echo cai dat xong thi chay lai file nay.
pause
exit /b 1

:failed
echo.
echo CAI DAT BI LOI. Hay chup man hinh cua so nay.
pause
exit /b 1
