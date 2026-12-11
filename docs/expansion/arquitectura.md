# Arquitectura de la expansión

## 1. Qué ya existe y se reutiliza

| Pieza actual | Dónde | Cómo se reutiliza |
| --- | --- | --- |
| Servidor HTTP con lista de hosts, CSP, bloqueo y escritura atómica | `server/__init__.py`, `server/config_store.py` | Las rutas nuevas (`/api/hq/...`) se montan igual que `/api/stations`. |
| Tableros con carriles, responsable, fecha y urgencia | `server/boards.py` | Tareas y proyectos de HQ, Content Studio y Sales son tableros. No se programa otro gestor de tareas. |
| Fichas de contacto del CRM de LAFRA | `boards.py` (`CONTACT_FIELDS`) | Muestra de lo que pide el CRM. Se queda como está; el CRM de Sales es una base propia. |
| Almacén SQLite con migraciones al abrir, índices y bitácora (`audit`) | `operativo/operativo_store.py`, `operativo_schema.sql` | El mismo patrón para la base de O8B: esquema en `.sql`, migraciones idempotentes, bitácora. |
| Respaldo diario y segunda copia en ZIP | `operativo/operativo_backup.py` | Se registra la base de O8B en el mismo respaldo. |
| Finanzas: gastos por categoría, presupuestos mensuales, reportes por periodo, Excel | `operativo_finance.py`, `operativo_reports.py`, `operativo_xlsx.py` | Base para ingresos/egresos de HQ y la exportación a Excel. |
| Mensajes de WhatsApp con plantillas (sin API) | `operativo_messages.py` | Mismo enfoque para seguimiento de prospectos y aviso a creadores: el sistema prepara el texto y la persona lo envía. |
| Credenciales en el Administrador de credenciales de Windows | `server/office_secrets.py` | Tokens de Meta o TikTok, si algún día se usan. Nunca en el repositorio. |
| Lectura de Facebook Insights | `server/office_integrations.py` | Base para la analítica de creadores (Instagram usa la misma Graph API de Meta). |
| Resumen y burbujas por estación | `operativo_stations.py`, `web/estaciones.js` | Indicadores de HQ y alertas de Content Studio y Sales. |
| Mapa 3D, edificios genéricos, zonas clicables, letreros | `web/oficina-3d/mapa.js`, `kit.js` | Las sedes nuevas reutilizan edificios existentes del mapa (sección 5). |
| Generar imágenes y PDF con Edge sin ventana | Herramienta ya usada en sesiones anteriores | Portafolios en PDF a partir de una plantilla HTML, $0. |

## 2. Hallazgo importante: el acceso a la oficina depende de la base de Nancy Couture

Hoy la oficina se abre con la cuenta **administradora de NC Operativo**, guardada en la base de Nancy Couture. Eso funciona mientras O8B administra un solo negocio, pero no sirve para HQ:

- Las finanzas de O8B no deben quedar detrás de una cuenta que vive en los datos de un cliente.
- Si Nancy o su personal tuvieran una cuenta administradora, podrían ver HQ.

**Propuesta:** HQ tiene su propia cuenta de dueño en la base de O8B (`Datos O8B/o8b.sqlite3`), con el mismo esquema de sesiones y contraseñas que NC Operativo. Las rutas `/api/hq/...` exigen esa sesión. La oficina y los negocios siguen funcionando como hoy. Requiere decisión (ver backlog, D1).

## 3. Núcleo compartido de datos

Una base SQLite nueva, `Datos O8B/o8b.sqlite3` (carpeta ignorada por Git), con esquema en `o8b/o8b_schema.sql`. Tablas del núcleo, en lenguaje sencillo:

| Tabla | Qué guarda | Notas |
| --- | --- | --- |
| `parties` | Expediente maestro: persona, negocio o proyecto. | `kind`: `cliente`, `proyecto_interno`, `asesor`, `prospecto_o8b`. Un solo registro aunque contrate varias unidades. |
| `services` | Catálogo de O8B: administración, portafolio Basic/Plus/Pro, paquetes de contenido, captación. | Precio de lista y unidad (`gestion`, `contenido`, `captacion`). |
| `engagements` | Servicio contratado por un expediente. | Estado: `propuesta` → `negociacion` → `activo` → `pausado` / `terminado` / `rechazado`. Precio pactado, periodicidad, fechas. |
| `quotes` | Cotizaciones con sus partidas. | Una cotización aceptada crea o activa un `engagement`. |
| `contracts` | Contrato o acuerdo y su archivo. | Ruta al archivo, fecha de firma, vigencia. |
| `charges` | Cargos: mensualidad, pieza, comisión. | Solo se generan para `engagements` activos. Saldo = cargos − cobros. |
| `receipts` | Cobros recibidos. | Liga a uno o más cargos. |
| `expenses` | Egresos de O8B. | Categoría (tecnología, publicidad, directo), unidad o «compartido», moneda. |
| `fx_rates` | Tipo de cambio del día del gasto en USD. | Las suscripciones se capturan en USD y se convierten con el tipo registrado. |
| `time_entries` | Tiempo invertido por servicio. | Para calcular rentabilidad real por hora. |
| `approvals` | Autorizaciones y aprobaciones. | Quién autorizó qué (publicar, usar imagen, gestionar cuenta), fecha, evidencia, vigencia. |
| `events` | Agenda única (citas, entregas, grabaciones, publicaciones). | Cada unidad escribe aquí; cada vista filtra. |
| `files` | Biblioteca de archivos por expediente. | Guarda rutas a `Datos O8B/archivos/<expediente>/`, no el archivo dentro de la base. |
| `ai_activity` | Actividades de las IAs. | Qué agente, qué tarea, resultado, si requirió autorización. |
| `audit` | Bitácora. | Igual que NC Operativo. |

Tablas de cada unidad (detalle en sus documentos): `creator_profiles`, `brand_kits`, `portfolios`, `content_items` para Content Studio; `advisors`, `leads`, `lead_stages`, `appointments`, `deals`, `commissions` para Sales.

**Regla de oro contable:** los indicadores de ingresos solo suman `charges` de expedientes `cliente`. Los proyectos internos registran tiempo y gastos (para saber cuánto cuestan) pero nunca ingresos.

## 4. Nomenclatura

Se sigue la convención de O8B: carpetas y archivos en español, `carpeta/carpeta_tema.py`, IDs en minúsculas con guion.

| Código provisional | Nombre O8B | Dónde vive |
| --- | --- | --- |
| CS01 Client Management | Expedientes | Núcleo (`o8b/o8b_expedientes.py`). Compartido con Sales y HQ. |
| CS02 Brand Identity | Identidad de marca | `contenido/contenido_marca.py` |
| CS03 Portfolio Studio | Portafolios | `contenido/contenido_portafolios.py` + plantillas en `contenido/plantillas/` |
| CS04 Content Research | Investigación | `contenido/contenido_investigacion.py` |
| CS05 Content Strategy | Estrategia | `contenido/contenido_estrategia.py` |
| CS06 Script Studio | Guiones | `contenido/contenido_guiones.py` |
| CS07 Media Library | Biblioteca | Núcleo (`files`). Compartida. |
| CS08 Video Studio | Edición | `contenido/contenido_video.py` (herramientas locales) |
| CS09 Content Approval | Aprobaciones | Núcleo (`approvals`). Compartida. |
| CS10 Content Calendar | Calendario | Núcleo (`events`) con vista de contenido. |
| CS11 Social Publisher | Publicación | `contenido/contenido_publicacion.py` (manual al inicio) |
| CS12 Content Analytics | Analítica | `contenido/contenido_analitica.py` |
| CS13 Campaign Manager | Campañas | `contenido/contenido_campanas.py` |
| CS14 Financial Control | Finanzas | HQ (`hq/hq_finanzas.py`). Compartida. |

Cinco de los catorce módulos (CS01, CS07, CS09, CS10, CS14) pasan al núcleo o a HQ porque Sales también los necesita.

## 5. Representación en el mapa

El mapa 3D ya tiene edificios vecinos genéricos (`edificio(...)` en `crearMapa`). Las sedes nuevas **convierten edificios existentes** en zonas clicables con letrero, sin moverlos, sin dibujar otros y sin cambiar colores ni estilo. LIFIORE se queda como está.

| Sede | Edificio actual | Por qué |
| --- | --- | --- |
| **O8B HQ** | El que está detrás de los negocios, en la misma manzana (`x: -11.5, z: -12.5`, 9.5 de alto). | Comparte manzana con los negocios que administra: es la «casa matriz». Visible desde la vista inicial. |
| **Content Studio** | El más alto del mapa (`x: -31, z: -31`, 14 de alto) o el de `x: -31, z: -14` (13 de alto). | Torre de varios pisos para la idea de «un piso por cliente». |
| **O8B Sales** | Local con tienda azul frente a LIFIORE (`x: 31, z: -2`) o el ancho de `x: 22, z: -31` con tienda. | Planta baja con escaparate, parece agencia o despacho comercial. Mientras no opere, muestra «Próximamente», como LIFIORE. |

Lo que cambia en código, en orden: una `zona(...)` por sede en `mapa.js`; su ID en `BUSINESSES` (`server/office_layout.py`) y en `web/office.js`; su panel en `web/app.js`. Los interiores 3D vienen después: mientras tanto, entrar a la sede abre su panel de trabajo, como hoy se abre una estación.

### Alternativas para el edificio de Content Studio

| Opción | Cómo se ve | A favor | En contra |
| --- | --- | --- | --- |
| A. Un piso por cliente | Cada piso tiene el nombre del cliente. | Muy claro, se ve la cartera crecer. | Con más de 5 clientes no caben letreros; cada alta cambia el dibujo. |
| B. Estudio compartido con «sets» | Una sola planta con camerinos por cliente. | Representa que las herramientas son las mismas. | Pierde la idea del cliente con espacio propio. |
| **C. Mixta (recomendada)** | Planta baja = producción compartida (estaciones: Investigación y guiones, Edición, Calendario y publicación). Pisos = expedientes. El edificio muestra un número fijo de pisos; un directorio tipo elevador lista a todos. | Herramientas únicas abajo, identidad propia arriba; escala a cualquier número de clientes sin redibujar. | El directorio es una lista, no un dibujo por cliente. |

### Estaciones propuestas

- **HQ:** `hq-direccion` (indicadores generales y autorizaciones), `hq-finanzas` (ingresos, egresos, cuentas por cobrar, rentabilidad), `hq-clientes` (expedientes, cotizaciones, contratos, servicios), `hq-agenda` (agenda, tareas, actividad de las IAs).
- **Content Studio:** `contenido-produccion`, `contenido-calendario`, `contenido-directorio` (pisos).
- **Sales:** `captacion-crm`, `captacion-citas`, `captacion-asesores`.

## 6. Integración entre unidades

```
Content Studio ──(piezas aprobadas)──▶ Sales ──(citas, ventas)──▶ HQ
      │                                   │                         ▲
      └────────(tiempo, gastos, cargos)───┴─────────────────────────┘
```

Ejemplo con un asesor de autos:

1. El asesor tiene **un expediente** (`parties`, `kind: asesor`) con dos servicios: `captacion` y, si lo contrata, contenido.
2. Content Studio produce una pieza promocional; el asesor la **autoriza** (`approvals`) y queda en la biblioteca.
3. Sales la usa en su campaña; cada prospecto guarda de qué pieza o campaña llegó (atribución).
4. Una venta cerrada genera una **comisión pendiente**; al cobrarla, HQ registra el `receipt`.
5. HQ calcula la rentabilidad del servicio: comisiones cobradas − publicidad − tiempo.

El mismo esquema aplica a NC o LAFRA si contratan contenido: se agrega un `engagement` a su expediente existente.

## 7. Dependencias

```
Núcleo (expedientes, servicios, autorizaciones, archivos, agenda)
  ├── HQ finanzas (cargos, cobros, gastos, rentabilidad)
  ├── Content Studio
  │     ├── Identidad de marca ── Portafolios   ← prioridad
  │     └── Investigación → Estrategia → Guiones → Edición → Aprobación → Calendario → Publicación → Analítica
  └── Sales
        └── Asesores → Prospectos → Embudo → Citas → Ventas → Comisiones
```

Nada de Content Studio ni de Sales debe programarse antes de expedientes y autorizaciones del núcleo. Los portafolios solo necesitan expediente e identidad de marca.

## 8. Datos y seguridad

- Carpeta nueva `Datos O8B/` en `.gitignore` (junto a `Datos NC/`), con `archivos/` por expediente.
- Nada de datos de clientes, precios ni nombres en el repositorio, en pruebas ni en `Consejo.md`.
- Tokens de redes sociales solo en el Administrador de credenciales de Windows (`office_secrets.py`).
- Cada publicación, uso de imagen o gestión de cuenta exige una autorización vigente en `approvals`; el sistema bloquea la acción si no existe.
- Datos de prospectos: aviso de privacidad antes de capturarlos y opción de borrarlos a petición. Ninguna base, lista ni dato de la agencia donde se trabaja actualmente.
