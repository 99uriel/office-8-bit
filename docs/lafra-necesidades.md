# LAFRA: necesidades del negocio y tarjetas de la oficina

Borrador del 2026-12-17 con las respuestas de Uriel. LAFRA es independiente de Nancy Couture: sus datos no se mezclan con la Base NC. Su app (el equivalente de NC Operativo) todavía no existe; este documento dice qué debe guardar para llenar las tarjetas.

## Cómo trabaja LAFRA

- **Trabajo:** proyectos a medida (puertas, rejas, portones, estructuras).
- **Cobro:** anticipo al aceptar la cotización y saldo al instalar o entregar.
- **Equipo:** el dueño administra; de 1 a 3 ayudantes fabrican e instalan.
- **Lo primero que quiere ver Uriel:** dinero del mes, cotizaciones abiertas, trabajos atrasados, y material y compras.

## Recorrido de un proyecto

| Etapa | Qué pasa | Dato que hay que guardar |
| --- | --- | --- |
| 1. Visita y medidas | Se agenda, se visita y se mide. | Cliente, dirección, fecha de visita, medidas o fotos. |
| 2. Cotización | Se arma con material, mano de obra e instalación. | Conceptos, total, fecha de envío, vigencia. |
| 3. Aceptada / anticipo | El cliente acepta y paga el anticipo. | Monto y fecha del anticipo, fecha prometida de entrega. |
| 4. Fabricación | Corte, soldadura y armado en el taller. | Material que se usó o falta, quién lo hace. |
| 5. Acabado | Pintura o galvanizado. | — |
| 6. Instalación | Se instala en el domicilio. | Fecha de instalación, quién instala. |
| 7. Saldo cobrado | Se cobra el resto y se cierra. | Monto y fecha del saldo. |

## Tarjetas por estación (misma distribución que Nancy Couture)

### Administración y Marketing (entrepiso)

- **Resumen**
  - **Meta del mes:** caja (cobrado − gastos) contra la meta del presupuesto; por cobrar y vendido del mes.
  - **Cotizaciones abiertas** (en lugar de las misiones): cotizaciones enviadas sin respuesta, con los días que llevan y su monto.
  - **Material y compras:** lo que falta comprar para los trabajos aceptados, lo que se gastó en material en el mes y los remanentes guardados.
  - **Eventos:** trabajos atrasados, saldos sin cobrar después de instalar, gastos que pasan su presupuesto, y el estado del respaldo.
- **Marketing:** Resultados y Campaña, igual que en Nancy Couture, con la Página y el perfil de Google de LAFRA.

### Operativo (taller)

- **Etapas:** cuántos trabajos hay en Medir, Fabricar, Pintar, Instalar y Cobrar saldo (como las etapas de costura de NC). Las cotizaciones se ven en Administración.
- **Atrasados:** trabajos que pasaron su fecha prometida.
- **Instalaciones de la semana:** qué se instala, dónde y quién va.
- **Material por trabajo:** lo que le falta a cada trabajo para seguir.

### CRM y cartera de clientes (mesa de planos)

- **Por contactar hoy:** cotizaciones sin respuesta para darles seguimiento, avisos de instalación y recordatorios de saldo, con botón de WhatsApp.
- **Mensajes y opiniones:** Facebook y reseñas de Google de LAFRA.
- **Buscar cliente:** fichas con nombre, teléfono, dirección y su historial de proyectos.

## Qué debe guardar la app de LAFRA

- **Clientes:** nombre, teléfono, dirección y notas.
- **Proyectos:** cliente, descripción, etapa, fechas (visita, cotización, prometida, instalación) y responsable.
- **Cotizaciones:** conceptos (material, mano de obra, instalación), total y vigencia.
- **Cobros:** anticipo y saldo, cada uno con monto, fecha y forma de pago.
- **Gastos:** material, consumibles (soldadura, discos, gas, pintura), sueldos y otros.
- **Compras de material:** qué falta comprar, de qué trabajo, y su costo.
- **Remanentes:** sobrantes de material (pieza, medida, cantidad) que pueden servir para otro trabajo.
- **Presupuesto del mes:** meta de ventas y gastos, para calcular la meta de caja.

## Decisiones de Uriel (2026-12-17)

- **Anticipo:** no hay porcentaje fijo; se decide en cada trabajo según el costo de material y mano de obra. La cotización debe separar esos dos costos y dejar capturar el anticipo a mano, mostrando qué parte del material cubre.
- **Quién usa la app:** solo el dueño por ahora. Una sola cuenta; los ayudantes no marcan etapas.
- **Material:** se compra por trabajo y se guardan los sobrantes (remanentes). La app lleva una lista de remanentes (pieza, medida, cantidad) para revisarla antes de comprar material para un trabajo nuevo. No hace falta un inventario completo.

## Estado en la oficina (2026-12-17)

Las tres estaciones de LAFRA ya tienen estos bloques en su primera pestaña (`lafraView` en `web/estaciones.js`), con el aviso «Pendiente de conectar con la app de LAFRA». Sus tableros siguen en las otras pestañas: Marketing y Propuestas en Administración, Infraestructura en Operativo y Cartera en el CRM. La app de LAFRA queda pendiente por decisión de Uriel.

## Pendiente de decidir

- Cuántos días sin respuesta hacen que una cotización pase a «por contactar». Uriel no lo sabe todavía: se propone empezar con 3 días y ajustarlo después.
