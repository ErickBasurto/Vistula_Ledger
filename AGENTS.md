# Guía para Agentes y Colaboradores (`AGENTS.md`)

Este documento establece las reglas vinculantes para cualquier agente de IA o colaborador que realice cambios en **Vistula Ledger**.

## 1. Fuente única de verdad de versión

- El archivo [`VERSION`](VERSION) en la raíz del repositorio es la **única fuente de verdad** para el número de versión del proyecto.
- El backend lee `VERSION` mediante `read_app_version()` en `backend/app/models/schemas.py` y lo expone tanto en `FastAPI(..., version=APP_VERSION)` como en `GET /api/health` (`HealthResponse.version`).
- El frontend y las pruebas deben mantenerse alineados con el valor exacto de `VERSION`.

## 2. Política SemVer obligatoria

Todo cambio futuro debe incrementar `VERSION` siguiendo **Semantic Versioning (`MAJOR.MINOR.PATCH`)**:

- **`PATCH` (`x.y.Z`)**: correcciones de bugs, ajustes visuales menores, correcciones de textos, mejoras de rendimiento o estabilidad que no añaden nuevas funciones ni rompen contratos.
- **`MINOR` (`x.Y.0`)**: nuevas mecánicas de juego, nuevas pistas o estilos musicales, nuevas vistas, *drawers*, herramientas de análisis o endpoints compatibles hacia atrás.
- **`MAJOR` (`X.0.0`)**: cambios incompatibles en el esquema de SQLite WAL, contratos `/api/*` o arquitectura central del sistema.

## 3. Lista de verificación en cada actualización

Antes de dar por terminada cualquier entrega que modifique el proyecto, verifica obligatoriamente todos los puntos:

1. Actualizar el número de versión en [`VERSION`](VERSION).
2. Actualizar `"version"` en [`frontend/package.json`](frontend/package.json) para que coincida exactamente con `VERSION`.
3. Añadir una nueva entrada en [`CHANGELOG.md`](CHANGELOG.md) con el formato `## [X.Y.Z] - YYYY-MM-DD` y sus cambios redactados en español (`Añadido`, `Mejorado`, `Corregido`).
4. Actualizar la sección de versión/novedades de [`README.md`](README.md) manteniendo su estructura de dos apartados.
5. Ejecutar la validación correspondiente (`backend\.venv\Scripts\python.exe scripts/smoke_test.py` y compilación frontend si aplica).

## 4. Regla de créditos

- En [`README.md`](README.md) se conservan siempre los créditos a **Erick Basurto Valdivieso** y **Google Antigravity (v2.10.0) powered by Gemini 4 Neon**.
- En la interfaz gráfica del juego **no** se muestran créditos; únicamente se muestra la etiqueta de versión con el formato `Vistula Ledger · vX.Y.Z`.
