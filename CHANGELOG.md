# Registro de cambios (Changelog)

Todos los cambios notables de **Vistula Ledger** se documentan en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto se adhiere estrictamente a [Semantic Versioning (SemVer)](https://semver.org/lang/es/).

## [1.0.2] - 2026-12-16

### Corregido

- Corregida la expansión prematura de `%errorlevel%` dentro de un bloque `if (...)` en la subrutina `:probe_url` de `iniciar_vistula.bat`, que hacía devolver `0` aunque `curl.exe` fallara al sondear puertos cerrados (`11434` y `4173`), impidiendo el arranque real de `ollama serve` y abriendo Chrome antes de que Uvicorn escuchara.
- Reemplazada la comprobación de procesos vivos (`OLLAMA_PID` y `UVICORN_PID`) por una subrutina dedicada `:pid_alive` con coincidencia exacta por columna CSV (`,"<PID>",`) para eliminar falsos positivos por subcadenas en `findstr`.

### Mejorado

- Ampliada en `README.md` la guía práctica y técnica sobre instalación, configuración local sin cuenta, gestión de VRAM/modelos de Ollama, precauciones de uso durante la partida y diagnóstico paso a paso.

## [1.0.1] - 2026-12-16

### Corregido

- Lanzamiento desacoplado de `ollama serve` en `iniciar_vistula.bat` redirigiendo tanto `stdout` como `stderr` a archivos temporales (`%TEMP%\vistula_ollama_out.log` y `%TEMP%\vistula_ollama.log`) para evitar cierres por herencia de *handles*.
- Tolerancia en el paso `[2/5]` ante el retraso de inicialización de GPU (~5.6 s en RTX 3060) y el error HTTP `500` transitorio inicial de `/api/tags`, ampliando el sondeo hasta ~24 s y mostrando las últimas líneas del log si se agota el tiempo.
- Limpieza reforzada en `[LIMPIEZA]` cerrando el árbol completo del PID de Uvicorn, cualquier proceso `python` remanente en escucha en el puerto `4173`, el PID registrado de Ollama, `ollama.exe` y `"ollama app.exe"`.

### Mejorado

- Resolución de `ollama.exe` mediante `where ollama`, `where ollama.exe` y respaldos en `%LOCALAPPDATA%\Programs\Ollama` y `%ProgramFiles%\Ollama`, exportando `OLLAMA_HOST=127.0.0.1:11434`, `OLLAMA_NUM_PARALLEL=2` y `OLLAMA_KEEP_ALIVE=15m`.

## [1.0.0] - 2026-12-16

Hito de lanzamiento estable de **Vistula Ledger**.

### Añadido

- **Base fundacional y simulación multi-agente:**
  - Catálogo de **16 personajes** en **5 bloques doctrinales** (*Autoridad*, *Mercado*, *Intelectuales*, *Supervivencia* y *Caos Extra* con 4 figuras disruptivas), **7 distritos del Vístula** (`stocznia`, `rynek`, `ratusz`, `kamienice`, `cisne_negro`, `kosciol`, `poddasze`) y **4 escenarios** iniciales.
  - Motor determinista de resolución en **3 fases** con acotación de confianza dirigida en `[-100, +100]` (variación máxima `[-25, +25]` por turno), libro de deudas, secretos privados y coeficiente de Gini.
  - Memoria piramidal acotada (~700–900 tokens por agente) y estrategia de **triple capa JSON** con **Ollama** (`qwen2.5:7b` y `qwen3:8b`), semáforo adaptable según tamaño de modelo, desactivación de `think` en modelos `qwen3*` y streaming SSE progresivo.
  - Persistencia **SQLite WAL** con creación, edición, bifurcación (*fork*), comparación alineada de líneas temporales (`common_fork_turn`) y exportación a Markdown.
  - Lanzador autónomo `iniciar_vistula.bat` para Windows con compilación condicional, arranque y verificación de Ollama en `127.0.0.1:11434`, modo aplicación sin pestañas y cierre limpio con liberación de VRAM y *checkpoint* WAL.
- **Mesa de mando e interfaz interactiva:**
  - Mesa de mando a pantalla completa (`h-screen overflow-hidden`) con *drawers* exclusivos para **Inspector** (`I`), **Decretos *Ukaz*** (`U`), **Crónica** (`C`) y **Archivo y Bifurcaciones** (`R`).
  - **Tutorial guiado interactivo de 9 pasos** integrado en la interfaz.
  - **Censo Rápido (`P`)** para consulta inmediata del estado de los agentes activos y **Boletín del Vístula** con resumen editorial de cada turno.
- **Suite Web Audio y música procedural:**
  - Motor de audio con compresor maestro y efectos de sonido sintetizados.
  - Dos piezas clásicas originales: *Nocturno de Cámara* en Re menor y *Barcarola de Medianoche* en Mi menor 6/8.
  - **Ciclo Clásico** automático con *crossfade* de ~5 segundos entre piezas clásicas, además de *Crónica de 8-Bits*, *Archivo de Medianoche* y menú dedicado de control de sonido.
- **Inmersión visual y versionado único:**
  - **Burbujas flotantes de acción** sobre el Mapa Táctico del Vístula y vistas previas (*hover cards*) tanto en el mapa como en el grafo social.
  - Navegación directa entre personajes mediante teclas `←` y `→` dentro del Inspector.
  - Sistema único de versionado centralizado en `VERSION` conectado con FastAPI (`/api/health`), `frontend/package.json`, modal de Novedades en la interfaz y `scripts/smoke_test.py`.

### Mejorado

- Mapa Táctico de los 7 distritos y grafo social asimétrico con diseño de alto contraste para lectura simultánea de nodos, enlaces de confianza y desplazamientos.
- Tarjetas de selección de los 4 escenarios mostradas al completo sin recorte de texto ni desplazamiento truncado.
- Flujo de cierre en `iniciar_vistula.bat` y `POST /api/system/shutdown` para descargar modelos en Ollama y detener procesos de fondo sin dejar residuos.

### Corregido

- Sincronización unificada de versión entre `VERSION`, `FastAPI` (`app.version` y `GET /api/health`), `frontend/package.json` y verificación automatizada en `scripts/smoke_test.py`.
- Prevención de solapamiento de paneles mediante apertura exclusiva de *drawers* sobre la mesa de mando `h-screen overflow-hidden`.
