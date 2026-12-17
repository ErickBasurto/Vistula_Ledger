@echo off
setlocal EnableExtensions
cd /d "%~dp0"

title Vistula Ledger - Lanzador Autonomo
set "EXIT_CODE=0"
set "PID_FILE=%TEMP%\vistula_ledger_uvicorn.pid"
set "OLLAMA_PID_FILE=%TEMP%\vistula_ledger_ollama.pid"
set "UVICORN_OUT_LOG=%TEMP%\vistula_ledger_uvicorn_out.log"
set "UVICORN_ERR_LOG=%TEMP%\vistula_ledger_uvicorn_err.log"
set "OLLAMA_LOG=%TEMP%\vistula_ollama.log"
set "OLLAMA_OUT_LOG=%TEMP%\vistula_ollama_out.log"
set "PYTHON_EXE=%CD%\backend\.venv\Scripts\python.exe"
set "HAS_CURL=0"
where curl.exe >nul 2>&1 && set "HAS_CURL=1"

if not exist "%PYTHON_EXE%" (
    echo [ERROR] No se encontro el entorno virtual Python en "%PYTHON_EXE%".
    pause
    exit /b 1
)

if not exist "frontend\dist\index.html" (
    echo [1/5] Compilando frontend ^(frontend\dist\index.html no encontrado^)...
    call npm --prefix frontend run build
    if errorlevel 1 (
        echo [ERROR] Fallo la compilacion del frontend.
        pause
        exit /b 1
    )
) else (
    echo [1/5] Frontend compilado detectado.
)

set "OLLAMA_HOST=127.0.0.1:11434"
set "OLLAMA_NUM_PARALLEL=2"
set "OLLAMA_KEEP_ALIVE=15m"

echo [2/5] Verificando servicio Ollama en http://127.0.0.1:11434...
if exist "%OLLAMA_PID_FILE%" del /f /q "%OLLAMA_PID_FILE%" >nul 2>&1
call :probe_url "http://127.0.0.1:11434/api/tags" 2
if not errorlevel 1 (
    echo       Ollama ya esta escuchando en http://127.0.0.1:11434.
    goto :after_ollama
)

set "OLLAMA_CMD="
for /f "delims=" %%O in ('where ollama 2^>nul') do if not defined OLLAMA_CMD set "OLLAMA_CMD=%%O"
if not defined OLLAMA_CMD (
    for /f "delims=" %%O in ('where ollama.exe 2^>nul') do if not defined OLLAMA_CMD set "OLLAMA_CMD=%%O"
)
if not defined OLLAMA_CMD if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" set "OLLAMA_CMD=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"
if not defined OLLAMA_CMD if exist "%ProgramFiles%\Ollama\ollama.exe" set "OLLAMA_CMD=%ProgramFiles%\Ollama\ollama.exe"

if not defined OLLAMA_CMD (
    echo       [AVISO] No se encontro Ollama en el sistema; se continuara con respaldo determinista.
    goto :after_ollama
)

echo       Ollama no responde. Iniciando servicio desacoplado en segundo plano...
if exist "%OLLAMA_LOG%" del /f /q "%OLLAMA_LOG%" >nul 2>&1
if exist "%OLLAMA_OUT_LOG%" del /f /q "%OLLAMA_OUT_LOG%" >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Start-Process -FilePath $env:OLLAMA_CMD -ArgumentList @('serve') -WindowStyle Hidden -PassThru -RedirectStandardOutput $env:OLLAMA_OUT_LOG -RedirectStandardError $env:OLLAMA_LOG; if (-not $p -or -not $p.Id) { exit 1 }; Set-Content -Path $env:OLLAMA_PID_FILE -Value $p.Id -Encoding Ascii"
if errorlevel 1 (
    echo       [AVISO] No se pudo lanzar Ollama en segundo plano; se continuara con respaldo determinista.
    goto :after_ollama
)

set "OLLAMA_PID="
if exist "%OLLAMA_PID_FILE%" (
    for /f "usebackq delims=" %%P in ("%OLLAMA_PID_FILE%") do if not defined OLLAMA_PID set "OLLAMA_PID=%%P"
)

set /a OLLAMA_TRIES=0
:wait_ollama_loop
call :probe_url "http://127.0.0.1:11434/api/tags" 2
if not errorlevel 1 (
    echo       Ollama listo en http://127.0.0.1:11434.
    goto :after_ollama
)
if defined OLLAMA_PID (
    call :pid_alive "%OLLAMA_PID%"
    if errorlevel 1 (
        echo       [AVISO] El proceso de Ollama termino inesperadamente al iniciar.
        goto :ollama_timeout_log
    )
)
set /a OLLAMA_TRIES+=1
if %OLLAMA_TRIES% GEQ 48 (
    echo       [AVISO] Ollama tardo mas de lo esperado en inicializar GPU; la aplicacion continuara con sondeo automatico.
    goto :ollama_timeout_log
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Sleep -Milliseconds 500" >nul 2>&1
goto :wait_ollama_loop

:ollama_timeout_log
echo       --- Ultimas lineas de %OLLAMA_LOG% ---
if exist "%OLLAMA_LOG%" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -Path $env:OLLAMA_LOG -Tail 20 -ErrorAction SilentlyContinue"
)
if exist "%OLLAMA_OUT_LOG%" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -Path $env:OLLAMA_OUT_LOG -Tail 10 -ErrorAction SilentlyContinue"
)
echo       --------------------------------------

:after_ollama
echo [3/5] Iniciando servidor FastAPI en http://127.0.0.1:4173...
if exist "%PID_FILE%" del /f /q "%PID_FILE%" >nul 2>&1
if exist "%UVICORN_OUT_LOG%" del /f /q "%UVICORN_OUT_LOG%" >nul 2>&1
if exist "%UVICORN_ERR_LOG%" del /f /q "%UVICORN_ERR_LOG%" >nul 2>&1

powershell -NoProfile -ExecutionPolicy Bypass -Command "$wd = (Get-Location).Path; $py = Join-Path $wd 'backend\.venv\Scripts\python.exe'; $p = Start-Process -FilePath $py -ArgumentList @('-m','uvicorn','app.main:app','--host','127.0.0.1','--port','4173','--app-dir','backend') -WorkingDirectory $wd -WindowStyle Hidden -PassThru -RedirectStandardOutput $env:UVICORN_OUT_LOG -RedirectStandardError $env:UVICORN_ERR_LOG; if (-not $p -or -not $p.Id) { exit 1 }; Set-Content -Path $env:PID_FILE -Value $p.Id -Encoding Ascii"
if errorlevel 1 (
    echo [ERROR] No se pudo iniciar el servidor FastAPI.
    set "EXIT_CODE=1"
    goto :cleanup
)

echo [4/5] Esperando a que http://127.0.0.1:4173/api/health responda 200...
set "UVICORN_PID="
if exist "%PID_FILE%" (
    for /f "usebackq delims=" %%P in ("%PID_FILE%") do if not defined UVICORN_PID set "UVICORN_PID=%%P"
)

set /a HEALTH_TRIES=0
:wait_health_loop
call :probe_url "http://127.0.0.1:4173/api/health" 4
if not errorlevel 1 goto :open_browser

if defined UVICORN_PID (
    call :pid_alive "%UVICORN_PID%"
    if errorlevel 1 goto :backend_failed
)

set /a HEALTH_TRIES+=1
if %HEALTH_TRIES% GEQ 30 goto :backend_failed
ping -n 2 127.0.0.1 >nul 2>&1
goto :wait_health_loop

:backend_failed
echo [ERROR] El backend no respondio a tiempo en http://127.0.0.1:4173/api/health.
echo --- Ultimas lineas del registro de Uvicorn ---
if exist "%UVICORN_ERR_LOG%" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -Path $env:UVICORN_ERR_LOG -Tail 25 -ErrorAction SilentlyContinue"
)
if exist "%UVICORN_OUT_LOG%" (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Content -Path $env:UVICORN_OUT_LOG -Tail 15 -ErrorAction SilentlyContinue"
)
echo ----------------------------------------------
set "EXIT_CODE=1"
goto :cleanup

:open_browser
set "BROWSER="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER (
    for /f "delims=" %%B in ('where chrome.exe 2^>nul') do if not defined BROWSER set "BROWSER=%%B"
)
if not defined BROWSER (
    for /f "delims=" %%B in ('where msedge.exe 2^>nul') do if not defined BROWSER set "BROWSER=%%B"
)

if not defined BROWSER (
    echo [ERROR] No se encontro Google Chrome ni Microsoft Edge para abrir el modo aplicacion.
    set "EXIT_CODE=1"
    goto :cleanup
)

echo [5/5] Abriendo Vistula Ledger en ventana de aplicacion...
start /wait "" "%BROWSER%" --app=http://127.0.0.1:4173 --user-data-dir="%LOCALAPPDATA%\VistulaLedgerApp" --no-first-run --no-default-browser-check --window-size=1440,900

:cleanup
echo.
echo [LIMPIEZA] Descargando VRAM, ejecutando checkpoint WAL y cerrando procesos...
if "%HAS_CURL%"=="1" (
    curl.exe -fsS -X POST --max-time 6 "http://127.0.0.1:4173/api/system/shutdown" >nul 2>&1
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:4173/api/system/shutdown' -Method Post -TimeoutSec 6 | Out-Null } catch {}"
)
if exist "%PID_FILE%" (
    for /f "usebackq delims=" %%P in ("%PID_FILE%") do (
        if not "%%P"=="" taskkill /PID %%P /T /F >nul 2>&1
    )
    del /f /q "%PID_FILE%" >nul 2>&1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetTCPConnection -LocalPort 4173 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { $proc = Get-Process -Id $_ -ErrorAction SilentlyContinue; if ($proc -and $proc.ProcessName -match '^python') { taskkill /PID $_ /T /F 2>$null | Out-Null } }" >nul 2>&1
if exist "%OLLAMA_PID_FILE%" (
    for /f "usebackq delims=" %%P in ("%OLLAMA_PID_FILE%") do (
        if not "%%P"=="" taskkill /PID %%P /T /F >nul 2>&1
    )
    del /f /q "%OLLAMA_PID_FILE%" >nul 2>&1
)
taskkill /IM ollama.exe /F >nul 2>&1
taskkill /IM "ollama app.exe" /F >nul 2>&1
if exist "%UVICORN_OUT_LOG%" del /f /q "%UVICORN_OUT_LOG%" >nul 2>&1
if exist "%UVICORN_ERR_LOG%" del /f /q "%UVICORN_ERR_LOG%" >nul 2>&1
if exist "%OLLAMA_LOG%" del /f /q "%OLLAMA_LOG%" >nul 2>&1
if exist "%OLLAMA_OUT_LOG%" del /f /q "%OLLAMA_OUT_LOG%" >nul 2>&1
echo [LISTO] Vistula Ledger cerrado limpiamente.
if not "%EXIT_CODE%"=="0" pause
endlocal
exit /b %EXIT_CODE%

:probe_url
set "PROBE_TARGET=%~1"
set "PROBE_TIMEOUT=%~2"
if not "%HAS_CURL%"=="1" goto :probe_url_ps
curl.exe -fsS --max-time %PROBE_TIMEOUT% "%PROBE_TARGET%" >nul 2>&1
exit /b %errorlevel%

:probe_url_ps
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -Uri $env:PROBE_TARGET -UseBasicParsing -TimeoutSec ([int]$env:PROBE_TIMEOUT); if ($r.StatusCode -eq 200) { exit 0 } } catch {}; exit 1"
exit /b %errorlevel%

:pid_alive
set "CHECK_PID=%~1"
tasklist /FI "PID eq %CHECK_PID%" /FO CSV /NH 2>nul | findstr /R /C:",\"%CHECK_PID%\"," >nul 2>&1
exit /b %errorlevel%
