# OFFICE 8-BIT

Oficina virtual de Nancy Couture para Windows, con mapa, departamentos y tablero de Marketing.

El código está en el [repositorio público de GitHub](https://github.com/99uriel/office-8-bit).

Para retomar el proyecto en otro chat, empieza por el [contexto breve y los pendientes](docs/README.md).

## Arquitectura

| Ubicación | Uso |
| --- | --- |
| `project_state.json` | Estado maestro de Nancy Couture. Contiene la paleta, los carriles, las tarjetas por departamento y los roles de los agentes. |
| `LAFRA/project_state.json` | Tarjetas y fichas de clientes de LAFRA. Se crea al guardar el primer cambio. |
| [`web/styles.css`](web/styles.css) | Variables CSS globales de la paleta Couture Luxury. Las vistas web del proyecto pueden cargar esta hoja para usar los mismos colores. |
| [`server.py`](server.py) y [`server/`](server/) | Arranque de la oficina y servidor HTTP local. [`boards.py`](server/boards.py) contiene las reglas de los tableros y [`config_store.py`](server/config_store.py) gestiona los archivos JSON y sus respaldos. |
| [`operativo/`](operativo/) | Servicios y esquema SQLite de NC Operativo. |
| [`docs/`](docs/) | Guías de instalación, operación y seguimiento. |
| [`web/index.html`](web/index.html) | Mapa de negocios, vista interior y paneles de tarjetas por estación. |
| [`web/board.css`](web/board.css) | Estilos de las vistas, las transiciones y el tablero con la paleta Couture Luxury. Los diálogos y Marketing cargan [`web/office-panels.css`](web/office-panels.css). |
| [`web/app.js`](web/app.js) | Coordina la navegación y las tarjetas a través de la API local. |
| [`web/office.js`](web/office.js) y [`web/office-editor.js`](web/office-editor.js) | Configuración compartida, fichas de negocio y editor del mapa y del interior. |
| `office_config.json` | Configuración local que se crea al guardar cambios visuales o datos del negocio. |
| `office-assets/` | Ilustraciones que se cargan desde el editor. |
| [`web/oficina-3d/`](web/oficina-3d/) | Oficina en 3D: el mapa y los interiores de Nancy Couture y LAFRA dibujados en tiempo real con código, sin imágenes, con su gente trabajando, peatones y autos. |
| [`web/vendor/three.min.js`](web/vendor/three.min.js) | Biblioteca three.js 0.187.0 (licencia MIT, en [`web/vendor/THREE-LICENSE.txt`](web/vendor/THREE-LICENSE.txt)) que dibuja la oficina en 3D. |
| [`web/mapa-lafra.jpg`](web/mapa-lafra.jpg) | Ilustración del mapa exterior de los tres negocios. Se usa si la computadora no puede dibujar en 3D. |
| [`web/interior-nc.png`](web/interior-nc.png) | Interior de Nancy Couture con sus tres estaciones, con fondo transparente. |
| [`web/interior-lafra.png`](web/interior-lafra.png) | Interior del taller de LAFRA, con fondo transparente. |
| `web/map-motion.*`, `web/interior-motion.*` | Animaciones del mapa y de las personas de los interiores cuando no hay 3D. |
| [`web/map-zoom.js`](web/map-zoom.js) | Acercamiento con la ruedita, el arrastre, el pellizco y los botones. |
| `Escritorio/office_8-bit.exe` | Aplicación de Windows. Se genera al compilar. |
| [`iniciar_tablero.bat`](iniciar_tablero.bat) | Abre la aplicación de escritorio desde la raíz del proyecto. |
| `Ventas/` | Materiales y avances de ventas. |
| `Marketing/` | Materiales, análisis y campañas de marketing. |
| `Propuestas/` | Documentos y borradores de propuestas. |

## Preparar una copia del repositorio

Abre PowerShell en la raíz de la copia. Para inicializar el archivo maestro con los carriles y departamentos vacíos, ejecuta este comando.

```powershell
if (-not (Test-Path -LiteralPath 'project_state.json')) {
    Copy-Item -LiteralPath 'project_state.example.json' -Destination 'project_state.json'
}
```

Para compilar la aplicación de escritorio en Windows x64, ejecuta el siguiente comando. El script descarga el SDK oficial de WebView2 de la versión indicada y compila el ejecutable en `Escritorio`.

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\Escritorio\compilar.ps1
```

Los datos de trabajo, la configuración local, las credenciales y los reportes pertenecen a cada instalación. La plantilla inicial trae únicamente la estructura del estado maestro.

## Abrir la oficina en Windows

Abre `Escritorio/office_8-bit.exe` con doble clic. También puedes usar [iniciar_tablero.bat](iniciar_tablero.bat) desde la raíz. La oficina abre en el mapa de negocios dentro de su propia ventana.

La aplicación de Windows x64 usa Python 3 y el runtime de Microsoft Edge WebView2. Inicia el servidor local en un puerto libre y lo cierra al salir de la ventana. Mantén la carpeta `Escritorio` dentro del proyecto para que el ejecutable encuentre los archivos compartidos.

### Abrir la oficina al iniciar sesión en Windows

Con la aplicación ya compilada, abre PowerShell en la raíz del proyecto y ejecuta esto una vez con tu usuario de Windows.

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\Escritorio\iniciar-con-windows.ps1
```

Se agrega el acceso directo **OFFICE 8-BIT** a la carpeta Inicio de tu usuario. Al iniciar sesión, Windows ejecuta el mismo `iniciar_tablero.bat` que usas para abrir la oficina. Para desactivarlo, abre `shell:startup` desde **Win + R** y elimina el acceso directo **OFFICE 8-BIT**. Si cambias la carpeta del proyecto, vuelve a ejecutar el comando desde la nueva ubicación. [Aplicaciones de inicio en Windows](https://support.microsoft.com/es-es/windows/experience/startup-boot/configure-startup-applications-in-windows)

## Abrir en el navegador

Para usar la versión web, ejecuta estos comandos en PowerShell.

```powershell
python server.py
```

Con el servidor en marcha, abre el [tablero de Nancy Couture](http://127.0.0.1:8080). Puedes detener el servidor con `Ctrl+C` en la terminal.

## Prueba de recorrido en Windows

Con Git y Microsoft Edge instalados, ejecuta desde la raíz del repositorio en el entorno de Python que uses para pruebas.

```powershell
python -m pip install -r requirements.txt "playwright==1.65.3"
python -B tests/smoke_nc_operativo.py
```

La prueba crea una cuenta ficticia y recorre **Mapa → Nancy Couture → Taller → NC Operativo**. Usa una copia temporal del proyecto con datos de ejemplo y cierra su servidor al terminar.

## Mapa de negocios

Selecciona **Nancy Couture** para entrar al showroom o **LAFRA** para ver su taller; también puedes hacer clic directamente en el edificio. **LIFIORE** muestra el estado «Próximamente». La ruta superior te lleva de vuelta al interior o al **Mapa**. Para acercar o alejar, gira la ruedita del mouse sobre la escena, pellizca en pantallas táctiles o usa los botones **+**, **−** y **↺** de la esquina; con la escena acercada, arrástrala para moverte. Los letreros conservan su tamaño en cualquier pantalla. En 3D la escena llena todo su espacio, también con un panel abierto: en vez de dejar franjas vacías, muestra más calle; las ilustraciones planas conservan su proporción.

La oficina se dibuja en 3D en tiempo real: al acercar no se pixela, el día y la noche cambian la luz con el botón de sol y luna, y al entrar a un negocio la cámara vuela hasta él y lo abre por el frente, como casa de muñecas, con la calle y los vecinos alrededor. Dentro de cada cuarto, haz clic en la zona o en su letrero para abrir la estación. Si la computadora no puede dibujar en 3D, o si se sube una ilustración propia con el editor, esa vista usa la ilustración. En escritorio, el panel de cada estación se abre junto al interior y **Ampliar** le da más espacio. En pantallas estrechas, el panel aparece debajo de la ilustración.

| Estación | Panel de trabajo |
| --- | --- |
| Recepción | **Mostrador**: misiones con los pedidos listos por cobrar o entregar, el **Cofre del día** (cobros de hoy y estado del corte de caja) y los **Mensajeros** (avisos de WhatsApp pendientes). **Seguimiento comercial** abre los cuatro carriles de Ventas (CRM). |
| Operativo | Los pedidos del taller: etapas, atrasados y entregas de hoy. En Nancy Couture no muestra tarjetas; en LAFRA, el carril Infraestructura Actual de cada departamento. |
| Administración | **Resumen**: la meta del mes (caja = cobrado − gastos, contra la meta del presupuesto de NC Operativo), lo vendido y lo que falta cobrar, las misiones de la semana (propuestas que vencen y tareas de Marketing), los eventos (corte pendiente, efectivo fuera del corte, presupuesto por agotarse) y los escudos (respaldo de hoy y segunda copia). **Propuestas** y **Marketing** abren sus tableros; **Infraestructura** reúne el carril Infraestructura Actual de los tres departamentos. |

En LAFRA, el entrepiso abre **Administración y Marketing** con acceso a Propuestas. Los puestos de herrería y soldadura a la izquierda abren **Operativo**. La mesa de planos abajo a la derecha abre **CRM y cartera de clientes**, donde se pueden guardar el nombre, teléfono, correo y notas de seguimiento de cada ficha.

El mapa de cada negocio cuenta las tarjetas de **Proyectos Pendientes** y **Cosas por Modificar**; el de Nancy Couture suma además los pedidos atrasados. Recepción o CRM muestra el conteo de Ventas y Administración suma los de Marketing y Propuestas. Los conteos se actualizan después de guardar, al volver a la pestaña y cada diez segundos mientras la página está visible.

En el cuarto de Nancy Couture, una burbuja sobre cada letrero avisa lo que urge: propuestas que vencen en 7 días, dinero por cobrar en pedidos listos y pedidos atrasados. Al abrir la estación, su ventana muestra la lista: **Cobrar**, **Entregar** y **Ver** abren el pedido en NC Operativo; desde la oficina no se registra dinero. Los avisos de pedidos aparecen cuando ya existe la cuenta de NC Operativo.

Arriba del mapa y del cuarto de Nancy Couture, una ficha muestra la señal del celular (en línea, hace cuánto se conectó o «sin señal» después de 24 horas) y si el servidor del celular está encendido. Con la app del celular actualizada, otra ficha dice cuántos **paquetes** (pedidos, cobros y gastos capturados en el celular) faltan por subir a la PC y cuántos rechazó la PC y esperan revisión en el celular. Si el celular lleva más de un día sin conectarse o el servidor está apagado, una nota avisa que lo capturado en el celular puede no estar todavía en la PC. Al pie del cuarto aparecen los contadores de la estación abierta.

El mapa y los interiores usan un área de navegación de 1376 × 768. Cuando están disponibles el fondo limpio y los recortes, el mapa anima sus cinco autos y doce peatones; si falta un recurso, se muestra la ilustración completa. Los interiores de Nancy Couture y LAFRA son cuartos recortados sobre el color del tema; sus once personas se mueven en sus puestos y en LAFRA brillan la fragua y la chispa de soldadura. Los recortes se descargan la primera vez que entras a cada local; si falta alguno, o subes otra ilustración con el editor, se muestra la ilustración completa. La oficina cambia a tema claro a las 07:00 y a oscuro a las 19:00, según el reloj de la PC, y el mapa pasa de día a noche con ella. El botón de sol y luna, en la esquina superior derecha, cambia el tema en cualquier momento; esa elección dura hasta el siguiente cambio de las 07:00 o las 19:00. Cada negocio usa su paleta: Nancy Couture en marfil, espresso y oro, y LAFRA en blanco, marino, azul y dorado. Mantén la proporción y el encuadre al sustituir las imágenes para conservar la alineación de las zonas clicables.

## NC Operativo

En Nancy Couture, **Operativo → NC Operativo** abre pedidos, prendas, agenda, cobros y entregas. En **Recepción → Ventas y clientes**, NC Admin consulta esos mismos registros. Revisa la guía para crear la primera cuenta, configurar el taller, usar HTTPS privado y respaldar los datos. [Guía de NC Operativo](docs/operativo.md)

## Editar la oficina

Abre el menú **⋯** de la barra superior y selecciona **Editar oficina**. Selecciona un negocio o una estación para cambiar su nombre, texto, posición y área clicable. Cada vista acepta una ilustración PNG de 1376 × 768 píxeles y permite recuperar la original. En el mapa exterior puedes editar también la dirección, el enlace público de Facebook y los identificadores para las conexiones.

El editor guarda los ajustes en `office_config.json` con una revisión, un bloqueo exclusivo y reemplazo atómico. Si dos ventanas editan a la vez, la segunda recibe un aviso para volver a abrir el editor. Los tableros y sus alertas se alimentan del archivo de estado de cada negocio.

## Respaldar la oficina

En el menú **⋯**, abre **Respaldos de la oficina** y elige la configuración del mapa, un tablero o los reportes manuales de Marketing. **Respaldar ahora** guarda una copia en esta computadora. Los guardados normales conservan la copia manual. **Restaurar respaldo** pide confirmación antes de sustituir los datos elegidos. Si aún no hay copia manual, usa el último respaldo automático.

Esas copias quedan en el mismo disco. Para guardar además una copia de todo en una USB o en tu nube, haz doble clic en `elegir_respaldo.bat`; los detalles están en [la guía de NC Operativo](docs/operativo.md#respaldo-y-restauración).

Para respaldar pedidos, cobros y entregas de NC Operativo, sigue el procedimiento de su base SQLite. [Guía de NC Operativo](docs/operativo.md)

## Conectar y consultar cuentas

En el menú **⋯**, abre **Datos del negocio** y elige una ficha. La dirección habilita un enlace a Google Maps sin clave ni facturación. Para un mapa incrustado, agrega el valor `src` que Google Maps genera en **Compartir → Insertar un mapa**. La Maps Embed API es una alternativa opcional que requiere habilitar facturación y restringir una clave al servicio Maps Embed, cuyo uso se ofrece sin cargo por solicitud. [Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) · [Ayuda de Google Maps](https://support.google.com/maps/answer/7101463?hl=es) · [Maps Embed API](https://developers.google.com/maps/documentation/embed/quickstart)

### Facebook

Guarda el ID de una **Página de Facebook** en el editor. Usa un token de esa Página emitido por Meta para una cuenta con acceso a ella. Las vistas, el alcance y la audiencia requieren `read_insights` y `pages_read_engagement`. Para obtener el token mediante la lista de Páginas administradas se usa `pages_show_list`. El conteo de conversaciones requiere además el acceso de mensajería aplicable, incluido `pages_messaging`. Meta puede limitar ciertas métricas por permisos y tamaño de la audiencia. [API de Páginas](https://developers.facebook.com/documentation/pages-api/overview) · [Page Insights](https://developers.facebook.com/docs/graph-api/reference/insights/) · [API de conversaciones](https://developers.facebook.com/docs/graph-api/reference/page/conversations/)

La ficha muestra visualizaciones y alcance de 28 días, seguidores y los desgloses agregados que Meta devuelva. La actividad resume comentarios y reacciones de hasta 10 publicaciones recientes y conversaciones sin leer de hasta 25 conversaciones consultadas. Los avisos opcionales funcionan por consulta periódica mientras la oficina está abierta. Los resultados dependen de las métricas y permisos que devuelva la Página.

### Google Business Profile

Guarda el ID numérico de la ubicación de Google Business Profile en el editor. El proyecto de Google necesita acceso aprobado a Business Profile APIs y un cliente OAuth que haya recibido autorización de la cuenta administradora con el alcance `https://www.googleapis.com/auth/business.manage`. **Consultar rendimiento** muestra 28 días de impresiones en Búsqueda y Maps, clics al sitio y al botón de llamada, y solicitudes de indicaciones. [Requisitos de Google](https://developers.google.com/my-business/content/prereqs) · [OAuth](https://developers.google.com/my-business/content/implement-oauth) · [API de rendimiento](https://developers.google.com/my-business/reference/performance/rest/v1/locations/fetchMultiDailyMetricsTimeSeries)

### Guardar credenciales en Windows

En **Administrador de credenciales → Credenciales de Windows → Agregar una credencial genérica**, usa el nombre de la tabla como destino. Escribe `Nancy Couture` como nombre de usuario y pega el valor correspondiente en el campo de contraseña. Crea una entrada por valor. La aplicación también acepta variables de entorno con esos mismos nombres para sesiones de desarrollo.

| Credencial genérica | Valor |
| --- | --- |
| `NANCY_FACEBOOK_TOKEN_NANCY_COUTURE` | Token de Página de Nancy Couture. Para los otros negocios, usa `NANCY_FACEBOOK_TOKEN_LAFRA` o `NANCY_FACEBOOK_TOKEN_LIFIORE`. |
| `NANCY_GOOGLE_BUSINESS_CLIENT_ID` | ID del cliente OAuth autorizado para Business Profile. |
| `NANCY_GOOGLE_BUSINESS_CLIENT_SECRET` | Secreto del cliente OAuth. |
| `NANCY_GOOGLE_BUSINESS_REFRESH_TOKEN` | Token de actualización de la cuenta administradora. |
| `NANCY_GOOGLE_MAPS_EMBED_KEY` | Clave opcional y restringida a Maps Embed API. Google la recibe al mostrar el mapa. |

## Tablero de Marketing

Entra a **Nancy Couture → Estudio → Marketing**. **Resultados** reúne las cifras de Facebook, del Perfil de Empresa en Google y los pendientes de Marketing. **Actualizar** consulta las cuentas configuradas. **Plan de trabajo** abre los carriles de tarjetas del departamento.

Cuando una cuenta aún no devuelve métricas, usa **Registrar cifras** para capturar las de un reporte de 28 días. Selecciona la plataforma y la fecha de cierre. Deja en blanco las métricas que el reporte no incluye y escribe `0` cuando la fuente confirme cero. El tablero indica si usa cifras de la cuenta o el último registro manual de esa fuente. Los avisos de actividad de Facebook requieren acceso a Meta.

La primera captura crea `Marketing/reportes.json` para Nancy Couture o `LAFRA/Marketing/reportes.json` para LAFRA. Puedes volver a seleccionar la misma plataforma y fecha para corregir un registro. Las tareas de Marketing usan el tablero de cada negocio.

### Campaña de la semana

**Campaña** (solo Nancy Couture) es una misión de tres tarjetas. La barra de arriba muestra el paso y la racha de semanas seguidas con una campaña mandada a Facebook.

1. **Recomendación de publicidad.** **Recomendar publicidad** lee las cifras de NC Operativo de los últimos 60 días: el servicio que más creció, cuántas clientas que contestaron la encuesta llegaron por Facebook, lo que más valoran y el día con menos pedidos nuevos. No usa nombres ni teléfonos. Propone qué promover y el día y la hora para publicar. Ollama redacta la descripción si está instalado; si no, se usa una plantilla. Se descarta cualquier texto con precios, descuentos, porcentajes o teléfonos. Puedes **Editar texto**, pedir **Otra idea** y agregar una foto JPEG o PNG de hasta 4 MB.
2. **Aprobación.** La oficina revisa que el texto no tenga precios, descuentos, teléfonos ni el nombre completo de una clienta registrada. Para aprobar, marca que leíste el texto y, si hay foto, que es del taller. Queda anotado quién aprobó y cuándo. **Pedir cambios** regresa a la tarjeta 1.
3. **Publicación en Facebook.** Elige el día y la hora y pulsa **Programar**, o **Publicar ahora**. Facebook guarda la publicación programada y la publica aunque la PC esté apagada. Se programa entre 10 minutos y 30 días adelante. Si Facebook no responde, revisa la página antes de reintentar para no publicar dos veces.

Para publicar, el token de la Página (`NANCY_FACEBOOK_TOKEN_NANCY_COUTURE`) necesita el permiso `pages_manage_posts` y el ID de la página debe estar en **Datos del negocio**. La campaña se guarda en `Marketing/campana.json` y la foto en `Marketing/campana-fotos/`. Ambos quedan fuera de Git.

#### Claude escribe la publicidad (sin costo)

En Claude Code dentro de esta PC (con el plan de Claude que ya pagas, sin la API), escribe `/publicidad`. Claude lee las cifras, te propone tres textos y deja el que elijas en la tarjeta 1 con la etiqueta **Escrito por Claude**. Tú lo apruebas y lo publicas en la oficina: Claude no aprueba ni publica.

Claude usa el comando `o8b`, que también puedes usar tú en una terminal, en la carpeta de la oficina:

| Comando | Qué hace |
| --- | --- |
| `python o8b.py campana cifras` | Cifras de 60 días, sin nombres ni teléfonos, la sugerencia de la oficina y las reglas del texto. |
| `python o8b.py campana ver` | Paso de la misión, racha y campaña abierta. |
| `python o8b.py campana proponer --archivo texto.txt` | Deja el texto en la tarjeta 1. Acepta `--servicio` y `--cuando AAAA-MM-DDTHH:MM`, y rechaza precios, descuentos, teléfonos y nombres de clientas. |

Los tres aceptan `--json`. `proponer` no cambia una campaña ya aprobada.

#### Ollama (opcional, gratis)

Ollama es el respaldo del botón **Recomendar publicidad** cuando no se usa `/publicidad`; no hace falta si Claude escribe los textos. Corre un modelo de lenguaje en esta misma PC; la oficina solo le habla en `http://127.0.0.1:11434` y le manda cifras agregadas, nunca datos de clientas.

1. Instálalo desde [ollama.com](https://ollama.com/download). Si el disco C: está lleno, crea antes la variable de entorno `OLLAMA_MODELS` con una carpeta en D:. Ahí se guardan los modelos.
2. En una terminal: `ollama pull qwen2.5:3b` (unos 2 GB; usa unos 4 GB de memoria mientras redacta).
3. Abre la Campaña: la tarjeta 1 dice **OLLAMA LISTO**. Para usar otro modelo, crea la variable de entorno `NANCY_OLLAMA_MODEL` con su nombre (por ejemplo `llama3.2:3b`) y vuelve a abrir la oficina.

En una PC sin tarjeta de video, cada texto tarda entre 10 segundos y 2 minutos. Mientras redacta, la PC va más lenta.

## Flujo de trabajo

Cada departamento usa los mismos cuatro carriles visuales, en el orden de `swimlanes`.

1. **Infraestructura Actual** reúne recursos, procesos y entregables que ya están en uso.
2. **Proyectos Pendientes** reúne iniciativas que esperan ejecución.
3. **Cosas por Modificar** reúne cambios solicitados a elementos existentes.
4. **Cosas por Añadir** reúne elementos nuevos por incorporar.

Al crear una tarjeta, agrégala a `departments.<departamento>.cards` con un `id` único y estable, un `title` y un `swimlane` que coincida exactamente con uno de los nombres del estado maestro. Para cambiarla de carril, actualiza `swimlane` sin cambiar su `id`. Si la tarjeta referencia un archivo, usa una ruta relativa a la raíz del proyecto.

Busca tarjetas por título, nombre o folio. Puedes filtrar por carril, responsable y prioridad. Al editar una tarjeta, agrega una fecha límite y marca su prioridad si hace falta. Cada carril muestra primero las urgentes y, dentro de cada prioridad, las fechas más próximas.

## Paleta Couture Luxury

Los colores de `theme.palette` en `project_state.json` deben coincidir con las variables de `:root` en `web/styles.css`.

| Clave en el estado maestro | Variable CSS | Valor |
| --- | --- | --- |
| `primary_background` | `--primary-background` | `#F7F3EB` |
| `secondary_background` | `--secondary-background` | `#EAE0CE` |
| `text_and_accents` | `--text-and-accents` | `#392B24` |
| `highlights` | `--highlights` | `#C5AC81` |

## Colaboración entre agentes

| Agente | Responsabilidad |
| --- | --- |
| Codex | **Infraestructura y Código.** Mantiene la estructura local, las integraciones y el código del proyecto. |
| Gemini | **Analítica y Previsualización.** Analiza datos y revisa las previsualizaciones de los entregables. |
| Claude | **Redacción y Estrategia.** Prepara textos y desarrolla propuestas y planes. |

Los tres agentes consultan `project_state.json` antes de trabajar y registran ahí los cambios de sus tarjetas. La sincronización requiere acceso a la misma carpeta local. Si un agente trabaja fuera de ella, puede preparar el cambio para que un agente con acceso lo aplique siguiendo este protocolo.

### Lectura y actualización del estado

1. Para consultar el estado, lee el JSON en UTF-8 y cierra el archivo al terminar la lectura. Si Windows indica que está temporalmente ocupado, vuelve a intentar la lectura.
2. Antes de editar, adquiere un bloqueo creando `project_state.json.lock` de forma exclusiva en la raíz (`FileMode.CreateNew` con `FileShare.None` en .NET). Mantén abierto el bloqueo durante la operación. Si el archivo ya existe, espera y reintenta. Si parece abandonado, coordina con el equipo y verifica que la operación anterior haya terminado antes de retirarlo.
3. Con el bloqueo activo, vuelve a leer `project_state.json` y aplica el cambio sobre esa versión. Conserva las modificaciones ajenas y las claves del esquema. Si otro agente cambió los mismos campos de una tarjeta, libera el bloqueo y coordina la resolución antes de iniciar otra actualización.
4. Escribe el resultado en un archivo temporal único en la misma carpeta, en UTF-8. Comprueba que sea JSON válido, que se conserven los departamentos y carriles, que los identificadores sean únicos y que las tarjetas apunten a carriles válidos. Cierra el temporal y publica el cambio con `System.IO.File.Replace` para reemplazar el estado maestro de forma atómica.
5. Tras guardar, o si la operación falla, limpia el temporal si sigue presente, cierra el bloqueo y elimina `project_state.json.lock` en un bloque `finally`. Si falla el reemplazo, vuelve a leer el estado maestro antes de reintentar.

Mantén el entorno con un presupuesto de **$0 MXN**. Usa herramientas locales o gratuitas que no carguen dinero ni consuman créditos del usuario.
