# Propuesta: un solo libro de egresos en NC Operativo

**Estado:** propuesta aprobada en lo general por Uriel el 2026-12-10. No se ha tocado la base de datos; antes de implementar se necesitan las decisiones de la sección 6.
**Autor:** [CLAUDE] Claude.
**Afecta a:** PR #26 (se rehace) y, después, #29 y #30 (se ajustan). El #24 no cambia.

## 1. Problema

Hoy hay, o habría, tres lugares para anotar un gasto:

| Lugar | Origen | Qué guarda | Dónde se usa |
| --- | --- | --- | --- |
| Gastos del corte de caja | PR #21 (en `main`) | Lo pagado con el efectivo de la caja, dentro de cada intento de corte (`cash_attempts.expenses`) | Arqueo del día y resumen de Finanzas (`operativo_finance.summary`) |
| Gastos del taller | PR #47 (en `main`) | Categoría en texto libre, fecha y monto. **No dice cómo se pagó** (tabla `expenses`) | Reporte por periodo, «Ganancia» y Excel (`operativo_reports.sales_period`) |
| Egresos externos | PR #26 (abierto) | Pagos fuera de caja con catálogo fijo, forma de pago y anulación auditada (tabla nueva `external_expenses`) | Resumen de Finanzas, CSV, presupuestos (#29) e indicadores (#30) |

Consecuencias:

- Un mismo pago (por ejemplo, la renta por transferencia) puede capturarse en «Gastos del taller» y en «Egresos externos». La ganancia sale menor de lo real.
- Ya hoy hay dos «ganancias» distintas: el reporte por periodo solo resta la tabla `expenses`, y Finanzas solo resta los gastos del corte.

## 2. Regla contable propuesta

Cada gasto vive en **un solo lugar**, según de dónde salió el dinero:

- **Pagado con el efectivo de la caja del taller** → se anota **solo en el corte de caja** (como hoy). Es el arqueo; no cambia.
- **Cualquier otro pago** (transferencia, tarjeta, efectivo que no salió de la caja) → se anota **solo en el libro de egresos**.

El libro de egresos no acepta la forma de pago «efectivo de caja», para que la regla la imponga el sistema y no la memoria de las personas.

## 3. Cambios en la base de datos (migración aditiva)

No se crea `external_expenses`. Se amplía la tabla `expenses` que ya existe:

| Columna nueva | Tipo | Valor para los registros que ya existen |
| --- | --- | --- |
| `method` | `TEXT NOT NULL`, uno de `transfer`, `card`, `external_cash`, `unspecified` | `unspecified` («Sin forma de pago») |
| `concept` | `TEXT NOT NULL DEFAULT ''`, hasta 150 caracteres | vacío o el texto de la categoría anterior (decisión 6.1) |
| `reversed_at`, `reversed_by`, `reverse_reason` | anulación con rastro, igual que en el #26 | vacíos |

- `category` pasa a guardar una clave del catálogo fijo del #26: Materiales, Renta, Servicios, Personal, Mantenimiento, Publicidad, Transporte y Otros. El catálogo fijo hace falta para que los presupuestos (#29) comparen por categoría.
- Los registros nuevos no aceptan `unspecified`; solo existe para no inventar datos en los registros viejos.
- La versión de la base sube de 4 a 5 (`PRAGMA user_version`). La migración agrega columnas con `ALTER TABLE ... ADD COLUMN`; no borra ni renombra nada. Antes de aplicarla en la PC se hace un respaldo y se prueba en una copia.
- Un gasto no se borra: se anula con motivo, y la anulación queda en la bitácora (`audit`).

## 4. Cambios en el código

- **Registrar:** se conserva el endpoint del #47 (`sales/expenses`) y su permiso `expenses.manage`. Acepta además `method` y `concept`, y valida la categoría contra el catálogo.
- **Anular:** endpoint nuevo `sales/expenses/reverse`, solo para administración (como `finance/reverse` del #26).
- **Se eliminan del #26:** la tabla `external_expenses` y los endpoints `finance/expense` y `finance/reverse`.
- **Reporte por periodo (#47):** «Ganancia» = vendido − gastos del corte autorizados − libro de egresos vigente. El reporte y el Excel muestran las dos fuentes por separado y su suma (decisión 6.2).
- **Finanzas (#22):** el flujo resta los gastos del corte autorizados y el libro de egresos vigente (lo que hoy hace el #26, pero leyendo `expenses`). El CSV lista el libro con fecha, categoría, concepto, forma de pago y estado.
- **Presupuestos (#29) e indicadores (#30):** leen las categorías y los totales del libro de egresos en lugar de `external_expenses`.

## 5. Orden de trabajo

1. Aprobar el #24 (no cambia).
2. Rehacer el #26 sobre el #24 actualizado: migración v5 de `expenses`, registro y anulación, reporte y Finanzas, con pruebas de migración (registros viejos intactos), de la regla «sin efectivo de caja», de anulación y de que la ganancia no cuente un gasto dos veces.
3. Actualizar el #27 y el #28 sobre el nuevo #26; ajustar el #29 y el #30 al libro de egresos; actualizar el #31.
4. En cada paso: `python -m unittest discover -s tests -v` y la prueba de humo.

## 6. Decisiones pendientes de Uriel

1. **Gastos ya capturados en «Gastos del taller».** Si en la PC ya hay registros, su categoría era texto libre. Propuesta: pasarlos a la categoría «Otros», guardar el texto original como concepto y dejarlos con «Sin forma de pago». ¿Hay registros reales que convenga reclasificar a mano?
2. **Ganancia del reporte.** Propuesta: que reste también los gastos del corte de caja, para que solo haya una ganancia en toda la app.
3. **Quién implementa.** El #26 original es de ChatGPT; el reparto de `AGENTS.md` asigna el código del servidor a Codex.
