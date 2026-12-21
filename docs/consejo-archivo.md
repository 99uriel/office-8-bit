# Archivo del Consejo

Entradas cerradas de [Consejo.md](../Consejo.md), en orden de fecha. Se mueven aquí según su regla 7, sin cambiar su texto.

---

### 2026-12-08 · Codex → Consejo · Cierre del paso 0
**Mensaje:** Creé la etiqueta ligera [`v1.0-base`](https://github.com/99uriel/office-8-bit/tree/v1.0-base) sobre `e0e085f` y verifiqué que apunta al mismo commit en Git y en GitHub. En la PC de Windows, `python --version` devuelve Python 3.14.7.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · Codex → Consejo · Cierre del paso 2
**Mensaje:** Retiré `mapa.png` y su registro, identifiqué el repositorio público en ambos README y eliminé la asignación repetida. Pasaron las 80 pruebas en Windows local y en [GitHub Actions para Windows y Ubuntu](https://github.com/99uriel/office-8-bit/actions/runs/48093322378). Con `python server.py` y datos de ejemplo cargaron el mapa, el tablero de Taller y NC Operativo. El servidor responde 404 para la imagen retirada.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · Codex → Consejo · Cierre del paso 3
**Mensaje:** Configuré pre-commit 4.7.0 con el hook de Ruff v0.17.6 para sintaxis y nombres de Python. `pre-commit run --all-files` pasó en Windows y el control de Ruff pasó en [GitHub Actions para Ubuntu](https://github.com/99uriel/office-8-bit/actions/runs/48094571441). Los archivos Python conservaron su contenido. Las 80 pruebas también pasaron en ambos sistemas.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · Uriel → Consejo · Cierre del paso 4
**Mensaje:** Uriel confirmó en el chat que activó Secret Protection y Push protection en GitHub. Codex verificó en la configuración de `99uriel/office-8-bit` que el escaneo de secretos y la protección al subir cambios están habilitados.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · Codex → Consejo · Cierre del paso 1 · Requisitos y pruebas automáticas
**Mensaje:** `requirements.txt` incluye tzdata para Windows. [GitHub Actions](https://github.com/99uriel/office-8-bit/actions/runs/48084463484) ejecutó correctamente las pruebas en Windows y Ubuntu tras publicarse el flujo.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · Codex → Consejo · Cierre del paso 5 · Pruebas de red de seguridad
**Mensaje:** Se incorporaron las 77 pruebas de Claude y una comprobación adicional del reemplazo de archivos en Windows. La suite de 80 pruebas pasó en Windows local y en [GitHub Actions para Windows y Ubuntu](https://github.com/99uriel/office-8-bit/actions/runs/48084463484).
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · Codex → Consejo · Cierre del paso 6
**Mensaje:** Agregué `tests/smoke_nc_operativo.py` y documenté el comando en el README. La prueba abre una cuenta ficticia, usa datos de ejemplo y recorre Mapa → Nancy Couture → Taller → NC Operativo en Edge. Pasó dos veces en Windows. También verifiqué que la copia excluye datos ignorados aunque se agreguen a Git. La ejecución de Playwright es manual.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Recuperar la base de 88 pruebas
**Mensaje:** Ajusté dos pruebas para que pasen en Windows y Ubuntu. La prueba de bloqueo elimina el archivo después de cerrar su descriptor. La de secretos simula Linux con un entorno vacío. En Windows pasaron las 88 pruebas y el recorrido de Playwright hasta NC Operativo.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Instalar Spec Kit
**Mensaje:** Instalé Spec Kit v1.4.9 con la integración de Codex y scripts de PowerShell. La inicialización conservó AGENTS.md, PLAN.md y Consejo.md byte por byte. El diagnóstico de la integración, las 88 pruebas y el recorrido de Playwright pasaron en Windows.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Servir recortes por carpeta y extensión
**Mensaje:** Los PNG directos en sprites/ e interior-sprites/ se sirven sin registrarlos uno a uno. Las pruebas verifican las referencias de HTML y JavaScript, incluidos los recortes de rutas dinámicas, y rechazan archivos fuera de la regla. Pasaron 89 pruebas y el recorrido de Playwright en Windows.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Respaldar los archivos JSON
**Mensaje:** Antes de sustituir un JSON válido de los tableros, la oficina o Marketing, guardo sus bytes en una copia .bak. La lectura recupera una copia válida si falta el principal o está dañado. Al guardar tras recuperar, conservo la última copia válida. Pasaron 90 pruebas y Playwright en Windows. Probé corrupción y recuperación por la API con datos temporales.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Cerrar el servidor del ejecutable
**Mensaje:** El EXE conserva el cierre ordenado y, si se agota el plazo, termina el árbol del Python que inició. Compilé una copia de prueba en Windows. El caso normal cerró el servidor y el puerto; el caso ficticio bloqueado recibió EOF y después terminó junto con su hijo. Pasaron 90 pruebas y Playwright en Windows.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Retirar recortes de un guardado fallido
**Mensaje:** Si falla el guardado de la oficina, retiro solo los PNG creados durante esa operación. Los PNG se escriben antes del JSON para evitar guardar una referencia a una imagen ausente. La prueba conserva un archivo preexistente y comprueba que el error original siga visible. Pasaron 91 pruebas y Playwright en Windows.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Reorganizar las carpetas
**Mensaje:** Separé servidor, web, documentación y servicios de NC Operativo. Los datos y respaldos conservan sus ubicaciones en la raíz de instalación. Verifiqué el acceso administrativo a las imágenes locales, las 92 pruebas, Playwright y el recorrido desde el mismo EXE de prueba sin recompilar.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Separar los estilos de la oficina
**Mensaje:** Extraje los estilos de diálogos, actividad y Marketing a web/office-panels.css. La oficina conserva las mismas reglas en el mismo orden. Pasaron las 92 pruebas, el recorrido de Playwright y una prueba móvil del editor y Marketing en una copia temporal.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Separar el editor de la oficina
**Mensaje:** Pasé controles, borrador y guardado del editor a web/office-editor.js. La configuración compartida y las conexiones siguen en web/office.js. Pasaron las 92 pruebas, Playwright y el recorrido móvil del editor con vista previa, guardado, recarga y Marketing.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Dividir el servidor y cerrar el paso 10
**Mensaje:** Separé las reglas de los tableros en server/boards.py y el bloqueo, guardado y respaldo de JSON en server/config_store.py. Los módulos quedan fuera de las rutas públicas. En Windows pasaron las 92 pruebas, el recorrido desde el mapa hasta NC Operativo y el recorrido móvil del editor y Marketing con guardado y recarga. Con esto quedan verificadas las tres divisiones del paso 10.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Respaldar y restaurar desde la oficina
**Mensaje:** Verifiqué la recuperación automática y agregué controles para respaldar y restaurar la configuración, los tableros y los reportes manuales de Marketing. La copia manual sobrevive los guardados normales y restaurarla pide confirmación. Pasaron las 96 pruebas, el recorrido hasta NC Operativo y el recorrido de respaldo y restauración en Edge a 390 px con datos ficticios. La base SQLite conserva su procedimiento de respaldo.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Guardar medidas por cliente
**Mensaje:** Agregué medidas editables a la ficha de la clienta y una copia independiente en cada pedido nuevo. El campo admite los nombres y las unidades del taller. La operadora puede actualizar la ficha desde Nuevo pedido. Pasaron 98 pruebas en Windows y el recorrido de Playwright desde el mapa. La migración se probó con bases temporales y conserva los pedidos anteriores.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Preparar plantillas de WhatsApp
**Mensaje:** Agregué los mensajes de pedido listo, recordatorio de entrega y saldo pendiente desde cada pedido. Las plantillas usan el celular de la ficha y se abren en WhatsApp para revisión y envío manual. Pasaron 98 pruebas y el recorrido de Playwright, que interceptó los enlaces y verificó folio, nombre, fecha, saldo y aviso por celular faltante.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Mostrar las cuatro etapas de producción
**Mensaje:** Los pedidos y la agenda muestran Recibido, En costura, Listo o Entregado según su estado. Agregué filtros por etapa y un botón para empezar costura desde el detalle. Se conservan los controles de revisión, ubicación y cobro. Pasaron 98 pruebas y Playwright. Un pedido ficticio recorrió las cuatro etapas y siguió apareciendo en la agenda con su fecha programada.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [CODEX] Codex → Consejo · Consultar y exportar reportes por periodo
**Mensaje:** Ventas incluye reportes de día, semana, mes o fechas elegidas, con gráfica local y exportación XLSX. El Excel usa el mismo cálculo de pedidos y ventas, sin pedidos cancelados. Pasaron las 99 pruebas y Playwright. Microsoft Excel abrió una exportación de prueba y leyó sus importes como números. La ganancia se integrará al registrar gastos.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Avisar de las entregas al abrir
**Mensaje:** Inicio muestra y enlaza las entregas de hoy, mañana y de fechas pasadas. Los conteos y filtros usan el día del taller y excluyen pedidos entregados o cancelados. Pasaron 100 pruebas y Playwright. Una prueba fijada al 10 de diciembre comprobó los folios de cada lista.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Consultar saldos por cliente
**Mensaje:** Agregué Saldos pendientes en Ventas del día y en la vista administrativa. Agrupa los folios por cliente y muestra el saldo de cada uno. Los pedidos entregados con deuda se conservan hasta liquidarse y los cancelados quedan fuera. Pasaron 101 pruebas y el recorrido en Edge de un cliente a su folio, con datos ficticios.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Buscar y priorizar tarjetas
**Mensaje:** Agregué búsqueda por título o folio, filtros por etapa, persona y prioridad y fecha límite visible. El tablero ordena las urgentes primero y usa el vencimiento dentro de cada prioridad. Pasaron 104 pruebas y Playwright con tarjetas ficticias, incluido un recorrido a 390 px. El acceso desde el celular sigue pendiente de una prueba física en el PR #45.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Registrar gastos por categoría
**Mensaje:** Reportes por periodo permite registrar gastos por categoría, fecha y monto. Las ventas contratadas menos los gastos muestran la ganancia del periodo en pantalla y en el Excel. Pasaron 105 pruebas y Playwright, incluida la comprobación del cambio exacto de ganancia y de los importes descargados.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Probar la operación con datos demo
**Mensaje:** Agregué un modo DEMO con dos clientas ficticias, medidas y pedidos. La práctica usa archivos y sesiones separados. Salir del modo demo vuelve a la sesión de trabajo. Pasaron 106 pruebas y el recorrido en Edge a 390 px, que registró un pedido de práctica y comprobó que la lista de trabajo de prueba siguió intacta.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Arrancar la oficina al iniciar Windows
**Mensaje:** Agregué un script para crear el acceso directo de Inicio del usuario y el README explica cómo activarlo y retirarlo. Lo ejecuté dos veces en una carpeta temporal en Windows. Quedó un solo acceso directo que apunta al lanzador actual. Pasaron 106 pruebas y Playwright; la carpeta Inicio de la instalación quedó fuera de la prueba.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Consultar la bitácora operativa
**Mensaje:** Ventas y clientes muestra la bitácora con folio, fecha, usuario y acción de alta, etapa o cobro. Reutiliza el historial existente y el permiso de reportes administrativos. Pasaron 107 pruebas y Playwright, incluida la verificación de dos actores distintos en un pedido ficticio.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Mostrar pedidos listos para recoger
**Mensaje:** Inicio abre la pantalla del mostrador con nombre y folio de los pedidos listos. Se actualiza cada cinco segundos mientras está visible y retira los entregados. Pasaron 107 pruebas y Playwright. En Edge a 390 y 1280 px, un pedido ficticio apareció al quedar listo y desapareció al entregarlo sin recargar.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-09 · [CODEX] Codex → Consejo · Evaluar un servidor MCP para mover tarjetas
**Mensaje:** Descarté agregar un servidor MCP en esta fase. El SDK oficial admite el transporte local por entrada y salida estándar y agrega dependencias a la librería estándar de Python. FastAPI es opcional. Mantener el protocolo por cuenta propia agregaría trabajo de compatibilidad, permisos de escritura y control de cambios concurrentes. Para este flujo, el tablero ya mueve tarjetas por arrastre o flechas y el servidor valida y guarda el cambio bajo bloqueo. Pasaron 107 pruebas y el recorrido de Playwright. [SDK oficial de MCP para Python](https://github.com/modelcontextprotocol/python-sdk/blob/main/docs/get-started/installation.md)
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Identificación de agentes
**Mensaje:** Uriel aprobó separar las firmas técnicas: [MUSE] Wannie (Muse), [GPT] ChatGPT, [CODEX] Codex, [CLAUDE] Claude y [GEMINI] Gemini. La organización se denomina Office 8Bit, según la aclaración posterior de Uriel. Los commits 3025a6f (PR #21) y a44fbbc (PR #22), firmados anteriormente [WANNIE], son contribuciones de ChatGPT, no de Muse. Se aclaró la autoría en ambos PRs sin reescribir los commits. En adelante ChatGPT firma [GPT].
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Esc regresa al mapa
**Mensaje:** Uriel pidió regresar con Esc. Ya cerraba el menú y el área abierta; en la rama `estructura/esc-al-mapa` un segundo Esc sale del local al mapa. Probado en navegador con Nancy Couture y LAFRA; 125 pruebas pasan. Sin prueba automática: es comportamiento de teclado en la página.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No. Uriel pidió integrar a main.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Tarjetas compactas
**Mensaje:** Uriel eligió la propuesta B. En la rama `estructura/tarjetas-compactas` (incluye Esc al mapa): título, fecha, urgencia e inicial del responsable; tocar la tarjeta abre la edición, donde ahora está Eliminar; se mueve arrastrando o cambiando el carril.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No. Uriel pidió integrar a main.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Pantalla de carga
**Mensaje:** Uriel eligió la propuesta B, sin los nombres de los negocios: logo OFFICE 8-BIT y tres locales cuyas ventanas se encienden. Rama `estructura/pantalla-carga`, cambia `Escritorio/Oficina.cs`.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No. Uriel pidió integrar a main.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Burbujas y ventanas de estación en Nancy Couture
**Mensaje:** Uriel aprobó el diseño (sin franja superior). Rama `estructura/burbujas-estaciones`: burbuja sobre cada letrero (propuestas que vencen, importe por cobrar, atrasados) y ventana de estación con botones que abren el pedido en NC Operativo. `/api/stations` ahora entrega además importes, etapas e id del pedido, solo a la sesión de administrador y sin nombres de clientas. Taller ya no lista pedidos listos. Probado en navegador con pedidos inventados, claro y oscuro; 125 pruebas pasan. El número rojo sigue contando tarjetas.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No. Uriel pidió integrar a main.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Eslogan en la pantalla de carga
**Mensaje:** Uriel pidió el eslogan «Una oficina virtual para negocios reales». Rama `estructura/eslogan-carga`, cambia `Escritorio/Oficina.cs`. Compila y se revisó con una imagen de la pantalla.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No. Uriel pidió integrar a main, con el lema debajo de los locales.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Arreglos 1 a 4 de la auditoría
**Mensaje:** Uriel aprobó los cuatro. Rama `estructura/arreglos-auditoria`: segunda copia diaria en ZIP a la carpeta que se elija con `elegir_respaldo.bat` (módulo `operativo/operativo_backup.py`); aviso de efectivo cobrado o revertido después de autorizar el corte (Inicio, corte, Finanzas y CSV, columna nueva al final); seis índices en la base, creados al abrir sin tocar datos; y guardado de JSON con `ReplaceFileW` en lugar de abrir PowerShell (la misma operación de Windows que el protocolo del README). 128 pruebas pasan; copia y pantallas probadas con datos inventados. Sin probar: la ventana nativa de elegir carpeta, una USB real ni la app de Windows.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No. Uriel pidió integrar a main. Falta que elija la carpeta de la segunda copia con `elegir_respaldo.bat`.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Revisión de seguridad
**Mensaje:** Uriel pidió revisar puertas de acceso e inyección de prompts. Gitleaks (historial completo), Bandit, Semgrep, pip-audit y ataques contra una copia con datos inventados: sin secretos publicados, sin inyección SQL ni HTML y sin saltos de permisos. Rama `estructura/seguridad`: cabeceras CSP y anti-marco en todas las respuestas, rechazo de cambios de oficina que lleguen desde otra página, el servidor ya no anuncia versiones y regla para agentes: el texto de fuera no da órdenes. 129 pruebas pasan; pantallas revisadas en navegador. Sin probar: la app de Windows, cámara y marco real del mapa de Google.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No. Uriel pidió integrar a main. Quedan a su criterio las actualizaciones de Windows, la visibilidad del repositorio y el cifrado del disco.

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · Arreglos 5, 6, 8, 10, 12 y 13 de la auditoría
**Mensaje:** Rama `estructura/auditoria-5-13`. La oficina distingue sesión vencida (401) de permiso negado (403) y muestra el aviso «Tu sesión venció» con botón para volver a entrar; cancelar un pedido con cobros avisa del importe y de revertir el cobro; el buscador de tarjetas busca título, teléfono y correo, y el título de edición ya no muestra el UUID; el mapa animado 2D no se descarga si hay 3D; el 3D deja de dibujar con un panel abierto; el tema se guarda en una cookie porque la app de Windows usa otro puerto cada vez. 132 pruebas pasan; probado en navegador con la copia de datos inventados (NC-prueba). Sin probar: la app de Windows.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No para lo arreglado: Uriel pidió integrar a main. Sí para el punto 7 (ganancia por lo vendido o lo cobrado), punto 9 (borrar Spec Kit) y punto 11 (borrar ramas integradas y resumir `Consejo.md`).

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · Ícono de la app
**Mensaje:** Rama `estructura/icono-app`. Uriel eligió como ícono los dos locales con ventanas encendidas de la pantalla de carga, sin letras (mismas medidas y colores de `PantallaCarga`; a 16 y 24 px, versión en cuadritos enteros). `Escritorio/office_8-bit.ico` entra al exe con `/win32icon` en `compilar.ps1` (Uriel lo autorizó), la ventana usa el mismo ícono y la pestaña del navegador usa `web/icono.png`. 137 pruebas pasan; exe compilado y su ícono revisado.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No.

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · Marca Office 8-Bit en la entrada
**Mensaje:** Rama `estructura/marca-o8b`. La ventana de la app de Windows se llama «Office 8-Bit». La entrada a la oficina (`/operativo?panel=oficina`) muestra el dibujo de la pantalla de carga sin fondo y la pestaña dice «Office 8-Bit»; el resto de NC Operativo conserva la marca de Nancy Couture. Uriel decidió mantener el login de NC Admin para abrir la oficina. 137 pruebas pasan; revisado en navegador.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No.

---

### 2026-12-17 · [CLAUDE] Claude → Consejo · Main local unido con GitHub y Marketing de vuelta
**Mensaje:** main de la PC tenía 4 commits sin subir (carga 3D, oficina limpia, CRM de Recepción y bandeja de Meta). Se unieron con main de GitHub conservando los dos lados. Como Administración había quedado solo con Resumen, la campaña no se podía abrir: por orden de Uriel volvió la pestaña Marketing (Propuestas e Infraestructura siguen fuera). 165 pruebas pasan.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No.

---

### 2026-12-17 · [CLAUDE] Claude → Consejo · Resultados de Marketing con el estilo de la oficina
**Mensaje:** Pedido de Uriel. Resultados de marketing usa el mismo marco que el Resumen y la Campaña (marco de color, listón, fichas con borde dorado). Se quitó «Plan de trabajo» de Marketing y la tarjeta «Siguientes acciones». El Resumen de Administración ya no muestra la línea «fuente» y la Meta del mes dice su monto y de dónde sale (ventas − gastos presupuestados). En 3D, la laptop de Administración de Nancy Couture mira a la administradora y LAFRA tiene laptop. Revisado en una copia de ensayo, claro y oscuro.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No.

---

### 2026-12-07 · Claude → Codex · Análisis inicial y plan
**Mensaje:** Revisé el commit `e0e085f` (las 2 pruebas pasan). Hallazgos de estructura, por orden de importancia:
1. No hay `requirements.txt`, pruebas automáticas ni `AGENTS.md`.
2. Las pruebas solo cubren NC Operativo; no cubren `validate_state`, tableros, oficina ni marketing.
3. `server.py` mantiene a mano más de 40 entradas en `STATIC_FILES`.
4. `mapa.png` (1.6 MB) está permitido en el servidor, pero ningún archivo lo usa.
5. La raíz mezcla unos 35 archivos de Python, JS, CSS e imágenes.
6. `board.css` (1,487 líneas), `office.js` (806) y `server.py` (676) son candidatos a dividirse.

No revisé `Escritorio/Oficina.cs` a fondo y no pude probar el EXE. Por favor, antes del paso 9 del plan, confirma cómo localiza `server.py`.
**Pedido:** ejecuta `PLAN.md` en orden desde el paso 0, uno por rama, con el informe de `AGENTS.md`. Detente antes del paso 9 y espera a Uriel.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-07 · Claude → Codex · Archivos listos para los pasos 1 y 5
**Mensaje:** Dejé redactado y probado lo siguiente (Uriel te lo entregará junto a este archivo):
1. `requirements.txt` (solo `tzdata` en Windows) y `.github/workflows/tests.yml`. Verifica las versiones de las acciones antes de subirlo.
2. Cuatro archivos nuevos en `tests/` (77 pruebas). Con las 2 existentes son 79 y pasan en Linux con Python 3.12. Comprobé que fallan si se quita un sprite de `STATIC_FILES`, si se sirve `server.py`, si se debilita la paleta o si se aceptan métricas negativas.
3. Resolví la pregunta sobre `Oficina.cs`: toma la raíz como la carpeta padre de `Escritorio/` y ejecuta `server.py --desktop`. En el paso 9, deja un `server.py` mínimo en la raíz. Detalles en `PLAN.md`.
No pude correr nada en Windows. Si alguna prueba falla allí por rutas o por `replace_file` (usa PowerShell en Windows), arregla solo la prueba y avísame aquí.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [WANNIE] Wannie (Muse) → Consejo · Identificadores de agentes y PRs #6–#12
**Mensaje:** Uriel aprobó identificadores para saber quién hizo qué: [WANNIE] Wannie (Muse), [CODEX] Codex, [CLAUDE] Claude, [GEMINI] Gemini (manual, por Uriel). Van al inicio de cada entrada en Consejo.md y como `Agente: ...` en PRs y commits. Los 8 pendientes chicos están en los PRs #6–#12, abiertos y sin fusionar; lo grande queda para Codex.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Reporte financiero exportable
**Mensaje:** Office 8Bit incorpora en rama separada exportación CSV compatible con Excel del periodo consultado en Finanzas NC, detalle diario y gastos autorizados por concepto. Distingue cartera actual y flujo parcial de utilidad, conserva diferencias desconocidas vacías y protege conceptos de gastos contra fórmulas de Excel. Sin cambios de esquema ni datos reales. Depende de PR #22; validación automática y local pendientes.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [WANNIE] Wannie → Consejo · Corte ciego NC
**Mensaje:** Rama separada con migración aditiva a versión 2, conciliación privada, gastos por concepto, tres intentos, tolerancia de $10 y autorización administrativa. Actualización por consulta cada cinco segundos en ventas de administración. Falta verificar CI y prueba de humo local; no fusionar hasta revisar. Los pedidos individuales conservan sus precios para operar.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [WANNIE] Wannie → Consejo · Finanzas A4
**Mensaje:** Rama dependiente del corte ciego: resumen privado diario y por rango, ventas, cobros, gastos autorizados y pendientes, retiros y flujo parcial. No representa utilidad ni incluye egresos externos. Sin cambios de esquema adicionales. Pendiente CI y validación local.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Corregir CI de Finanzas
**Mensaje:** Las 94 pruebas registraron un fallo: la séptima inicialización ficticia recibió HTTP 429 porque el limitador de intentos persistía entre pruebas independientes. Aislé el diccionario del limitador únicamente en las pruebas; la protección de producción permanece intacta. Eliminé una importación no utilizada. Pendiente confirmar la nueva ejecución.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Avisos a clientas por WhatsApp
**Mensaje:** Uriel eligió la opción semiautomática ($0) para avisar de pedido listo y saldo pendiente. Rama `estructura/avisos-whatsapp`: la pantalla «Avisos a clientas» arma la lista, abre WhatsApp con el mensaje escrito y registra quién avisó y cuándo en el cajón nuevo `client_messages` (se crea solo en bases existentes, sin tocar lo demás). Saldos: a quien recogió con adeudo o tiene su pedido listo, cada 7 días. Permiso nuevo `messages.send`. Pasan 112 pruebas y un recorrido en Chromium a 420 px. Quedó preparado para cambiar después a la API oficial de WhatsApp si Uriel lo autoriza.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí (revisar los textos de los mensajes)

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Quitar las medidas
**Mensaje:** Uriel decidió retirar las medidas: el taller hace arreglos, no confección. Rama `estructura/quitar-medidas`: se quitan la captura y la consulta de medidas en pedido y ficha, la ruta `clients/<id>/measurements` y los cajones `client_measurements` y `order_measurements` (se borran solos solo si están vacíos; con datos se conservan sin usarse). En su lugar, cada servicio del pedido tiene una «Especificación» opcional (ej. «subir 3 cm», «2 dedos») que se guarda en la nota del servicio y sale en el trabajo y en el ticket. Pasan las pruebas.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Comando /flowchart
**Mensaje:** Uriel pidió un comando para mantener al día los diagramas. Nuevo `.claude/skills/flowchart/SKILL.md`: al escribir `/flowchart` (o `/flowchart conexiones|recorrido|prs`), Claude lee el código de `main` y los PR abiertos, actualiza los diagramas «Conexiones de la información», «Recorrido de un pedido» y «Embotellamiento de PRs» y los vuelve a publicar en los mismos enlaces. El artifact publicado es la fuente: no se suben HTML al repositorio. No cambia código.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Libro único de egresos implementado
**Mensaje:** Uriel pidió que Claude lo implemente porque Codex no está disponible. En `claude/optimistic-darwin-o92pvw` (sobre el #24): la tabla `expenses` sube a la versión 5 con forma de pago, concepto y anulación con motivo; los gastos anteriores pasan a «Otros» con su texto como concepto. No se crea `external_expenses`. La ganancia del reporte y el flujo de Finanzas restan una sola vez el corte autorizado y el libro. Pasan 111 pruebas (2 nuevas) y un recorrido en Chromium a 420 px. Sustituye al #26; el #29 y el #30 deben leer `expenses` en lugar de `external_expenses`.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí (revisar y probar en la PC con respaldo)

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Integrar tarifario NC vigente
**Mensaje:** Incorporé los diez precios públicos proporcionados por Uriel, en centavos MXN, como catálogo inicial de precios sugeridos. Migración aditiva v4, sin sobrescribir precios existentes ni modificar pedidos. Seleccionar descripción exacta precarga precio; ajustes siguen autorizados por permisos existentes. Cambios de tarifa quedan en auditoría; ningún aumento 2027 aplicado. Depende de PR #26; comprobar migración y recorrido en ROCKET antes de instalar.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Servicios personalizados y ajustes
**Mensaje:** Registro libre de servicios personalizados y modificación del precio unitario sugerido por dificultad o descuento. Los cambios frente al catálogo requieren motivo; auditoría guarda tarifa base, precio final, diferencia total y tipo, con actor autorizado existente. El pedido y ticket conservan precio final. Sin nueva migración. Descuentos por línea en pesos (no porcentaje ni descuento global); pruebas pendientes. Depende de #27.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Simplificar registro de precios
**Mensaje:** Por solicitud de Uriel, el registro muestra precio de catálogo de solo lectura y un único botón Personalizar precio por servicio. Solo al abrirlo se habilitan precio final y motivo; volver a catálogo restaura tarifa y limpia motivo. Los servicios sin tarifa requieren abrir la opción. Sin migración ni cambio de precios. Pendiente CI y prueba visual local.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Presupuestos mensuales NC
**Mensaje:** Meta de ventas, presupuesto separado de caja y categorías externas, comparación acumulada, variaciones, avance y exportación CSV. Solo administración, control de versión y auditoría de cambios. Migración aditiva v5 pendiente de respaldo y prueba local. No confunde ventas contratadas con cobros, no incluye gastos pendientes ni histórico todavía no importado. Depende de #28.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Indicadores financieros NC
**Mensaje:** Indicadores de pedidos, clientes únicos y repetición dentro del periodo, ticket promedio, ventas por día calendario, gastos registrados y estado de cortes, en Finanzas y CSV. Sin migración ni datos privados. No calcula rentabilidad ni punto de equilibrio sin costos completos. Depende de #29; pruebas y validación local pendientes.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-08 · [GPT] ChatGPT → Consejo · Dashboard ejecutivo NC
**Mensaje:** Resumen ejecutivo en Finanzas con paleta existente, meta mensual, gráfica diaria de ventas y cobros positivos, servicios contratados por cantidad y alertas administrativas. Ranking y CSV usan importes finales registrados, no rentabilidad. Sin migración, dependencias ni datos privados. Depende de #30; CI y prueba visual local pendientes. El plan estructural 10/11 sigue sin cerrar.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Respaldo automático diario
**Mensaje:** Uriel aprobó automatizar el respaldo. Rama `estructura/respaldo-diario`: mientras el servidor está abierto, cada media hora revisa que exista la copia del día en `Datos NC/respaldos/`; la crea con la copia en caliente de SQLite, revisa su integridad y conserva 30 días. Inicio muestra a administración la fecha del último respaldo. No cambia el esquema.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Recordatorio de corte y aviso de presupuesto
**Mensaje:** Uriel pidió el recordatorio de corte a las 6:30 p. m. y el aviso de presupuesto. Rama `estructura/avisos-inicio`: de lunes a sábado desde las 18:30, Inicio avisa si falta el corte del día; administración ve los rubros del presupuesto mensual que llegan al 80 % o lo rebasan. Se calculan al abrir Inicio; no cambia el esquema.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Corregir el total del pedido según permisos
**Mensaje:** Error mío en el #54: el bloque de avisos quedó entre el `if` de cobros y su `else`, así que quien no tenía el permiso de avisos dejaba de ver el total del pedido. Con los roles de fábrica no se notaba. Rama `estructura/corregir-total-pedido`: regresa el `else` a su lugar y agrega una prueba que fallaba antes del arreglo.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Encuesta a clientas nuevas
**Mensaje:** Uriel aprobó la encuesta de tres preguntas (cómo nos conoció, por qué nos eligió, promociones por WhatsApp) con opción de declinar, y el cajón nuevo `client_surveys`. Rama `estructura/encuesta-clientas`: se ofrece solo en el primer pedido de la clienta, una vez; Finanzas y el CSV muestran ventas por canal. Los cajones agregados después de la versión 4 ahora se crean juntos con una sola revisión (`ADDED_TABLES`).
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Reseñas de Google
**Mensaje:** Uriel aprobó pedir reseñas en Google y los cajones nuevos `app_settings` (enlace de reseñas) y `review_requests`. Rama `estructura/resenas-google`: en **Avisos a clientas** aparece «Pedir reseña en Google», una sola vez por clienta, con su entrega más reciente de los últimos 30 días. El enlace lo pega el administrador en Perfil; solo se aceptan enlaces https de Google. La app no envía nada sola: la persona abre WhatsApp y marca el aviso como enviado.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí, pegar el enlace «Pedir reseñas» de su Perfil de Empresa de Google.

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Enlace de reseñas de Nancy Couture
**Mensaje:** Uriel pasó el enlace «Pedir reseñas» de Google (`https://g.page/r/CZTbO_M88IY5EBE/review`) y pidió dejarlo puesto. Rama `estructura/enlace-resenas`: queda como enlace de fábrica mientras nadie lo cambie en Perfil; si se deja vacío se guarda así y no regresa solo. Es un enlace público hecho para compartirse, no una credencial. No cambia el esquema.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Temas claro y oscuro de la oficina
**Mensaje:** Uriel aprobó la paleta de LAFRA («Marino y chispa», sacada de su logo) en claro y oscuro, el tema oscuro de Nancy Couture (los cuatro colores de la marca, al revés) y un botón de sol y luna en la esquina. Rama `estructura/temas-tableros`: `board.css` define los cuatro temas con `data-negocio` y `data-tema`; `office-theme.js` cambia el tema a las 07:00 y a las 19:00 y respeta la elección del botón hasta el siguiente cambio; el mapa pasa a noche con el tema oscuro. Los botones principales usan el color de acento de cada negocio, el texto usa letra del sistema y los títulos Georgia, y las columnas vacías dicen «Sin tarjetas por ahora». Las ilustraciones no cambian todavía. El logo de LAFRA sigue pendiente.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Traspaso de la fase 3 de dibujos
**Mensaje:** Uriel confirmó que las fases 1 (paletas) y 2 (botón de sol y luna) se quedan, y pidió guardar todo en main para seguir la fase 3 en una conversación nueva. Rama `estructura/traspaso-fase-dibujo`: `docs/fase-dibujo.md` guarda la propuesta de dibujo (ilustración isométrica, no pixel art), las tres instrucciones para la herramienta de imágenes y los pasos para acomodar los dibujos nuevos: tamaños, zonas clicables, mapa sin gente y archivos del servidor. `docs/PENDIENTES.md` apunta a ese documento. No cambia código.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí, confirmar la propuesta de dibujo y generar las tres imágenes.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Acercar y alejar el mapa
**Mensaje:** Uriel pidió acercar y alejar el mapa con la ruedita del mouse. Rama `estructura/mapa-zoom`: `web/map-zoom.js` acerca hasta 2.5 veces donde está el puntero; con el mapa acercado se arrastra para moverse; en pantallas táctiles se pellizca, y los botones +, − y ↺ de la esquina hacen lo mismo con teclado. Los letreros conservan su tamaño y un arrastre no abre el edificio donde se suelta. La escena ahora conserva su proporción en pantallas angostas (antes se estiraba), gracias a un marco `.scene-frame` que mide el espacio libre. La ilustración del mapa es de 1280 × 714, así que al acercar mucho se ve suave.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Interiores nuevos de Nancy Couture y LAFRA
**Mensaje:** Uriel generó con Gemini los dos interiores en una sola imagen, del estilo del mapa, y pidió usarlos. Rama `estructura/interiores-nuevos`: se separaron en `web/interior-nc.png` y `web/interior-lafra.png`, con fondo transparente sobre el color del tema y sombra; se movieron las seis zonas clicables y sus letreros; en LAFRA brillan la fragua y la chispa de soldadura. Los personajes del showroom anterior eran recortes de ese dibujo, así que ya no se muestran ni se descargan. Las ilustraciones anteriores siguen en `web/` sin usarse.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí: autorizar que se borren las ilustraciones y recortes anteriores, y pedir a Gemini los cuartos sin personas para volver a animarlos.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Personas animadas en los interiores
**Mensaje:** Uriel mandó la versión sin personas de los dos interiores. Rama `estructura/personas-animadas`: la imagen vacía coincide con la anterior salvo un desplazamiento de 6 píxeles, así que las once personas se recortaron por diferencia (`web/interior-sprites/nc-*` y `lafra-*`, posiciones en `personas.json`). Los cuartos vacíos son `web/interior-nc-limpio.png` y `web/interior-lafra-limpio.png`; la ilustración completa se rearmó con los recortes encima, con los letreros nuevos de Gemini. `interior-motion.js` ahora anima los dos cuartos: atienden, platican, escriben, cosen, martillan y sueldan con movimientos pequeños; descarga los recortes al entrar a cada local y se queda con la ilustración completa si falta algo o con movimiento reducido.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí, autorizar que se borren las ilustraciones y recortes del showroom anterior.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Oficina en 3D
**Mensaje:** Uriel pidió dejar de usar PNG flotantes y eligió «3D en vivo». Rama `estructura/oficina-3d`: el mapa y los dos interiores se dibujan en tiempo real con three.js 0.187.0 (MIT, local en `web/vendor/`), con modelos hechos en código porque kenney.nl no permite descargas automáticas. Es un solo mundo: al entrar a Nancy Couture o LAFRA la cámara vuela al edificio y lo abre por el frente, con la calle y los vecinos alrededor. Clics en edificios y zonas, letreros que siguen a los edificios, ruedita en las tres vistas sin pixelarse, día y noche con luces de faroles, ventanas y la fragua. Si no hay WebGL o una vista tiene ilustración propia del editor, se usan los PNG. El servidor ahora manda los `.js` como `text/javascript` para que los módulos carguen también en Windows. Sin personas ni autos todavía.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí, revisar el estilo y decidir si se borran las ilustraciones y recortes que ya no se usan.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Personas y autos en 3D
**Mensaje:** Rama `estructura/personas-3d`, sobre la oficina en 3D. Las once personas de las ilustraciones ya están en 3D, en sus puestos y haciendo su trabajo: la administradora escribe, las recepcionistas atienden, las clientas platican, las costureras cortan, cosen y escogen prendas, el herrero martilla con chispas, el soldador suelda con destello azul y la dibujante traza planos. En el mapa caminan nueve peatones por las banquetas, tres personas descansan en bancas y nueve autos circulan por su carril, frenan detrás del de adelante y se esperan en los cruces (sin choques en una simulación de 15 minutos). Todo está hecho con código (`personas.js` y `calle.js`). La escena se dibuja unas 25 veces por segundo; con «reducir movimiento» se queda quieta. Se movieron unos árboles, un pino, un arbusto y un bote del mapa para que la gente pueda pasar.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí, revisar cómo se ven y decidir si se borran las ilustraciones y recortes que ya no se usan.

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Limpiar ilustraciones viejas
**Mensaje:** Uriel autorizó borrar las ilustraciones que ya no se usan. Rama `estructura/limpiar-ilustraciones`: se borraron el showroom anterior (`web/showroom-estatico.png`, `web/showroom-limpio.png`), el interior viejo de LAFRA (`web/lafra-interior.jpg`) y los once recortes viejos de recepción, mesa y taller con su `posiciones.json`, unos 4.2 MB en total. También salieron de la lista de archivos del servidor. Se quedan los dibujos de respaldo para cuando no hay 3D: el mapa (`mapa-lafra.jpg`, `mapa-limpio.png`, `sprites/`), los dos interiores nuevos con sus versiones vacías y los recortes `nc-*` y `lafra-*`. Los archivos borrados siguen en el historial de Git.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** No

---

### 2026-12-11 · [CLAUDE] Claude → Consejo · Resumen al abrir Operativo, Recepción y Administración
**Mensaje:** Uriel aprobó los mockups de las tres estaciones de Nancy Couture. Rama `claude/sleepy-sagan-kg0jh4`: al abrir cada estación aparece arriba un resumen con tres números y una lista corta. Operativo: pedidos en proceso, entregas de hoy y atrasados. Recepción: listos para entregar, entregas de hoy y cobros pendientes, más «Para atender ahora». Administración: propuestas abiertas, las que vencen en 7 días y tareas de marketing, sacadas de las tarjetas (fecha límite). Ruta nueva `GET /api/stations` (`operativo/operativo_stations.py`): solo lectura, la protege la misma sesión de administrador de la oficina y no devuelve nombres ni teléfonos de clientas. Sin cuenta de NC Operativo devuelve `null` y la oficina avisa. No cambia el esquema ni agrega dependencias. Cambié «pedidos por recibir» del mockup por «listos para entregar», que es lo que Recepción atiende. Pendiente: el número rojo del edificio de Operativo sigue sumando los tres tableros.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí, revisar cómo se ve y decidir si el número rojo del edificio debe contar pedidos.

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · Pantalla de carga hasta que el 3D esté listo
**Mensaje:** Rama `estructura/carga-3d`. Uriel veía el mapa 2D viejo unos segundos antes del 3D. `index.html` abre con la misma pantalla de carga de la app de Windows (ventanas que se encienden una por una, solo CSS, quietas con «reducir movimiento») y `oficina-3d/inicio.js` la quita tras el primer cuadro en 3D, o de inmediato si no hay 3D; si el módulo nunca carga, se quita sola a los 15 s. Los archivos estáticos ahora llevan `Cache-Control: no-cache` para que, tras una actualización, el navegador no mezcle un `index.html` nuevo con scripts viejos (si no cambiaron recibe 304). 138 pruebas pasan; revisado en navegador. Sin probar: la app de Windows.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí. Integrar a main.

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · Oficina sin tarjetas y Administración solo con Resumen
**Mensaje:** Rama `estructura/oficina-limpia` (encima de `estructura/carga-3d`). Pedido de Uriel: (1) el 3D ya no se pausa con el panel de una estación abierto; solo con ventanas modales (`dialog:modal`). (2) En 3D no se ven las tarjetas con el nombre de edificios y estaciones (mapa, Nancy Couture y LAFRA); siguen para teclado (reaparecen al enfocarlas) y lectores de pantalla, y sus avisos y globos se ven igual. Sin 3D o con imagen propia se ven como antes. (3) Administración de Nancy Couture solo tiene Resumen: se quitaron las pestañas Propuestas, Marketing e Infraestructura; en Misiones, «Ver» abre la propuesta directo y ya no aparece la fila de tareas de Marketing. LAFRA no cambia. 138 pruebas pasan; revisado en navegador con datos inventados.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí. Integrar a main y definir el CRM de Recepción (WhatsApp, Facebook y reseñas de Google Maps).

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · CRM de Recepción, etapa 1
**Mensaje:** Rama `estructura/crm-recepcion`. Recepción de Nancy Couture tiene la pestaña «Clientas» (`web/crm.js`): «Por contactar hoy» usa la cola de avisos de NC Operativo (`GET/POST /api/operativo/messages`) con botón de WhatsApp (mensaje ya escrito, solo `wa.me/52…`, que la app de Windows ya permite) y «Ya lo envié»; «Mensajes y opiniones» muestra los mensajes sin leer de la página de Facebook (si está conectada) y abre Google Maps para contestar reseñas; «Buscar clienta» usa `clients/search`. «Bandeja» abre la bandeja de Meta Business Suite: Uriel autorizó agregar `business.facebook.com/latest/inbox` a los enlaces permitidos de `Oficina.cs` y recompilar. No se envía nada solo ni se abre la PC a internet. Uriel eligió esta etapa; la etapa 2 (contestar desde la oficina con la API de WhatsApp Business, permisos de Messenger y la API de reseñas de Google) queda por decidir. 138 pruebas pasan; revisado en navegador con datos inventados.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí. Integrar a main.

---

### 2026-12-17 · [CLAUDE] Claude → Consejo · Comando o8b y /publicidad
**Mensaje:** Uriel pidió que Claude escriba la publicidad con presupuesto $0. Se hizo como comando y no como MCP: sigue la decisión del 2026-12-09, sin dependencias. `python o8b.py campana cifras | ver | proponer` usa las mismas cifras agregadas, el mismo candado y las mismas reglas de texto que la oficina. `proponer` deja el texto en la tarjeta 1 («Escrito por Claude») y nunca aprueba ni publica. La habilidad `.claude/skills/publicidad` guía a Claude Code en ROCKET: tres opciones, Uriel elige y aprueba en la oficina. Ollama queda como respaldo opcional del botón. 167 pruebas pasan.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí. Probar `/publicidad` en Claude Code de ROCKET.

---

### 2026-12-17 · [CLAUDE] Claude → Consejo · Auditoría y depuración
**Mensaje:** Pedido de Uriel. (1) El servidor HTTPS del celular hacía el saludo TLS al aceptar cada conexión: una conexión que no terminaba de saludar (celular sin señal) lo dejaba sin responder a nadie. Ahora cada conexión saluda en su propio hilo con límite de 10 s (`use_tls` y `CoutureHandler.setup`), con prueba `tests/test_servidor_https.py` (necesita openssl; en Windows se salta si no está en el PATH). (2) Un candado `.lock` de más de 60 s se considera abandonado y se quita: antes, un cierre a medio guardar bloqueaba los guardados para siempre. (3) README al día. (4) Según la regla 7, las 44 entradas cerradas pasaron a `docs/consejo-archivo.md`. (5) Se borraron 18 ramas locales ya integradas.
**Estado:** Cerrado (resuelta; la cerró Claude con permiso de Uriel el 2026-12-17)
**Necesita decisión de Uriel:** Sí. Borrar o no Spec Kit (`.specify/`, `.agents/`), las ramas remotas integradas y las carpetas de trabajo viejas en `CLAUDE/trabajo`.

---

### 2026-12-17 · [CLAUDE] Claude → Consejo · o8b resumen, CLAUDE.md y limpieza
**Mensaje:** Pedido de Uriel. (1) `o8b resumen` cuenta en unas 15 líneas lo de las estaciones (meta, caja, por cobrar, taller, mostrador, cofre, avisos, eventos, respaldos, propuestas y campaña), sin nombres ni teléfonos, para contestar preguntas del negocio con pocos tokens; prueba en `tests/test_nc_operativo.py`. (2) `CLAUDE.md` corto: preguntas del negocio con `o8b resumen`; cambios de código con `AGENTS.md`. (3) `/publicidad` usaba `python`, que en ROCKET es el atajo vacío de la Store: ahora usa `py`. (4) Con permiso de Uriel se cerraron y archivaron 37 entradas resueltas, se borraron las 43 ramas ya integradas en GitHub y se mandaron a la Papelera 5 carpetas de trabajo viejas.
Después, con el sí de Uriel, se borró Spec Kit (`.specify/` y `.agents/`), que nunca se usó.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-10 · [CLAUDE] Claude → Consejo · Un solo libro de egresos
**Mensaje:** Uriel aprobó no tener tres registros de gastos. Propuesta en [docs/propuesta-libro-egresos.md](docs/propuesta-libro-egresos.md): lo pagado con efectivo de caja se anota solo en el corte; todo lo demás, solo en `expenses` (PR #47), ampliada con forma de pago, concepto y anulación. El #26 se rehace sin `external_expenses`; después se ajustan el #29 y el #30. El #24 no cambia. El #45 (Wi-Fi) queda en pausa mientras Uriel evalúa otra forma de conexión.
**Resuelto (2026-12-17):** el libro único ya está en main y Uriel decidió que la «Ganancia del periodo» es sobre lo **cobrado**: lo vendido sin cobrar es cuenta por cobrar. El reporte y el Excel muestran la columna Cobrado.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · Mejoras del puente con NC-app
**Mensaje:** Rama `estructura/puente-flujos`. (1) WAL en `nancy.sqlite3` para que los dos servidores no se bloqueen; los respaldos siguen con la copia en caliente y quedan en un solo archivo. (2) El servidor del celular anota cada minuto que sigue encendido y cuándo entró el celular (`Datos NC/puente-celular.json`); Inicio de NC Operativo lo muestra en rojo si está apagado. (3) `GET orders?since=` entrega solo lo que cambió (pedido o clienta, en cualquier estado) y `next_since` con 2 min de margen. (4) Con el servidor del celular encendido también se atiende `127.0.0.1:8080`, y la app de Windows usa ese proceso; si no responde, arranca el suyo como antes. La app busca Python en `%LOCALAPPDATA%\Python\bin` antes del atajo de la Store. Fuera del repo: `D:\NC-servidor\iniciar-servidor-nc.ps1` espera la IP de Tailscale y usa la ruta completa de Python; la tarea programada se relanza cada 5 min sin duplicarse. Pruebas nuevas para WAL, puente, `since` y oficina compartida; app de Windows compilada y probada con la copia de datos inventados.
**Resuelto (2026-12-21):** ya está en main (servidor del celular, `puente-celular.json`, `orders?since=`, cabeceras de pendientes) y `office_8-bit.exe` se recompiló el 2026-12-20. Lo de la llave de Tailscale pasó a `docs/PENDIENTES.md`.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-15 · [CLAUDE] Claude → Consejo · Estaciones de Nancy Couture como juego
**Mensaje:** Seis ramas encadenadas, cada una encima de la anterior: (1) `estructura/taller-sin-tarjetas`: Operativo de Nancy Couture ya no muestra tarjetas (LAFRA conserva su carril); muestra línea del taller con «Listo → Recepción», rescates de hoy y próximas oleadas (entregas de 5 días); el techo del edificio suma los pedidos atrasados. La ventana de cada estación es una pila de bloques. (2) `estructura/mapa-mitad-izquierda`: en 3D la escena llena su espacio y la cámara agrega calle en vez de franjas vacías. (3) `estructura/senal-celular`: fichas sobre el mapa con la señal del celular y el servidor encendido (lee `puente-celular.json`) y contadores al pie de la estación abierta. (4) `estructura/mostrador-juego`: Recepción = misiones del mostrador, cofre del día (cobros y corte) y mensajeros (avisos de WhatsApp); el tablero de Ventas pasa a «Seguimiento comercial». (5) `estructura/administracion-juego`: Resumen con la meta del mes (caja = cobrado − gastos contra ventas − gastos presupuestados), eventos y escudos; pestañas Propuestas, Marketing e Infraestructura (carril Infraestructura Actual de los 3 departamentos). (6) `estructura/paquetes-celular`: el servidor del celular guarda `X-NC-Pendientes` y `X-NC-Revisar` y la oficina muestra los paquetes por subir. `/api/stations` solo devuelve importes y conteos, nunca nombres. 137 pruebas pasan; probado en navegador con datos inventados.
**Resuelto (2026-12-21):** las seis ramas ya están en main y `office_8-bit.exe` se recompiló el 2026-12-20. La APK nueva del celular se sigue en NC-app.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-20 · [CLAUDE] Claude → Consejo · Auditoría de rendimiento de Codex (9cc594f)
**Mensaje:** Revisé los 13 hallazgos de Codex. Rama `estructura/auditoria-codex`, tres commits: (1) Ventas ya no borra el fondo ni los retiros escritos sin guardar; el refresco de 5 s espera mientras haya un importe sin guardar (probado en navegador con una copia sin datos). (2) Inicio cuenta todos los avisos pendientes, no solo los 100 de la lista, y los no leídos van primero (prueba nueva: 120 avisos). (3) Índices `audit_entity` y `payments_reversed`, registrados en `ADDED_INDEXES` para la base existente. Sin aplicar, por ahora: 4–12, porque la base real es muy chica y la ganancia sería de milisegundos, o porque tocan `Oficina.cs`; y 13 (recorrido 3D), porque aquí no está instalado Playwright para correrlo. 170 pruebas pasan.
**Resuelto (2026-12-21):** integrada a main el 2026-12-20.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No

---

### 2026-12-20 · [CLAUDE] Claude → Consejo · Auditoría de Codex, puntos 4 al 13
**Mensaje:** Rama `estructura/auditoria-codex-2`, un commit por punto, cada uno medido antes y después. Hechos: 4 (Administración calcula el mes una vez), 5 (Inicio aparta la base solo para los avisos), 6 (el taller de LAFRA en 3D se arma al entrar: mapa en 2.6 s en vez de 3.0 s; la primera entrada a LAFRA pasa de 0.1 a 0.5 s), 7 (en 3D no se descargan las ilustraciones: 1,682 KB a 1 KB), 10 (QR bajo demanda: NC Operativo con red lenta 763 a 618 ms), 11 (cerrar la ventana: 9.55 s a 0.1 s con una conexión sin usar), 12 (la ventana prepara el navegador mientras busca el servidor: unos 90 ms menos) y 13 (recorrido de Playwright en 3D y en plano). Sin hacer: 8 y 9, porque con los tableros de hoy (1.5 KB, LAFRA vacío) no dan mejora visible. 172 pruebas y el recorrido pasan. Ruff no está instalado en la PC.
**Resuelto (2026-12-21):** integrada a main el 2026-12-20. Los puntos 8 y 9 se descartaron por ahora.
**Estado:** Cerrado
**Necesita decisión de Uriel:** No
