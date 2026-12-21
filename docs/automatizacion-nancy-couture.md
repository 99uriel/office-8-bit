# Automatización del local de Nancy Couture

## Qué se entrega

En **NC Operativo → Mi jornada**, una cuenta administradora puede consultar las excepciones del día, registrar decisiones y abrir el folio correspondiente. Ruta `/operativo/jornada`. En Pocket entra por **NC Operativo → Inicio de NC**. Esa vista la sirve la PC. Para importar archivos y descargar etiquetas usa el navegador. El proyecto independiente NC-app y la instalación de Windows se mantienen fuera de este cambio.

La jornada se calcula con el reloj del taller. Las cifras cambian al consultar y la vista **Hoy** se actualiza cada minuto mientras esté visible, sin cerrar detalles abiertos. La PC debe estar encendida. No hay una tarea instalada en Windows, notificaciones en segundo plano, envíos automáticos ni conexiones a la banca.

## Propuestas, implementación y criterio para aceptarlas

| N.º | Propuesta | Cómo se usa y qué se verifica |
| --- | --- | --- |
| 1 | Cobranza inteligente | **Cobranza** separa entregados de listos con saldo. Primero se atiende lo entregado, por días e importe. Al liquidar desaparece. Los saldos del taller siguen en **Ventas → Saldos**. |
| 2 | Conciliación | **Banco** compara Excel, CSV o columnas pegadas con abonos por transferencia. Solo se propone una coincidencia única de día, importe y referencia. Releer los pagos al confirmar impide registrar una coincidencia obsoleta. No cambia los cobros. |
| 3 | Preparar el corte | **Hoy** junta fondo, movimientos por método, egresos, retiros y diferencias. Quien cuenta usa el corte habitual. La autorización sigue siendo manual. Revisar diferencias y movimientos posteriores. |
| 4 | Anticipos | Un folio cancelado con pagos vigentes queda en **Cobranza**. Registrar motivo y decisión. Si corresponde devolver o aplicar, mantenerlo visible hasta comprobar el movimiento real. La retención documentada se distingue del seguimiento pendiente. No hay traspasos automáticos. |
| 5 | Margen estimado | En **Ajustes** registrar costo por hora y en **Costos** minutos e insumos por servicio. Se resta a la tarifa el material y el costo de los minutos. El histórico usa precios efectivamente contratados y costos actuales. No asumir ganancia contable. |
| 6 | Flujo | **Flujo** muestra saldos con fecha prometida desde hoy, menos compromisos planeados en ventanas de 7, 15 y 30 días. Eliminar un compromiso de la proyección no registra un gasto. Revisar aparte los vencidos. |
| 7 | Agenda por capacidad | En **Registrar venta** pulsa **Consultar cupo para estos arreglos**. El mostrador recibe la estimación sin acceder a cifras administrativas. También se pueden indicar minutos en **Taller**. Sugiere un día al cierre dentro de 31 días, según minutos disponibles y compromisos. Con tiempos sin definir no se sugiere fecha. La persona elige el compromiso final. |
| 8 | Orden diario | La lista ordena por fecha, hora y duración, enlaza al pedido e identifica responsables, prendas pendientes de asignar y revisiones. |
| 9 | Prevención de atrasos | Comparar minutos acumulados con capacidad proporcional hasta la hora de entrega. Separar atraso, falta de cupo, tiempo desconocido y pendiente de revisión. Validar el límite de cada persona antes de prometer. |
| 10 | Control por prenda | **Registrar venta** acepta números de prenda por servicio. **Ver ticket → Etiqueta interna** crea un PNG por prenda con ubicación, número y foto opcional local. El QR identifica al folio completo y exige sesión. Sigue vigente la entrega del folio completo. |
| 11 | Materiales | **Insumos** descuenta unidades estimadas por servicio terminado desde el último conteo. Al alcanzar el mínimo, propone reponer hasta el objetivo. Registrar otro conteo tras comprar. Una referencia tiene un servicio asociado. |
| 12 | Seguimiento | **Clientas** distingue nuevas, recurrentes e inactivas. Solo permite sugerir una promoción con consentimiento afirmativo registrado, sin pedidos abiertos ni deuda. Registrar el envío manual inicia la espera configurada. **Baja de promociones** registra la retirada permanente de permiso con folio y celular. Se valida el permiso de nuevo al abrir WhatsApp. La baja conserva los avisos de pedidos. |
| 13 | WhatsApp | Revisar los mensajes en **Avisos a clientas**. Una deuda de un folio listo o entregado aplaza la reseña, también si se intenta registrar desde una pantalla anterior. La persona revisa destinatario y confirma el envío. |
| 14 | Prendas sin recoger | Tramos de 3, 7, 15 y 30 días. Se usa el último paso a listo registrado. Cuando solo se conoce la fecha prometida se marca la estimación. Verificar el último aviso antes de contactar. |
| 15 | Marketing con demanda | **Clientas** sugiere un servicio activo con ventas recientes, margen positivo y cupo. Se prioriza margen por hora y después volumen. Si faltan datos, hay atrasos o no cabe, no se propone promoción. Revisión humana antes de publicarla. |

## Configuración y límites

- Ajustes iniciales propuestos de 420 minutos por día entre semana, 270 los sábados y 90 días para inactividad. Confirmarlos con el equipo. Agregar los descansos extraordinarios. El domingo se considera descanso. El costo por hora y los tiempos se dejan vacíos hasta capturarlos.
- El aviso de corte predeterminado se adelanta a las 14:30 del sábado, media hora antes del último horario ordinario de entrega. De lunes a viernes sigue a las 18:30. Ambos horarios son editables.
- La rutina muestra apertura, orden de trabajo, revisión, cobranza, compromisos del día siguiente, corte e informe. Se agregan revisión del lunes y último día hábil del mes. Las horas resaltadas indican tiempo transcurrido, no tareas ya realizadas.
- `py o8b.py jornada` y `py o8b.py jornada --json` devuelven cifras y excepciones sin nombres, números de teléfono, referencias bancarias, folios ni notas. Ejecutar solo en la PC autorizada. La interfaz con datos de clientas está limitada a la sesión administradora.
- Excel admite la hoja estándar sheet1 con valores simples y calendario 1900. Prepara únicamente A, B y C con encabezados **Fecha**, **Importe**, **Referencia**. Usa fecha ISO o día/mes/año, punto decimal y referencia como texto. Hasta 300 abonos positivos y 40 KB por archivo. Nunca subas un estado de cuenta al repositorio. Usa un extracto completo del intervalo para detectar duplicados. Se admite una sola fuente bancaria. La conciliación no acredita la autenticidad del documento.
- El anticipo y los siguientes pagos por transferencia pueden incluir referencia. Revisa manualmente pagos sin referencia, diferencias de fecha, abonos agrupados y coincidencias repetidas. Quitar una vinculación no revierte el pago.

## Diseño y reversión

La API `GET /api/operativo/control` consulta el panel. Los cambios son POST a la misma ruta con sesión, origen, protección CSRF, permiso de administrador y versión. La previsualización no guarda el archivo. Las decisiones se agregan en la bitácora existente como eventos `nc_control` con responsable, hora e identificador. La última versión evita sobreescribir otra sesión. Los vínculos guardan la huella del abono y el identificador del pago. Conservar los eventos al respaldar o restaurar. No se modifica el esquema SQL. El modo de práctica usa su propia base temporal.

| Archivo | Responsabilidad |
| --- | --- |
| `operativo/operativo_jornada.py` | Deudas, filas de trabajo, riesgos, materiales, costos y seguimiento |
| `operativo/operativo_conciliacion.py` | Lectura acotada y comparación de movimientos sin ejecutar fórmulas |
| `operativo/operativo_control.py` | Permisos, preferencias, bitácora, cierre y periodos |
| `operativo/operativo_api.py`, `operativo_orders.py`, `operativo_messages.py`, `operativo_stations.py` | Rutas, relación de prendas, avisos y mostrador |
| `web/operativo/jornada.js`, `app.js`, `views.js`, `styles.css` | Pantallas para PC y celular, formulario y etiqueta descargable |
| `server/o8b_cli.py` y `web/estaciones.js` | Resumen local y avisos del mapa |

## Entrega a Claude Code

Uriel pidió revisión independiente por Claude antes de integrar. Este documento describe el procedimiento y no concede permisos adicionales sobre instalaciones o datos.

1. Comparar `estructura/automatizacion-nancy-couture` con `main`. Revisar el último commit y la lista de archivos. Si cambió la base y hay conflictos, resolver en la rama y repetir pruebas antes de integrar.
2. Desde una copia limpia de ensayo, probar las instrucciones siguientes. Playwright y Edge se requieren solo para los dos recorridos. El conjunto general usa OpenSSL para la prueba HTTPS.
3. Verificar las pruebas de GitHub en Windows y Ubuntu del último commit. Probar una sesión de operación sin acceso al panel. Revisar el caso de $600 con $300 de anticipo y dos prendas con tres arreglos, la entrega por excepción, la liquidación, la cancelación con anticipo y el sábado.
4. Verificar que no se agregaron datos de clientas, rutas personales, certificados ni binarios. Documentar los bloqueos si hay alguno. Solo si Claude aprueba y todo pasa, Claude puede quitar el borrador y fusionar el PR de esta rama a `main`. Verificar después el commit de integración.
5. El servidor usa Python y los módulos web se sirven directamente. Para integrar este cambio no se recompilan el lanzador de Windows ni el APK. Publicar en GitHub y actualizar la PC son operaciones separadas. La actualización de la instalación queda fuera de esta entrega.
6. Para deshacer el cambio, revertir el PR en una rama de revisión y probar antes de integrar. La versión anterior ignora las decisiones `nc_control`. Las operaciones reales de caja se conservan. No restaurar una base previa sobre cobros posteriores.

```powershell
py -B -m unittest discover -s tests -v
py -B tests/smoke_nc_operativo.py
py -B tests/smoke_jornada.py
node --check web/operativo/app.js
node --check web/operativo/views.js
node --check web/operativo/jornada.js
git diff --check origin/main...HEAD
```

## Cómo medir si sirve

Durante las primeras dos semanas de uso comparar saldo de pedidos entregados, puntualidad, folios sin recoger por tramo, transferencias sin conciliar, anticipos sin resolver y tiempo de cierre. Revisar semanalmente los tiempos y materiales contra el consumo físico. No hay un ahorro medido todavía.
