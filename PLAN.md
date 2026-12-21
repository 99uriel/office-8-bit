# PLAN — Estructura de OFFICE 8-BIT

**Prioridad:** estructura y funcionamiento primero; lo visual espera.
**Punto de partida:** commit `e0e085f` («Integrar NC Operativo V1.0 y los avances de OFFICE 8-BIT»). Las 2 pruebas de `tests/` pasan.

## Reglas del plan

1. Se trabaja **un paso a la vez**, en este orden. Cada paso = una rama = un commit limpio.
2. Cada paso termina con el proyecto funcionando. Si se acaba el límite de uso, se cierra el paso en curso o se revierte; nunca queda algo a medias.
3. Se marca `[x]` solo cuando se cumple el criterio «Hecho cuando».
4. Al cerrar un paso, el agente agrega una entrada en `Consejo.md` y entrega el informe de cuatro líneas de `AGENTS.md`.
5. Las herramientas nuevas (pasos 3, 6 y 7) están **autorizadas por el usuario**. Antes de instalar cada una, el agente consulta su documentación oficial vigente y fija la versión.

## Pasos

- [x] **0. Punto de restauración.** Etiqueta `v1.0-base` sobre el commit `e0e085f`.
  *Hecho cuando:* `git tag` la muestra.

- [x] **1. `requirements.txt` y pruebas automáticas.** Archivo de dependencias (si no hay externas, un comentario que lo diga; `tzdata` solo si hace falta) y `.github/workflows/tests.yml` que ejecuta `python -m unittest discover -s tests -v` en cada subida.
  Claude ya entregó `requirements.txt` y `.github/workflows/tests.yml` redactados y validados. Codex solo los coloca en el repo y verifica en la documentación vigente las versiones de las acciones (al redactar: `actions/checkout@v6` y `actions/setup-python@v6`).
  *Hecho cuando:* la pestaña Actions de GitHub muestra ✅ con las pruebas.

- [x] **2. Limpieza segura.** Quitar `mapa.png` (nadie lo usa) y su entrada en `STATIC_FILES`. Corregir `read.me/README.md` y el `README`: el repositorio es público. Borrar la línea repetida `new_assets = {}` en `prepare_update` (`office_layout.py`); es inofensiva.
  *Hecho cuando:* pruebas ✅ y el mapa carga con `python server.py`.

- [x] **3. Ruff y pre-commit.** Configuración **conservadora**: solo errores reales (sintaxis, nombres no definidos). No reformatear archivos. Primera corrida en modo revisión; los hallazgos se listan en `Consejo.md` en lugar de corregirlos todos de golpe. Agregar la revisión al flujo del paso 1 solo si pasa sin errores.
  *Hecho cuando:* `pre-commit run --all-files` pasa, o los hallazgos quedaron listados.

- [x] **4. Escaneo de secretos de GitHub** *(lo hace el usuario)*. `Settings → Code security`, activar la opción de secretos si está disponible para la cuenta.
  *Hecho cuando:* el usuario confirma en `Consejo.md` que quedó activada.

- [x] **5. Pruebas de red de seguridad.** Claude ya escribió y ejecutó cuatro archivos nuevos en `tests/`: `test_estado_tableros.py`, `test_oficina_layout.py`, `test_marketing_reports.py` y `test_recursos_estaticos.py` (77 pruebas; con las 2 de NC Operativo y la comprobación adicional son 80 y pasan en Linux). Cubren validación y mutación de tarjetas, escritura atómica y bloqueo, textos, áreas clicables y PNG de la oficina, reportes de Marketing, que cada recurso de `index.html` y de los scripts se sirva y que el código y los datos nunca se sirvan. Codex las copia, las corre en Windows, corrige lo que falle solo por diferencias de sistema y las sube.
  *Hecho cuando:* las 80 pruebas de la suite pasan en local (Windows) y en Actions.

- [x] **6. Prueba de humo con Playwright.** Un recorrido que abre el mapa, entra a Nancy Couture, abre una estación y carga `/operativo`. **Debe usar una carpeta de datos temporal y una cuenta de prueba, nunca `Datos NC/` ni `project_state.json` reales** (el servidor exige una cuenta administradora para abrir la oficina). No se agrega a las pruebas automáticas hasta que sea estable; queda documentado el comando para correrla a mano.
  *Hecho cuando:* pasa en local y el comando está en el `README`.

- [x] **7. GitHub Spec Kit.** En su propia rama (`herramientas/spec-kit`), versión fijada y siguiendo su documentación oficial. **No debe sobrescribir `AGENTS.md`, `PLAN.md` ni `Consejo.md`**: respaldar antes, comparar después y restaurar lo que cambie. Si choca con estas reglas, se descarta la rama y se explica en `Consejo.md`. *Retirado el 2026-12-17: nunca se usó (Uriel lo aprobó).*
  *Hecho cuando:* queda instalado sin cambiar nuestros archivos, o se descartó con explicación.

- [x] **8. `STATIC_FILES` por reglas.** Sustituir las listas manuales por reglas de carpeta y extensión, con pruebas.
  *Hecho cuando:* los pasos 5 y 6 siguen pasando.

- [x] **9. Reorganizar carpetas** (`server/`, `web/`, `docs/`, `operativo/`, `tests/`). **Requiere confirmación explícita del usuario antes de empezar** y se hace completo en una sola sesión. Actualizar rutas en `index.html`, JS, `.bat` y `README`.
  **`Oficina.cs`** toma como raíz la carpeta padre de `Escritorio/`, exige que exista `server.py` ahí y ejecuta `python.exe -u -B server.py --desktop` (o `py.exe -3`). Por eso **`server.py` se queda en la raíz como un arranque mínimo** que llama al servidor de `server/`: así el EXE, el `.bat` y el README siguen funcionando sin recompilar.
  **Las pruebas** hacen `import server`, `import office_layout`, etc. desde la raíz. Al mover módulos hay que ajustar esas importaciones y confirmar que siguen pasando las 80.
  *Hecho cuando:* pruebas ✅, la prueba de humo pasa y el EXE abre el mapa sin recompilarlo.

- [x] **10. Dividir archivos grandes.** `web/board.css`, `web/office.js` y el servidor en `server/`, uno por rama.
  *Hecho cuando:* cada división conserva pruebas ✅ y la prueba de humo.

- [ ] **11. Fondos en WebP** con respaldo a PNG (puede esperar a la fase visual).
  *Hecho cuando:* los fondos pesan menos y el mapa y el showroom se ven igual.

## Mejoras de la comparación

La fase visual, incluidos los fondos en WebP, queda en el plan de estructura.

- [x] **1. Respaldar y restaurar desde la oficina.** Se crea una copia manual, se confirma su restauración y se recupera una copia válida cuando se daña el archivo principal.
- [x] ~~**2. Guardar medidas por cliente.**~~ Retirada el 2026-12-10 por decisión de Uriel: el taller hace arreglos, no confección. En su lugar, cada servicio lleva una especificación opcional (por ejemplo, «subir 3 cm»).
- [x] **3. Preparar mensajes de WhatsApp.** Se abren tres plantillas desde el pedido y se avisa si falta el teléfono.
- [x] **4. Mostrar etapas de producción.** Las cuatro etapas se guardan, se filtran y se ven en la agenda.
- [x] **5. Consultar y exportar reportes por periodo.** Los totales, la gráfica local y Excel coinciden.
- [x] **6. Avisar de las entregas al abrir.** Se distinguen las de hoy, mañana y las atrasadas.
- [x] **7. Consultar saldos por cliente.** Se ven el total adeudado y los folios que lo componen.
- [x] ~~**8. Abrir NC Operativo por Wi-Fi local.**~~ Reemplazado (2026-12-21): el celular entra por Tailscale con HTTPS y el certificado de NC, en vez de la red Wi-Fi (puente en main desde 2026-12-15).
- [x] **9. Buscar y priorizar tarjetas.** Se puede buscar y filtrar, ver la fecha límite y ordenar por urgencia.
- [x] **10. Registrar gastos por categoría.** Los gastos del periodo se reflejan en la ganancia.
- [x] **11. Probar la operación con datos demo.** Activar y desactivar la demo conserva separados los datos de ejemplo y los reales.
- [x] **12. Arrancar con Windows.** El acceso directo apunta al arranque actual y se documenta cómo crearlo.
- [x] **13. Consultar la bitácora.** Se ven las acciones, la fecha y quién las realizó.
- [x] **14. Mostrar pedidos listos para recoger.** La vista se actualiza al marcar un pedido listo o entregado.
- [x] **15. Evaluar un servidor MCP.** Se registra la decisión en Consejo o se implementa con pruebas si encaja en el proyecto.

## Preguntas abiertas

- ~~¿`Escritorio/Oficina.cs` busca `server.py` en una ruta fija?~~ Resuelto: ver el paso 9.
- ~~¿Qué versión de Python usa la PC de Windows donde corre la oficina?~~ Resuelto: `python --version` devuelve Python 3.14.7 (Consejo.md, Codex, 2026-12-08, cierre del paso 0).

## Expansión 2027 (en propuesta)

Arquitectura, backlog priorizado y decisiones pendientes en [docs/expansion/](docs/expansion/README.md). No se empieza ningún paso de código hasta que Uriel apruebe las decisiones D1–D6 de [backlog.md](docs/expansion/backlog.md#decisiones-pendientes). Mantener funcionando NC va siempre primero.
