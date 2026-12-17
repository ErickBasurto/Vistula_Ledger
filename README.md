# Vistula Ledger · `v1.0.1`

Simulador autónomo de economía de escasez, teoría de juegos multi-agente y narrativa histórica emergente a orillas del río Vístula.

---

## Apartado 1 — Guía Amigable y Manual de Uso

### 🧭 ¿Qué es Vistula Ledger?

**Vistula Ledger** es un laboratorio interactivo de decisiones humanas bajo presión económica y social. En una ciudad portuaria polaca azotada por la inflación del pan y la escasez de raciones, seleccionas entre **4 y 8 personajes activos** de un elenco de **16 figuras** con doctrinas éticas opuestas, secretos ocultos y sesgos psicológicos propios.

Cada personaje está impulsado por un modelo de lenguaje local (**Ollama** con `qwen2.5:7b` o `qwen3:8b` detectados en `127.0.0.1:11434`) o por un motor de respaldo determinista si trabajas sin conexión. Turno a turno, los agentes observan los precios, sus raciones, sus deudas y su nivel de confianza mutua para decidir si **trabajar, comerciar, prestar, compartir, robar, delatar, observar o predicar/agitar**. Tú actúas como cronista y autoridad: puedes emitir decretos **Ukaz**, bifurcar la historia en líneas temporales paralelas y comparar cómo un pequeño cambio altera el destino de la ciudad.

---

### 🚀 Inicio rápido con un doble clic (`iniciar_vistula.bat`)

No necesitas abrir consolas manualmente para usar la aplicación en Windows:

1. Haz doble clic en `iniciar_vistula.bat` desde cualquier carpeta (incluso si la ruta contiene espacios).
2. El lanzador verifica automáticamente:
   - Si falta el compilado del frontend (`frontend\dist\index.html`), ejecuta `npm --prefix frontend run build`.
   - Comprueba si **Ollama** está escuchando en `http://127.0.0.1:11434/api/tags` (con detección real de modelos disponibles como `qwen2.5:7b` y `qwen3:8b`); si no responde, inicia `ollama serve` en segundo plano.
   - Levanta el servidor FastAPI (`uvicorn`) de forma oculta en `http://127.0.0.1:4173`.
   - Espera a que `/api/health` responda `200 OK` y abre **Google Chrome** (o **Microsoft Edge** como respaldo) en modo aplicación limpia (`--app=http://127.0.0.1:4173`, sin barra de direcciones ni pestañas).

#### 🧹 Cierre total y liberación de VRAM

Cuando termines tu sesión, puedes cerrar la ventana usando el botón **«Cerrar aplicación»** dentro de la interfaz o haciendo clic en la **`X` nativa** de la ventana. En cuanto la ventana se cierra, el lanzador ejecuta una limpieza integral:

1. Envía `POST /api/system/shutdown` al backend para descargar los modelos activos de la memoria de video (**VRAM**) y ejecutar un *checkpoint* del modo **WAL** de SQLite.
2. Detiene el proceso exacto de `uvicorn` usando el PID registrado en `%TEMP%\vistula_ledger_uvicorn.pid`.
3. Finaliza `ollama.exe` y `ollama app.exe` y limpia los archivos temporales para garantizar **cero procesos residuales en segundo plano** y la liberación total de tu GPU.

---

### 🎭 Elenco de 16 personajes, Bloque 5 «Caos Extra» y 4 escenarios

El catálogo reúne **16 personajes** distribuidos en **5 bloques doctrinales** y **4 escenarios iniciales** cuyas tarjetas de selección se muestran al completo sin recorte:

- 🏛️ **Autoridad** (`autoridad`): guardianes del orden institucional, la recaudación y la disciplina cívica.
- ⚖️ **Mercado** (`mercado`): comerciantes, prestamistas y operadores económicos guiados por la ganancia, el crédito y el cálculo de riesgo.
- 📜 **Intelectuales** (`intelectuales`): cronistas, observadores y pensadores que buscan patrones, verdades incómodas o reformas morales.
- 🥖 **Supervivencia** (`supervivencia`): trabajadores y habitantes sometidos al límite de la escasez que priorizan raciones, solidaridad vecinal o subsistencia directa.
- 🔥 **Caos Extra** (`caos`): un bloque especial con **4 figuras disruptivas** diseñadas para romper equilibrios estables mediante agitación, delación estratégica, especulación extrema o sabotaje moral.

> 💡 **Cómo usar el interruptor «Caos Extra»:** Al configurar una nueva línea temporal, activa el interruptor **«Caos Extra»** para desbloquear e incorporar al elenco seleccionable a las 4 figuras disruptivas del Bloque 5 (`is_chaos: true`). Con el interruptor apagado, la simulación se mantiene dentro de los 4 bloques clásicos para experimentos más ordenados.

---

### 🖥️ Inmersión en la mesa de mando (`v1.0.0`)

La mesa de mando opera a pantalla completa (`h-screen overflow-hidden`) con paneles sincronizados, *drawers* exclusivos y navegación por teclado:

- **🗺️ Mapa Táctico de los 7 distritos del Vístula:** Ilustraciones arquitectónicas de alto contraste para **Stocznia** (`stocznia`), **Rynek** (`rynek`), **Ratusz** (`ratusz`), **Kamienice** (`kamienice`), **Cisne Negro** (`cisne_negro`), **Kościół** (`kosciol`) y **Poddasze** (`poddasze`), con **burbujas flotantes de acción** sobre los personajes durante cada turno y **vistas previas (*hover cards*)** al pasar el cursor.
- **🕸️ Grafo social asimétrico:** Representa la matriz de confianza dirigida entre personajes (`[-100, +100]`) con **vistas previas (*hover cards*)** detalladas y flechas de alto contraste cuya variación está acotada a `[-25, +25]` por turno.
- **📋 Censo Rápido (`P`):** Abre una vista condensada del estado material, moral, sospecha y ubicación de todos los agentes activos.
- **📰 Boletín del Vístula:** Síntesis editorial inmediata de los acontecimientos clave, precios y tensiones tras resolver cada turno.
- **🔎 Inspector (`I` con `←` / `→`):** Expediente individual del personaje seleccionado (doctrina, biografía, citas, secreto privado, relaciones y deudas), navegable con las teclas **`←`** y **`→`**.
- **⚡ Decretos *Ukaz* (`U`):** Promulgación de decretos de autoridad (`escasez`, `impuesto`, `rumor`, `amnistia`, `racion_extra`) con intensidad `1` a `3` y objetivo opcional.
- **📡 Crónica (`C`):** Bitácora en vivo por SSE (`agent_thinking`, `agent_decision`, `turn_resolved`) y registro histórico de monólogos y resoluciones.
- **🗄️ Archivo y Bifurcaciones (`R`):** Selector de partidas guardadas en SQLite, creación de ramas paralelas (`forked_from_turn`), comparador gráfico alineado y exportación a Markdown (`.md`).
- **🎓 Tutorial guiado de 9 pasos:** Recorrido interactivo paso a paso por el mapa, el grafo, los *drawers*, los decretos *Ukaz* y las bifurcaciones, reactivable desde la barra superior.

---

### 🎵 Suite de audio y música procedural (Web Audio)

El motor de sonido integrado funciona de forma completamente local mediante **Web Audio API**, protegido por un **compresor maestro** para equilibrar volúmenes y transiciones:

- **🔊 Más de 12 efectos de sonido sintetizados:** retroalimentación táctil para turnos, acciones económicas, robos, delaciones, decretos *Ukaz*, bifurcaciones y alertas de interfaz.
- **🎼 5 estilos musicales seleccionables desde el menú de sonido:**
  - **Ciclo Clásico:** rotación automática entre *Nocturno de Cámara* y *Barcarola de Medianoche* con *crossfade* suave de ~5 segundos.
  - **Nocturno de Cámara:** composición procedural en Re menor de cámara.
  - **Barcarola de Medianoche:** composición procedural en Mi menor en compás 6/8.
  - **Crónica de 8-Bits:** arreglo *chiptune* melódico de época retro.
  - **Archivo de Medianoche:** textura ambiental nocturna pensada para lectura prolongada de crónicas.

---

### 🏷️ Versionado único y Novedades (`v1.0.1`)

- **Fuente única de verdad:** El archivo [`VERSION`](VERSION) en la raíz fija `1.0.1` y alimenta simultáneamente a FastAPI (`GET /api/health` → `version`), `frontend/package.json`, el modal **Novedades** dentro de la interfaz (etiqueta `Vistula Ledger · v1.0.1`) y las aserciones de `scripts/smoke_test.py`.
- **Política SemVer y registro:** Consulta [`CHANGELOG.md`](CHANGELOG.md) para el historial de cambios y [`AGENTS.md`](AGENTS.md) para las reglas obligatorias de versionado (`PATCH`, `MINOR`, `MAJOR`).
- **Resumen de versiones:**
  - **`v1.0.1` (2026-12-16):** Corrección del lanzamiento desacoplado de `ollama serve` en `iniciar_vistula.bat` (redirección completa de `stdout`/`stderr`, espera tolerante a la inicialización de GPU y al HTTP `500` inicial transitorio, y limpieza exhaustiva del árbol de procesos Python/Uvicorn y Ollama al cerrar).
  - **`v1.0.0` (2026-12-16):** Lanzamiento estable con mesa de mando a pantalla completa, tutorial de 9 pasos, burbujas flotantes y *hover cards* en mapa/grafo, Censo Rápido (`P`), Boletín del Vístula, navegación `←`/`→` en Inspector (`I`), suite Web Audio con Ciclo Clásico y versionado único en `VERSION`.

---

## Apartado 2 — Documentación Técnica Profunda

### 📉 Modelo económico y de escasez

Cada turno opera sobre un `WorldState` determinista que modela una economía cerrada bajo estrés de suministro:

| Variable / Métrica | Campo en esquema | Dinámica principal |
| :--- | :--- | :--- |
| **Precio del pan** | `bread_price` | Responde a la relación entre `food_reserve`, demanda de consumo, acciones comerciales y decretos *Ukaz* (`escasez`, `racion_extra`). |
| **Reserva de alimentos** | `food_reserve` | Disminuye con el consumo por turno y aumenta parcialmente con el trabajo productivo (`work_yield`) y medidas de abastecimiento. |
| **Liquidez y raciones** | `zlotys`, `rations` | Cada agente gestiona su liquidez en *zlotys* y sus raciones disponibles; la falta de raciones penaliza la moral y eleva la propensión al riesgo. |
| **Libro de deudas** | `debts` (`DebtRecord`) | Los préstamos (`prestar`) crean registros con `creditor_id`, `debtor_id`, `amount`, `created_turn` y `due_turn`. El pago fortalece la confianza; el impago (`defaulted`) dispara penalizaciones de confianza y sospecha. |
| **Tensión y moral** | `city_tension`, `morale`, `suspicion` | La criminalidad (`robar`), las delaciones (`delatar`), la agitación (`predicar_agitar`) y la inflación elevan `city_tension`, afectando las decisiones futuras. |
| **Desigualdad (Gini)** | `gini_wealth` | Calcula en cada `TurnMetrics` el coeficiente de Gini sobre la riqueza de los agentes activos para cuantificar la concentración económica. |

El motor de resolución de **3 fases** garantiza **determinismo estricto por semilla** (`seed`): con una misma semilla, escenario inicial y secuencia de decisiones/decretos, el estado inicial, los secretos asignados, los precios, las reservas, las métricas y la matriz de confianza evolucionan de forma idéntica. La matriz de confianza dirigida (`trust_matrix`) está acotada globalmente a `[-100, +100]` y cada variación por turno está limitada al intervalo `[-25, +25]`.

---

### ♟️ Teoría de juegos aplicada a las doctrinas éticas

Vistula Ledger modela un **juego bayesiano iterado de información asimétrica** con pagos mixtos (supervivencia material, reputación, secreto privado y cohesión grupal):

- **Información privada (`secret`, `secret_revealed`):** Cada agente recibe un secreto asignado desde su `secret_pool` (mínimo 3 variantes por personaje). Los secretos crean vulnerabilidad frente a acciones de observación y delación (`observar` / `delatar`).
- **Estrategias cooperativas vs. predatorias:**
  - `trabajar` y `comerciar` sostienen el flujo económico (juegos de suma positiva moderada).
  - `prestar` y `compartir` construyen capital social y confianza recíproca, pero exponen al agente al riesgo de impago o traición.
  - `robar` y `delatar` representan deserción táctica en dilemas del prisionero repetidos: ofrecen ganancia rápida o exposición del rival a costa de `suspicion`, `city_tension` y deterioro severo de confianza.
  - `observar` recopila inteligencia sobre secretos y movimientos sin comprometer recursos.
  - `predicar_agitar` altera la moral colectiva y la tensión urbana según la doctrina del orador.
- **Las 4 figuras disruptivas del Bloque 5 (`caos`):** A diferencia de los bloques clásicos (cuyos parámetros `altruism_bias`, `risk_tolerance` y `vigilance` favorecen equilibrios reconocibles de orden, mercado, análisis o subsistencia), los 4 personajes del Bloque 5 introducen **asimetrías extremas** de riesgo, agitación o arbitrariedad estratégica, actuando como perturbadores que impiden que los demás agentes converjan en equilibrios cooperativos estáticos.

---

### ⚡ Arquitectura asíncrona FastAPI + Ollama

El backend (`backend/app`) combina **FastAPI**, **httpx** asíncrono y **Pydantic v2** para orquestar la deliberación concurrente de agentes contra Ollama en `127.0.0.1:11434`:

1. **JSON Schema dinámico en `format`:** Antes de invocar a Ollama, se construye un JSON Schema específico para el turno actual usando `Enum` dinámicos derivados de los personajes activos (`target_id`) y los 7 distritos (`target_district`), además de los 8 valores válidos de `ActionType` (`action_type`), límites numéricos de `amount` (`0..20`) y longitudes de `monologue` y `reasoning_tag`.
2. **Estrategia de triple capa JSON en `OllamaClient`:**
   - **Capa 1 (Schema estricto):** Petición a `/api/chat` con `format` como JSON Schema estricto y validación directa contra `TurnDecision`.
   - **Capa 2 (Reparación / JSON relajado):** Si la respuesta viene malformada, envuelta en texto/markdown o falla la validación semántica, se intenta extracción/reparación de JSON y un segundo intento de formato estructurado.
   - **Capa 3 (Fallback determinista):** Si Ollama está caído, excede el tiempo límite o persiste en JSON inválido tras las dos primeras capas, el sistema nunca lanza una excepción no controlada: genera una `TurnDecision` determinista coherente con la doctrina, el estado económico y los sesgos del personaje, marcando `fallback_used=True` y registrando `error_note`.
3. **Streaming SSE progresivo:** El endpoint `POST /api/timelines/{timeline_id}/turn/stream` emite eventos Server-Sent Events tipados (`turn_start`, `agent_thinking`, `agent_decision`, `turn_resolved`, `turn_error`) para actualizar la interfaz en tiempo real conforme responde cada agente.
4. **Control de concurrencia (`Semaphore` adaptable):** El cliente detecta el tamaño de parámetros de los modelos reales instalados en `127.0.0.1:11434` (`OllamaModelInfo.is_heavy`); utiliza concurrencia de **2 agentes simultáneos** para modelos ligeros (`< 12B`, como `qwen2.5:7b` y `qwen3:8b`) y reduce automáticamente el semáforo a **1 petición concurrente** para modelos pesados (`>= 12B`) para evitar saturación de VRAM.
5. **Desactivación de `think` en modelos `qwen3*`:** Cuando el identificador del modelo comienza por `qwen3`, se envía explícitamente la opción para desactivar la cadena de pensamiento extendida (`think: false`), reduciendo latencia por turno y evitando que bloques `<think>` contaminen la salida JSON estructurada.
6. **Memoria piramidal (~700–900 tokens por agente):** El prompt de cada agente se compacta en capas jerárquicas (núcleo doctrinal invariante + estado cuantitativo propio + relaciones de confianza inmediatas + decretos activos + resumen del último turno e hitos/frases de apertura recientes para evitar repeticiones).
7. **Salud y versionado único:** `app.main:APP_VERSION` y `GET /api/health` (`HealthResponse.version`) consumen directamente `read_app_version()` desde `VERSION`.

---

### 🗄️ Esquema SQLite WAL y bifurcaciones

La persistencia local usa **SQLite** mediante `aiosqlite` en modo **Write-Ahead Logging (`PRAGMA journal_mode=WAL`)**:

- **Ruta configurable:** Lee la variable de entorno `VISTULA_DB_PATH` (por defecto `backend/app/db/vistula.db`).
- **Estructura relacional:**
  - `timelines`: almacena `id`, `title`, `parent_timeline_id`, `forked_from_turn`, `seed`, `model_name`, `chaos_enabled`, `active_character_ids`, `latest_turn`, `created_at` y `updated_at`.
  - `turns`: indexada por `(timeline_id, turn_number)`, guarda `world_state` serializado, `summary_text`, `ukaz` activos, `metrics` (`TurnMetrics`) y marca temporal.
  - `events`: almacena la bitácora granular (`decision`, `resolution`, `ukaz`, `system`) con `actor_id`, `target_id`, `action_type`, `monologue`, `resolution_text`, `trust_delta`, `revealed_secret` y `fallback_used`.
- **Bifurcación (`fork_timeline`) y comparación (`compare_timelines`):** Al bifurcar desde `from_turn`, se crea un nuevo registro hijo con `parent_timeline_id` y `forked_from_turn`, copiando los turnos y eventos desde el turno `0` hasta `from_turn` inclusive. La comparación alinea ambas líneas temporales turno a turno (`CompareTurnPoint`) identificando el punto común de divergencia (`common_fork_turn`).
- **Apagado seguro:** `POST /api/system/shutdown` ejecuta `PRAGMA wal_checkpoint(TRUNCATE)` y envía `keep_alive: 0` a Ollama para descargar los modelos cargados en VRAM.

---

### 🌳 Árbol de carpetas

```text
Vistula_Ledger/
├── VERSION                      # Fuente única de verdad de versión (1.0.0)
├── CHANGELOG.md                 # Historial de cambios Keep a Changelog + SemVer
├── AGENTS.md                    # Reglas vinculantes de versionado y créditos
├── iniciar_vistula.bat          # Lanzador autónomo Windows (build, Ollama, uvicorn, app mode, limpieza)
├── README.md                    # Manual de uso y documentación técnica
├── scripts/
│   └── smoke_test.py            # Suite automatizada offline de verificación integral
├── backend/
│   ├── requirements.txt         # Dependencias Python (FastAPI, Pydantic, aiosqlite, httpx, uvicorn)
│   └── app/
│       ├── main.py              # App FastAPI (version=APP_VERSION), rutas /api/* y SPA frontend/dist
│       ├── api/                 # Routers / endpoints REST, /api/health y streaming SSE
│       ├── data/                # Catálogo de 16 personajes, 7 distritos y 4 escenarios
│       ├── db/                  # Conexión SQLite WAL, CRUD de timelines, bifurcación y exportación
│       ├── engine/              # Árbitro determinista, economía, métricas y fallback
│       ├── llm/                 # Cliente Ollama, schemas dinámicos, memoria piramidal y triple capa JSON
│       └── models/
│           └── schemas.py       # Contratos Pydantic compartidos y read_app_version()
└── frontend/
    ├── package.json             # Dependencias React 19, Vite, Tailwind v4, D3, Recharts, Zustand
    ├── vite.config.ts           # Configuración de Vite y proxy de desarrollo
    └── src/
        ├── types/
        │   └── api.ts           # Contratos TypeScript sincronizados con schemas.py
        └── ...                  # Mesa de mando, mapa táctico, grafo social, audio Web Audio y drawers
```

---

### 🛠️ Instalación y ejecución manual

#### Requisitos previos
- **Python 3.12+** con entorno virtual configurado en `backend\.venv`.
- **Node.js 20+** y `npm` para compilar o desarrollar el frontend.
- **Ollama** instalado con los modelos recomendados (`ollama pull qwen2.5:7b` y/o `ollama pull qwen3:8b`).

#### Modo producción local (puerto `4173`)

Compila el frontend si aún no existe `frontend\dist` e inicia el backend sirviendo tanto `/api/*` como los estáticos de `frontend/dist`:

```powershell
npm --prefix frontend run build
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 4173 --app-dir backend
```

Abre `http://127.0.0.1:4173` en tu navegador.

#### Modo desarrollo (Vite en `5173` + FastAPI en `8000`)

En una terminal inicia el backend en el puerto `8000`:

```powershell
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --app-dir backend --reload
```

En una segunda terminal inicia el servidor de desarrollo Vite en el puerto `5173` (con proxy `/api` hacia `http://127.0.0.1:8000`):

```powershell
npm --prefix frontend run dev
```

#### Pruebas automatizadas offline (`smoke_test.py`)

Para verificar catálogo, determinismo, límites de confianza, SQLite WAL, bifurcación, exportación Markdown, triple capa JSON, versión en `/api/health` y endpoints FastAPI sin necesidad de tener Ollama en ejecución:

```powershell
backend\.venv\Scripts\python.exe scripts/smoke_test.py
```

---

### Créditos

- **Autor único:** **Erick Basurto Valdivieso**
- **Créditos:** Desarrollado por **Erick Basurto Valdivieso** con **Google Antigravity (v2.10.0) powered by Gemini 4 Neon**.
