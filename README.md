# Vistula Ledger

Simulador autónomo de economía de escasez, teoría de juegos multi-agente y narrativa histórica emergente a orillas del río Vístula.

---

## Apartado 1 — Guía Amigable y Manual de Uso

### 🧭 ¿Qué es Vistula Ledger?

**Vistula Ledger** es un laboratorio interactivo de decisiones humanas bajo presión económica y social. En una ciudad portuaria polaca azotada por la inflación del pan y la escasez de raciones, seleccionas entre **4 y 8 personajes activos** de un elenco de **16 figuras** con doctrinas éticas opuestas, secretos ocultos y sesgos psicológicos propios.

Cada personaje está impulsado por un modelo de lenguaje local (**Ollama** con `qwen2.5:7b` o `qwen3:8b`) o por un motor de respaldo determinista si trabajas sin conexión. Turno a turno, los agentes observan los precios, sus raciones, sus deudas y su nivel de confianza mutua para decidir si **trabajar, comerciar, prestar, compartir, robar, delatar, observar o predicar/agitar**. Tú actúas como cronista y autoridad: puedes emitir decretos **Ukaz**, bifurcar la historia en líneas temporales paralelas y comparar cómo un pequeño cambio altera el destino de la ciudad.

---

### 🚀 Inicio rápido con un doble clic (`iniciar_vistula.bat`)

No necesitas abrir consolas manualmente para usar la aplicación en Windows:

1. Haz doble clic en `iniciar_vistula.bat` desde cualquier carpeta (incluso si la ruta contiene espacios).
2. El lanzador verifica automáticamente:
   - Si falta el compilado del frontend (`frontend\dist\index.html`), ejecuta `npm --prefix frontend run build`.
   - Comprueba si **Ollama** está escuchando en el puerto `11434`; si no lo está, inicia `ollama serve` en segundo plano.
   - Levanta el servidor FastAPI (`uvicorn`) de forma oculta en `http://127.0.0.1:4173`.
   - Espera a que `/api/health` responda `200 OK` y abre **Google Chrome** (o **Microsoft Edge** como respaldo) en modo aplicación limpia (`--app=http://127.0.0.1:4173`, sin barra de direcciones ni pestañas).

#### 🧹 Cierre total y liberación de VRAM

Cuando termines tu sesión, puedes cerrar la ventana usando el botón **«Cerrar aplicación»** dentro de la interfaz o haciendo clic en la **`X` nativa** de la ventana. En cuanto la ventana se cierra, el lanzador ejecuta una limpieza integral:

1. Envía `POST /api/system/shutdown` al backend para descargar los modelos activos de la memoria de video (**VRAM**) y ejecutar un *checkpoint* del modo **WAL** de SQLite.
2. Detiene el proceso exacto de `uvicorn` usando el PID registrado en `%TEMP%\vistula_ledger_uvicorn.pid`.
3. Finaliza `ollama.exe` y `ollama app.exe` para garantizar **cero procesos residuales en segundo plano** y la liberación total de tu GPU.

---

### 🎭 Elenco de 16 personajes e interruptor «Caos Extra»

El catálogo reúne **16 personajes** distribuidos en **5 bloques doctrinales**:

- 🏛️ **Autoridad** (`autoridad`): guardianes del orden institucional, la recaudación y la disciplina cívica.
- ⚖️ **Mercado** (`mercado`): comerciantes, prestamistas y operadores económicos guiados por la ganancia, el crédito y el cálculo de riesgo.
- 📜 **Intelectuales** (`intelectuales`): cronistas, observadores y pensadores que buscan patrones, verdades incómodas o reformas morales.
- 🥖 **Supervivencia** (`supervivencia`): trabajadores y habitantes sometidos al límite de la escasez que priorizan raciones, solidaridad vecinal o subsistencia directa.
- 🔥 **Caos Extra** (`caos`): un bloque especial con **4 figuras disruptivas** diseñadas para romper equilibrios estables mediante agitación, delación estratégica, especulación extrema o sabotaje moral.

> 💡 **Cómo usar el interruptor «Caos Extra»:** Al configurar una nueva línea temporal, activa el interruptor **«Caos Extra»** para desbloquear e incorporar al elenco seleccionable a las 4 figuras disruptivas del Bloque 5 (`is_chaos: true`). Con el interruptor apagado, la simulación se mantiene dentro de los 4 bloques clásicos para experimentos más ordenados.

---

### 🗺️ Mapa del Vístula, grafo social y bitácora en vivo

La interfaz principal organiza la simulación en paneles sincronizados turno a turno:

- **🗺️ Mapa de los 7 distritos del Vístula:** Muestra en tiempo real la ubicación de cada personaje entre **Stocznia** (`stocznia`), **Rynek** (`rynek`), **Ratusz** (`ratusz`), **Kamienice** (`kamienice`), **Cisne Negro** (`cisne_negro`), **Kościół** (`kosciol`) y **Poddasze** (`poddasze`).
- **🕸️ Grafo social asimétrico:** Representa la matriz de confianza dirigida entre personajes (`[-100, +100]`). Que un personaje confíe en otro no significa que el sentimiento sea recíproco; las alianzas, préstamos, robos y delaciones modifican cada flecha con variación máxima de `[-25, +25]` por turno.
- **📡 Bitácora en vivo (SSE):** Durante la ejecución de cada turno, verás aparecer en tiempo real el pensamiento interno (*monólogo*) y la acción elegida por cada agente conforme el servidor transmite los eventos progresivos (`agent_thinking`, `agent_decision`, `turn_resolved`).

---

### 📜 Decretos *Ukaz*, líneas temporales y exportación

- **⚡ Emisión de decretos *Ukaz*:** Antes de resolver un turno puedes promulgar decretos de autoridad que alteran las reglas de la ciudad durante varios turnos (con intensidad `1` a `3` y objetivo opcional):
  - `escasez`: agrava la carestía y presiona el precio del pan.
  - `impuesto`: detrae riqueza de los agentes o de un objetivo específico.
  - `rumor`: incrementa la sospecha y erosiona la confianza social.
  - `amnistia`: reduce tensiones y alivia la sospecha acumulada.
  - `racion_extra`: inyecta raciones adicionales para contener una crisis humanitaria.
- **💾 Guardado y carga automática:** Todas las líneas temporales, turnos, estados del mundo y eventos quedan persistidos automáticamente en la base de datos SQLite local; puedes retomar cualquier partida guardada desde el selector de líneas temporales.
- **🌿 Bifurcación (*Fork*) de líneas temporales:** Selecciona cualquier turno pasado de una partida para crear una **rama hija** (`forked_from_turn`). A partir de ese punto puedes cambiar el modelo, emitir un *Ukaz* distinto o dejar que el determinismo evolucione por otra vía.
- **📊 Comparación gráfica:** Enfrenta la línea temporal base contra una rama bifurcada para visualizar series alineadas desde el turno común de bifurcación (`common_fork_turn`): precio del pan, reserva de alimentos, confianza promedio, tensión urbana, criminalidad, secretos revelados, índice de Gini y moral media.
- **📝 Exportación en Markdown:** Descarga en cualquier momento la crónica completa de una línea temporal en formato `.md`, incluyendo metadatos, reparto, secretos revelados y el registro detallado de cada turno.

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

El motor de resolución garantiza **determinismo estricto por semilla** (`seed`): con una misma semilla, escenario inicial y secuencia de decisiones/decretos, el estado inicial, los secretos asignados, los precios, las reservas, las métricas y la matriz de confianza evolucionan de forma idéntica. La matriz de confianza dirigida (`trust_matrix`) está acotada globalmente a `[-100, +100]` y cada variación por turno está limitada al intervalo `[-25, +25]`.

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

El backend (`backend/app`) combina **FastAPI**, **httpx** asíncrono y **Pydantic v2** para orquestar la deliberación concurrente de agentes contra Ollama:

1. **JSON Schema dinámico en `format`:** Antes de invocar a Ollama, se construye un JSON Schema específico para el turno actual usando `Enum` dinámicos derivados de los personajes activos (`target_id`) y los 7 distritos (`target_district`), además de los 8 valores válidos de `ActionType` (`action_type`), límites numéricos de `amount` (`0..20`) y longitudes de `monologue` y `reasoning_tag`.
2. **Estrategia de triple capa JSON en `OllamaClient`:**
   - **Capa 1 (Schema estricto):** Petición a `/api/chat` con `format` como JSON Schema estricto y validación directa contra `TurnDecision`.
   - **Capa 2 (Reparación / JSON relajado):** Si la respuesta viene malformada, envuelta en texto/markdown o falla la validación semántica, se intenta extracción/reparación de JSON y un segundo intento de formato estructurado.
   - **Capa 3 (Fallback determinista):** Si Ollama está caído, excede el tiempo límite o persiste en JSON inválido tras las dos primeras capas, el sistema nunca lanza una excepción no controlada: genera una `TurnDecision` determinista coherente con la doctrina, el estado económico y los sesgos del personaje, marcando `fallback_used=True` y registrando `error_note`.
3. **Streaming SSE progresivo:** El endpoint de resolución de turno emite eventos Server-Sent Events tipados (`turn_start`, `agent_thinking`, `agent_decision`, `turn_resolved`, `turn_error`) para actualizar la interfaz conforme responde cada agente sin bloquear al usuario.
4. **Control de concurrencia (`Semaphore` adaptable):** El cliente detecta el tamaño de parámetros del modelo (`OllamaModelInfo.is_heavy`); utiliza concurrencia de **2 agentes simultáneos** para modelos ligeros (`< 12B`, como `qwen2.5:7b` y `qwen3:8b`) y reduce automáticamente el semáforo a **1 petición concurrente** para modelos pesados (`>= 12B`) con el fin de evitar saturación de VRAM.
5. **Desactivación de `think` en modelos `qwen3*`:** Cuando el identificador del modelo comienza por `qwen3`, se envía explícitamente la opción para desactivar la cadena de pensamiento extendida (`think: false`), reduciendo latencia por turno y evitando que bloques `<think>` contaminen la salida JSON estructurada.
6. **Memoria piramidal (~700–900 tokens por agente):** El prompt de cada agente se compacta en capas jerárquicas (núcleo doctrinal invariante + estado cuantitativo propio + relaciones de confianza inmediatas + decretos activos + resumen del último turno e hitos/frases de apertura recientes para evitar repeticiones), manteniendo el contexto acotado para inferencia local rápida.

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
├── iniciar_vistula.bat          # Lanzador autónomo Windows (build, Ollama, uvicorn, app mode, limpieza)
├── README.md                    # Manual de uso y documentación técnica
├── scripts/
│   └── smoke_test.py            # Suite automatizada offline de verificación integral
├── backend/
│   ├── requirements.txt         # Dependencias Python (FastAPI, Pydantic, aiosqlite, httpx, uvicorn)
│   └── app/
│       ├── main.py              # App FastAPI, rutas /api/*, SSE y servicio estático de frontend/dist
│       ├── api/                 # Routers / endpoints REST y streaming SSE
│       ├── data/                # Catálogo de 16 personajes, 7 distritos y 4 escenarios
│       ├── db/                  # Conexión SQLite WAL, CRUD de timelines, bifurcación y exportación
│       ├── engine/              # Árbitro determinista, economía, métricas y fallback
│       ├── llm/                 # Cliente Ollama, schemas dinámicos, memoria piramidal y triple capa JSON
│       └── models/
│           └── schemas.py       # Contratos Pydantic compartidos
└── frontend/
    ├── package.json             # Dependencias React 19, Vite, Tailwind v4, D3, Recharts, Zustand
    ├── vite.config.ts           # Configuración de Vite y proxy de desarrollo
    └── src/
        ├── types/
        │   └── api.ts           # Contratos TypeScript sincronizados con schemas.py
        └── ...                  # Vistas, mapa del Vístula, grafo social, bitácora y comparador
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

Para verificar catálogo, determinismo, límites de confianza, SQLite WAL, bifurcación, exportación Markdown, triple capa JSON y endpoints FastAPI sin necesidad de tener Ollama en ejecución:

```powershell
backend\.venv\Scripts\python.exe scripts/smoke_test.py
```

---

### Créditos

- **Autor único:** **Erick Basurto Valdivieso**
- **Créditos:** Desarrollado por **Erick Basurto Valdivieso** con **Google Antigravity (v2.10.0) powered by Gemini 4 Neon**.
