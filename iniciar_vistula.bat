@echo off
setlocal EnableExtensions
cd /d "%~dp0"

title Vistula Ledger - Lanzador Autonomo
set "EXIT_CODE=0"
set "PID_FILE=%TEMP%\vistula_ledger_uvicorn.pid"
set "PYTHON_EXE=%CD%\backend\.venv\Scripts\python.exe"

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

echo [2/5] Verificando servicio Ollama en el puerto 11434...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:11434/api/tags' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; exit 1"
if errorlevel 1 (
    set "OLLAMA_CMD="
    for /f "delims=" %%O in ('where ollama.exe 2^>nul') do if not defined OLLAMA_CMD set "OLLAMA_CMD=%%O"
    if not defined OLLAMA_CMD if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" set "OLLAMA_CMD=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"

    if defined OLLAMA_CMD (
        echo       Ollama no responde. Iniciando servicio en segundo plano...
        start "" /MIN "%OLLAMA_CMD%" serve
        powershell -NoProfile -ExecutionPolicy Bypass -Command "for ($i = 0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://localhost:11434/api/tags' -UseBasicParsing -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
        if errorlevel 1 (
            echo       [AVISO] Ollama tardo en responder; la aplicacion continuara con respaldo determinista si es necesario.
        ) else (
            echo       Ollama listo en http://localhost:11434.
        )
    ) else (
        echo       [AVISO] No se encontro Ollama en el sistema; se continuara con respaldo determinista.
    )
) else (
    echo       Ollama ya esta escuchando en el puerto 11434.
)

echo [3/5] Iniciando servidor FastAPI en http://127.0.0.1:4173...
if exist "%PID_FILE%" del /f /q "%PID_FILE%" >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "$wd = (Get-Location).Path; $py = Join-Path $wd 'backend\.venv\Scripts\python.exe'; $p = Start-Process -FilePath $py -ArgumentList @('-m','uvicorn','app.main:app','--host','127.0.0.1','--port','4173','--app-dir','backend') -WorkingDirectory $wd -WindowStyle Hidden -PassThru; if (-not $p -or -not $p.Id) { exit 1 }; Set-Content -Path $env:PID_FILE -Value $p.Id -Encoding Ascii"
if errorlevel 1 (
    echo [ERROR] No se pudo iniciar el servidor FastAPI.
    set "EXIT_CODE=1"
    goto :cleanup
)

echo [4/5] Esperando a que http://127.0.0.1:4173/api/health responda 200...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ok = $false; for ($i = 0; $i -lt 60; $i++) { try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:4173/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {}; Start-Sleep -Milliseconds 500 }; if ($ok) { exit 0 } else { exit 1 }"
if errorlevel 1 (
    echo [ERROR] El backend no respondio a tiempo en http://127.0.0.1:4173/api/health.
    set "EXIT_CODE=1"
    goto :cleanup
)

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
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:4173/api/system/shutdown' -Method Post -TimeoutSec 10 | Out-Null } catch {}"
if exist "%PID_FILE%" (
    for /f "usebackq delims=" %%P in ("%PID_FILE%") do (
        if not "%%P"=="" taskkill /PID %%P /T /F >nul 2>&1
    )
    del /f /q "%PID_FILE%" >nul 2>&1
)
taskkill /IM ollama.exe /F >nul 2>&1
taskkill /IM "ollama app.exe" /F >nul 2>&1
echo [LISTO] Vistula Ledger cerrado limpiamente.
endlocal
exit /b %EXIT_CODE%
