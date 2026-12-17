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
