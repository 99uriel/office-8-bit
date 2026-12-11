# Backlog de la expansión

Se trabaja **un paso a la vez**, como indica `PLAN.md`. Cada paso es una rama y termina con la oficina funcionando. Los pasos de código piden autorización antes de empezar (esquema SQL nuevo, carpetas nuevas, cambios en el mapa).

## P0 — Mantener funcionando NC (siempre primero)

| # | Paso | Hecho cuando |
| --- | --- | --- |
| 0.1 | Atender los pendientes abiertos de NC (auditoría puntos 5–13, app móvil, respaldo en USB, segunda copia). | Cada punto cerrado o pospuesto por decisión del director. |
| 0.2 | Regla: ningún paso de la expansión cambia `operativo/`, la base de NC ni sus pantallas. | Las pruebas de NC pasan sin cambios en cada rama de la expansión. |

## P1 — Fundamentos (diciembre 2026)

| # | Paso | Depende de | Hecho cuando |
| --- | --- | --- | --- |
| 1.1 | Aprobar esta documentación y las decisiones D1–D6. | — | Decisiones anotadas en `Consejo.md`. |
| 1.2 | Expediente maestro en papel: llenar la plantilla de [content-studio.md](content-studio.md#3-expediente-universal-de-creadores-onboarding) para un proyecto interno. | 1.1 | Plantilla probada con datos reales propios. |
| 1.3 | Plantilla HTML del portafolio Basic + PDF con Edge, con datos de un proyecto interno. | 1.2 | PDF de muestra aprobado por el director. |
| 1.4 | Formulario de onboarding para el primer creador. | 1.2 | Formulario listo para enviar; nada se envía sin aprobación. |
| 1.5 | Sales: acuerdo comercial y reglas de [sales-crm.md](sales-crm.md#4-reglas-comerciales-que-deben-definirse-antes-de-operar) en borrador; confirmar permisos del empleador y de la marca. | 1.1 | Borrador revisado; permisos confirmados o el arranque se pospone. |
| 1.6 | Sales en enero sin programar: tablero de O8B con una tarjeta por prospecto y la plantilla de etapas, o una hoja de cálculo local. | 1.5 | Se puede operar el piloto mientras se programa el CRM. |

## P2 — Núcleo y HQ (enero 2027)

| # | Paso | Hecho cuando |
| --- | --- | --- |
| 2.1 | `Datos O8B/` en `.gitignore`; base `o8b.sqlite3` con esquema del núcleo (`parties`, `services`, `engagements`, `charges`, `receipts`, `expenses`, `fx_rates`, `approvals`, `events`, `files`, `audit`). | Pruebas con datos de ejemplo; respaldo diario incluye la base. |
| 2.2 | Cuenta de dueño de HQ separada de NC Operativo (D1). | Sin esa sesión, `/api/hq/*` responde 401; NC sigue igual. |
| 2.3 | Sede HQ en el mapa: zona clicable en el edificio existente, letrero, panel. | El mapa se ve igual salvo el letrero; las pruebas de recursos pasan. |
| 2.4 | HQ Clientes: expedientes, servicios contratados, estados. | Un cliente puede tener dos servicios sin duplicar expediente; internos sin cargos. |
| 2.5 | HQ Finanzas: mensualidades automáticas de servicios activos, cobros, gastos USD con tipo de cambio, cuentas por cobrar. | Reporte mensual por unidad y por cliente cuadra con los registros; Excel igual que NC. |
| 2.6 | HQ Dirección: indicadores (ingreso recurrente confirmado, por cobrar, gasto tecnológico, margen por unidad, pipeline separado de lo confirmado). | Lo potencial nunca suma en ingresos. |

## P3 — Content Studio, fase 1 (enero–febrero 2027)

| # | Paso | Hecho cuando |
| --- | --- | --- |
| 3.1 | Tablas `creator_profiles`, `brand_kits`, `portfolios` ligadas al expediente. | Se captura el expediente universal completo. |
| 3.2 | Generador de portafolios Basic y Plus desde el expediente, con bloqueo por autorización y por métricas sin fuente. | PDF generado desde la oficina; campos vacíos no aparecen. |
| 3.3 | Sede Content Studio en el mapa (opción C, decisión D3). | Planta de producción y directorio de pisos abren sus paneles. |
| 3.4 | Portafolio Pro: sitio estático exportable. | Carpeta lista para alojar; alojamiento cotizado aparte. |

## P4 — Sales, fase 1 (febrero–marzo 2027)

| # | Paso | Hecho cuando |
| --- | --- | --- |
| 4.1 | Tablas de `sales-crm.md`, cartera por asesor, embudo e historial. | Migrar el piloto del paso 1.6 sin perder datos. |
| 4.2 | Citas en la agenda única y mensajes preparados para WhatsApp. | Recordatorio de cita listo en un clic. |
| 4.3 | Comisiones → cobros de HQ. | Una comisión cobrada aparece en ingresos de la unidad `captacion`. |
| 4.4 | Sede Sales en el mapa. | Igual que 2.3. |

## P5 — Después

Guiones y calendario de contenido · aprobaciones de piezas · subtítulos y edición local · analítica por pieza y reportes mensuales · integración de métricas con API de Meta · campañas · registro de actividad de las IAs · interiores 3D de las sedes.

## Decisiones pendientes

| ID | Decisión | Recomendación |
| --- | --- | --- |
| D1 | ¿HQ con cuenta propia, separada de la cuenta de NC Operativo? | Sí. |
| D2 | ¿Qué edificios existentes serán HQ, Content Studio y Sales? | Ver [arquitectura.md §5](arquitectura.md#5-representación-en-el-mapa). |
| D3 | Distribución de Content Studio (A, B o C). | C, mixta. |
| D4 | ¿Qué es LIFIORE en el plan 2027? ¿Se queda como está? | No tocarlo hasta saberlo. |
| D5 | `validate_state` exige la paleta Couture Luxury en todo tablero. ¿HQ usa esa paleta en sus datos o se permite una paleta por sede? | Paleta por sede, sin cambiar la de NC. |
| D6 | Actualizar el reparto de agentes de `AGENTS.md` al nuevo esquema (Claude operación de O8B, Codex desarrollo, ChatGPT consultoría y auditoría). | Sí, en un paso propio. |
| D7 | Unidad de medida de tiempo y costo por hora de O8B. | Registrar tiempo real 4 semanas antes de ajustar precios. |

## Riesgos

| Riesgo | Efecto | Mitigación |
| --- | --- | --- |
| Hacer todo a la vez | NC se descuida y nada queda terminado. | P0 siempre primero; un paso por rama. |
| Mezclar datos de un cliente con las finanzas de O8B | Exposición de información entre clientes. | Bases separadas y cuenta de HQ propia. |
| Repositorio público | Precios, nombres o planes comerciales visibles para cualquiera. | Todo eso en `Direccion O8B/` (ignorado por Git). |
| Permisos del empleador o de la marca en captación | Conflicto laboral, uso indebido de marca, pérdida de la alianza. | Autorización por escrito antes de publicar; sin logos ni promociones oficiales no autorizadas. |
| Datos personales de prospectos | Incumplimiento de la ley de protección de datos. | Aviso de privacidad, mínimo de datos, borrado. |
| Atribución ambigua de ventas | Disputas por comisiones. | Acuerdo firmado y registro con fecha en el CRM. |
| Precios por debajo del tiempo real | Trabajo sin margen. | Medir tiempo (D7) y revisar precios con datos. |
| Límite de uso de las suscripciones de IA | Entregas atrasadas. | Plantillas y procesos locales; medir consumo antes de subir de plan. |
| API de redes con revisión y cambios de condiciones | Publicación o métricas que dejan de funcionar. | Operar manual primero; integrar solo con permisos aprobados. |
| Métricas no verificables en portafolios | Daño a la reputación del creador y de O8B. | Fuente y fecha obligatorias; bloqueo automático. |

## Oportunidades

- **Portafolio de muestra** con un proyecto interno para vender sin depender de datos de un cliente.
- **Portafolio como puerta de entrada:** el Basic lleva al paquete mensual (el expediente ya está capturado).
- **Venta cruzada a NC y LAFRA:** contenido para negocios que ya confían en O8B, sin expediente nuevo.
- **Content Studio alimenta a Sales:** piezas para asesores son un servicio adicional a la captación.
- **Plantillas por sector** (autos, belleza, música) reutilizables en guiones, embudos y portafolios.
