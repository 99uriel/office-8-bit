# O8B Sales — esqueleto del CRM de captación

O8B consigue y prepara al prospecto; el asesor lo recibe, demuestra, cotiza, negocia y cierra. El CRM sirve para cualquier número de asesores y para cualquier sector (autos al inicio).

## 1. Entidades

| Tabla | Qué guarda |
| --- | --- |
| `advisors` | Perfil comercial del asesor (liga a su expediente en `parties`): sector, empresa o marca, zona, horario de citas, reglas de reparto acordadas. |
| `advisor_products` | Productos que puede ofrecer (modelo, versión, rango de precio público) y vigencia. |
| `promotions` | Promociones **autorizadas por escrito** para publicarse, con vigencia y evidencia de autorización. |
| `leads` | Prospecto: nombre, canal de contacto, interés, presupuesto declarado, forma de pago (contado, crédito), consentimiento de datos, asesor asignado, origen (campaña o pieza). |
| `lead_stages` | Historial de etapas con fecha y quién la cambió. |
| `conversations` | Resumen de cada contacto (canal, fecha, nota). No se guardan chats completos de WhatsApp. |
| `followups` | Próximo seguimiento: fecha y motivo. |
| `appointments` | Cita: fecha, lugar, estado (agendada, confirmada, realizada, no asistió, cancelada, reprogramada). Se refleja en la agenda única (`events`). |
| `deals` | Oportunidad: producto, monto de referencia, estado (abierta, ganada, perdida y motivo). |
| `commissions` | Comisión de la venta: monto que reporta el asesor, porcentaje O8B, estado (pendiente, cobrada, cancelada). Al cobrarse crea el `receipt` en HQ. |

Cartera independiente: cada consulta filtra por `advisor_id`; un asesor nunca ve prospectos de otro.

## 2. Embudo

```
1 Nuevo → 2 Contacto inicial → 3 Interesado → 4 Calificado → 5 Cita agendada
→ 6 Cita confirmada → 7 Visita realizada → 8 Negociación → 9 Venta cerrada
→ 10 Comisión pendiente → 11 Comisión cobrada
```

Salidas en cualquier punto: **Descartado** (motivo: sin presupuesto, no responde, compró en otro lado, datos falsos), **Seguimiento futuro** (fecha), **Cita cancelada**, **Oportunidad perdida** (motivo).

Criterios de **calificado** (plantilla para autos, editable por sector): producto de interés, plazo de compra, forma de pago, presupuesto o enganche, zona, disponibilidad para visita.

## 3. Indicadores por asesor

Prospectos por canal · % contacto → calificado · % calificado → cita · % cita → visita · % visita → venta · tiempo medio de respuesta · costo publicitario por prospecto y por venta · comisión por venta · días de venta a cobro.

## 4. Reglas comerciales que deben definirse antes de operar

| Tema | Pregunta a resolver | Propuesta inicial |
| --- | --- | --- |
| Atribución | ¿Cuándo un cliente cuenta como «de O8B»? | Cuando el primer registro del prospecto está en el CRM con fecha anterior a su visita y el asesor lo confirma por escrito. |
| Ventana | ¿Cuánto tiempo dura la atribución? | 90 días desde el primer contacto (por acordar). |
| Duplicados | ¿Qué pasa si el prospecto ya era cliente del asesor o de la agencia? | No cuenta; el asesor lo marca al recibirlo. |
| Momento de pago | ¿Cuándo se paga a O8B? | Cuando el asesor cobra su comisión, en un plazo fijo después. |
| Cancelaciones | ¿Y si la venta se cae o se devuelve la unidad? | La comisión se cancela o se descuenta de la siguiente, en la misma proporción. |
| Publicidad | ¿Quién paga los anuncios? | Por acordar: O8B, el asesor, o se descuenta de la comisión. Se registra en `expenses` por asesor. |
| Comprobación | ¿Cómo se verifica el monto de la comisión? | Documento que el asesor comparta voluntariamente; nada de sistemas internos de la agencia. |
| Permisos | ¿Lo permite el empleador del asesor y la marca? | Confirmar por escrito antes de operar (ver riesgos). |

Estas reglas van en un acuerdo firmado y su archivo se liga al `engagement` del asesor.

## 5. Mensajería sin costo

Igual que NC Operativo: el CRM prepara el texto (bienvenida, calificación, recordatorio de cita, confirmación) y lo abre en WhatsApp para que una persona lo envíe. Automatizar respuestas requiere la API de WhatsApp Business, que tiene costo por conversación: se evalúa solo cuando el volumen lo justifique.

## 6. Datos personales

- Aviso de privacidad visible antes de pedir datos (formulario, anuncio o primer mensaje).
- Solo los datos necesarios para la cita.
- Borrado a petición y depuración de descartados después de un plazo.
- Ninguna lista, base ni contacto obtenido en un empleo anterior o actual.
