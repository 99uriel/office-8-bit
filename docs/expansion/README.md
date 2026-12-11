# Expansión de OFFICE 8-BIT (O8B) — 2027

Office 8Bit deja de ser solo la oficina de los negocios que administra y pasa a ser una organización con tres unidades de negocio sobre una infraestructura compartida. Esta carpeta documenta la arquitectura **antes** de programar.

> El repositorio es público. Aquí solo hay arquitectura y especificaciones genéricas. Precios, nombres de clientes, cifras y planes comerciales viven en la carpeta local `Direccion O8B/`, que Git ignora.

## Documentos

| Archivo | Contenido |
| --- | --- |
| [arquitectura.md](arquitectura.md) | Núcleo compartido, qué se reutiliza, datos, accesos, nomenclatura, mapa e integración entre unidades. |
| [content-studio.md](content-studio.md) | Módulos, flujo de producción, expediente universal de creadores y especificación de los tres portafolios. |
| [sales-crm.md](sales-crm.md) | Esqueleto del CRM de captación: asesores, prospectos, embudo, citas y comisiones. |
| [backlog.md](backlog.md) | Backlog priorizado, riesgos, decisiones pendientes y oportunidades. |

## Unidades de negocio

| Unidad | ID interno | Qué hace |
| --- | --- | --- |
| O8B HQ | `hq` | Dirección general de O8B: clientes, contratos, cobros, gastos, rentabilidad, agenda y autorizaciones. No es un cliente. |
| O8B Business Management | `gestion` | Administración de negocios (lo que ya existe: Nancy Couture, LAFRA). |
| O8B Content Studio | `contenido` | Marca personal, portafolios, guiones, edición, calendario y analítica de redes. |
| O8B Sales | `captacion` | Prospección, CRM, seguimiento y citas para vendedores. |

`ventas` no se usa como ID porque ya es un departamento de los tableros y la carpeta de datos `Ventas/`.

## Principios

1. **Un expediente por cliente**, muchos servicios contratados. Contratar otra unidad agrega un servicio, no un expediente nuevo.
2. **Clientes externos y proyectos internos se distinguen** desde el expediente. Los internos no generan ingresos ni cuentas por cobrar.
3. **Lo potencial no es ingreso.** Un servicio solo genera cargos cuando su estado es `activo`.
4. **Datos de cada negocio separados.** Los datos de un negocio administrado (por ejemplo, la base de NC Operativo) nunca se mezclan con las finanzas de O8B. HQ registra lo que O8B cobra, no lo que vende el cliente.
5. **No duplicar.** Lo que sirve a dos unidades (expedientes, autorizaciones, agenda, archivos, finanzas) vive en el núcleo.
6. **Mismo stack:** Python estándar, SQLite, HTML/JS sin compilador, presupuesto $0 en herramientas.
7. **El mapa no se rediseña:** las nuevas sedes usan edificios que ya existen en el mapa 3D.
8. **Nada se publica sin autorización registrada** del dueño del contenido.
