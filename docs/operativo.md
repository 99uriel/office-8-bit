# NC Operativo V1.0

NC Operativo se abre en la oficina virtual de Nancy Couture. En **Operativo**, pulsa **NC Operativo**. El acceso **Recepción → Ventas y clientes** abre la consulta administrativa de la misma información. Los tableros, las escenas y Marketing conservan sus rutas de trabajo.

## Primera apertura

1. En la PC, abre `Escritorio/office_8-bit.exe` o ejecuta `python server.py` en la raíz y abre `http://127.0.0.1:8080/operativo`.
2. Crea la primera cuenta administradora con un usuario y una contraseña de 12 caracteres o más. Esta cuenta puede abrir NC Admin y gestionar los permisos.
3. En **Perfil → Ubicaciones y servicios**, da de alta los lugares físicos del taller y los servicios que quieras sugerir. En **Usuarios y permisos**, crea las cuentas operativas y revisa los permisos de cada persona. Planchado consulta los trabajos asignados a su cuenta.
4. Registra el pedido desde **Nuevo pedido**. Usa su folio para revisar el avance, confirmar revisión y ubicación, registrar cobros y entregar. Una liquidación posterior suma en el día del cobro y conserva la fecha de la venta original.

La primera apertura crea `Datos NC/nancy.sqlite3`. SQLite aplica la migración inicial del esquema y activa las claves foráneas. La carpeta se encuentra excluida de Git. Los tableros anteriores siguen usando sus archivos de estado JSON. Si existe histórico manual, se concilia con sus folios antes de incorporarlo.

El servidor usa `America/Monterrey` para la agenda, el día de ventas y el corte. Puedes indicar otra zona IANA antes de empezar a registrar pedidos.

```powershell
$env:NC_OPERATIVO_TIMEZONE = 'America/Monterrey'
python server.py
```

Si Python para Windows carece de la zona configurada, instala el paquete gratuito `tzdata` con `python -m pip install tzdata` en el mismo Python que inicia la oficina.

## Practicar en modo demo

Pulsa **Modo demo** desde Inicio o al entrar a NC Operativo. El aviso **DEMO** permanece visible. Puedes usar los pedidos y clientas de ejemplo y registrar movimientos de práctica. **Salir de demo** vuelve a tus datos de trabajo y conserva tu sesión habitual si sigue vigente. Los cambios de práctica viven en una base temporal y se descartan al cerrar el servidor de la oficina.

## Acceso desde el celular

Primero crea la cuenta administradora en la PC. Para usar la cámara en un celular, el equipo debe poder llegar a la PC por una red privada y confiar en el certificado HTTPS. El servidor necesita un certificado para el nombre o la IP que se usará en el navegador y su clave privada. Conserva la clave fuera del repositorio.

Ejemplo con una IP privada y rutas ilustrativas, después de preparar y confiar en el certificado.

```powershell
python server.py --nc-origen 'https://192.168.1.50:8443' --nc-ip '192.168.1.50' --nc-cert 'D:\Certificados\oficina-cert.pem' --nc-clave 'D:\Certificados\oficina-clave.pem'
```

En el celular, abre la ruta `/operativo` de ese origen. La cámara y la linterna necesitan permisos y hardware compatibles. La galería y la búsqueda por folio también llevan al pedido. La app incluye un manifiesto y un aviso de desconexión sin guardar fichas en caché. Los avisos internos se generan al consultar Inicio o Notificaciones. La PC y el servidor deben estar encendidos.

## Encuesta a clientas nuevas

En el primer pedido de una clienta, debajo de la nota de servicio y en el detalle del pedido, aparece **Encuesta rápida**, con tres preguntas: cómo nos conoció, qué la hizo elegirnos y si quiere recibir promociones por WhatsApp. Si no quiere contestar, pulsa **Prefiere no contestar**: no se le vuelve a preguntar. Las clientas que ya existían antes no ven la encuesta en sus pedidos nuevos.

En **Finanzas**, la sección **Cómo nos conocieron** suma los pedidos del periodo según el canal que contestó cada clienta en su primera visita. También aparece en el CSV para Excel.

## Reseñas en Google

La app ya trae cargado el enlace **Pedir reseñas** del Perfil de Empresa de Nancy Couture. Para cambiarlo, el administrador pega otro en **Perfil → Ubicaciones y servicios → Reseñas de Google**. Solo se aceptan enlaces https de Google, como `g.page`. Si se deja vacío, la app deja de sugerir reseñas y el enlace no regresa solo.

Con el enlace guardado, **Avisos a clientas** muestra **Pedir reseña en Google** para cada clienta con una entrega de los últimos 30 días, una sola vez por clienta. Igual que los demás avisos, la persona abre WhatsApp, revisa el mensaje, lo envía y pulsa **Marcar como enviado**.

## Especificación de cada servicio

El taller hace arreglos, no confección, así que NC Operativo ya no guarda medidas de la clienta. Para aclarar qué se hará, cada servicio de **Nuevo pedido** tiene el campo opcional **Especificación**, por ejemplo, «Bastilla · subir 3 cm» o «Ajuste de ancho · 2 dedos» (hasta 500 caracteres). La especificación aparece en las unidades de trabajo del pedido y debajo del servicio en el ticket. Es una nota de control interno, no un dato de la ficha de la clienta.

Si una base anterior tenía los cajones de medidas vacíos, se borran solos al abrir el servidor. Si tuvieran datos, se conservan sin usarse para no perder nada.

## Entregas al abrir

Al iniciar NC Operativo, **Inicio** muestra las entregas de hoy, de mañana y las atrasadas. Pulsa un conteo para abrir sus pedidos. Las atrasadas son las pendientes de entrega cuya fecha ya pasó, según el día del taller. Los pedidos entregados o cancelados quedan fuera del recordatorio.

## Mi jornada

Administración puede abrir [Mi jornada](automatizacion-nancy-couture.md) desde Inicio. Allí se ajustan los avisos del corte y los días de descanso. El panel reúne entregas con deuda, anticipos de cancelaciones, conciliación bancaria, tiempos, materiales y previsiones.

## Etapas de producción

En **Pedidos**, filtra por **Recibido**, **En costura**, **Listo** o **Entregado**. El detalle del pedido y la agenda muestran la etapa vigente. **En costura** también agrupa los pasos de planchado y revisión. Los atrasos se señalan junto a la etapa.

Desde el detalle de un pedido recibido, pulsa **Empezar costura**. Para marcarlo listo, termina los servicios, confirma la revisión y valida la ubicación física. Desde **Entrega y cobro**, registra la salida cuando se cumplan los requisitos de entrega.

## Pantalla del mostrador

Desde **Inicio**, abre **Listos para recoger** para mostrar los folios y nombres de los pedidos listos. La pantalla se actualiza mientras está abierta. Un pedido desaparece al registrar su entrega. Puedes dejarla abierta en una pantalla del mostrador con una cuenta autorizada para consultar esos pedidos.

## Uso de cobros y tickets

- **Corte de cobros.** Registra el efectivo contado y separa las transferencias. Los egresos y el fondo de caja requieren su propio registro para calcular un arqueo completo.
- **Entrega.** La salida ordinaria requiere revisión, ubicación de las prendas y saldo liquidado. Una excepción exige permiso y motivo. La entrega abarca el folio completo.
- **Ticket.** Se descarga como PNG. El QR contiene un identificador opaco y requiere iniciar sesión para consultar el pedido. Confirma el destinatario antes de compartir. En equipos compatibles puedes compartir el archivo. En los demás, descárgalo y adjúntalo en la conversación de WhatsApp.
- **WhatsApp.** En el detalle de un pedido abierto, despliega **WhatsApp**. Puedes recordar la entrega, avisar cuando el pedido esté listo o recordar el saldo pendiente. WhatsApp abre el mensaje preparado para que puedas revisarlo y enviarlo. [Ayuda de WhatsApp](https://faq.whatsapp.com/5913398998672934/?locale=es_LA)
- **Historial.** El ticket conserva su importe al momento de emitirlo. El detalle del pedido muestra los movimientos y el saldo vigentes. Los cobros se revierten mediante movimientos auditados.

## Reportes de ventas

Desde **Ventas del día**, abre **Reportes por periodo**. Puedes consultar el día, la semana de lunes a domingo, el mes o dos fechas a elegir. El reporte cuenta los pedidos registrados en el periodo y suma sus importes en MXN. Los cancelados quedan fuera. La gráfica carga con el servidor local y **Descargar Excel** descarga el mismo rango con los totales y el desglose diario.

## Gastos del taller

En **Reportes por periodo**, abre **Registrar gasto** y captura su categoría, fecha y monto. En el mismo reporte se muestran los gastos agrupados por categoría. La ganancia del periodo se calcula con las ventas contratadas menos los gastos registrados en esas fechas. El Excel incluye los importes del reporte.

## Saldos por clienta

Desde **Ventas del día**, abre **Saldos pendientes**. Cada ficha agrupa los pedidos con saldo y permite consultar el folio y el importe pendiente de cada uno. Un pedido entregado con saldo sigue apareciendo hasta que se liquide. Los pedidos cancelados quedan fuera y los cobros revertidos dejan de descontarse del saldo.

## Avisos a clientas por WhatsApp

En **Inicio → Avisos a clientas** la app arma la lista de mensajes por enviar: pedidos listos para recoger que aún no se avisan y saldos pendientes de quien ya recogió con adeudo o tiene su pedido listo. Los saldos se recuerdan cada 7 días hasta que se liquidan. **Abrir WhatsApp** abre el mensaje ya escrito para revisarlo y enviarlo; después, **Marcar como enviado** lo anota con fecha y persona para que no se repita. La ficha del pedido muestra los avisos enviados. La app no envía mensajes por sí sola.

## Bitácora de pedidos

En **Ventas y clientes**, abre **Bitácora** con una cuenta autorizada para consultar reportes administrativos. El registro muestra cuándo y quién dio de alta un pedido, cambió su etapa o registró un cobro, junto con el folio. Los movimientos más recientes aparecen primero.

## Datos y rutas

| Dato | Fuente que comparten Operativo y Admin |
| --- | --- |
| Clientes y pedidos | `clients`, `orders` y `order_items`, vinculados por cliente y folio |
| Trabajo y custodia | `service_units`, `garments`, `locations` y `movements` |
| Cobros y caja | `payments` y `cash_closures`; ventas por alta y cobros por fecha efectiva |
| Entrega, comprobante y aviso | `deliveries`, `tickets` y `notices` |
| Accesos y trazabilidad | `users`, `sessions` y `audit` |

Las vistas están bajo `/operativo`. Sus rutas son `ventas/nueva`, `pedidos`, `pedidos/:id`, `escanear`, `entregas/:id`, `agenda`, `ventas`, `servicios`, `notificaciones`, `perfil` y `admin`. La API de la misma aplicación está en `/api/operativo/`. Valida la sesión, el permiso y el estado del pedido en el servidor. Guarda en una transacción cada alta de pedido, cobro o salida. Los importes se expresan en centavos MXN.

## Respaldo y restauración

**Recordatorios en Inicio.** De lunes a viernes a partir de las 18:30 y el sábado a partir de las 14:30, Inicio avisa en rojo si todavía falta el corte de caja del día (lo ven quienes registran cortes y administración). Además, administración ve un aviso cuando un rubro del presupuesto del mes llega al 80 % o lo rebasa; al tocarlo abre Finanzas. Los avisos aparecen al abrir o actualizar Inicio. Si se cobra o se revierte efectivo después de autorizar un corte, administración ve un aviso durante una semana; el monto aparece también en el corte, en Finanzas y en su CSV.

**Respaldo automático diario.** Mientras el servidor de la oficina esté abierto, cada media hora revisa que exista la copia del día y, si falta, la crea en `Datos NC/respaldos/` (por ejemplo, `nancy-2026-12-10.sqlite3`). Al cerrar la oficina la renueva, para que lleve lo vendido en el día. Cada copia se revisa con la prueba de integridad de SQLite antes de guardarse, y se conservan los últimos 30 días. En **Inicio**, la cuenta administradora ve la fecha del último respaldo; aparece en rojo si no es de hoy. Estas copias están en el mismo disco que la base; para eso está la segunda copia.

**Segunda copia en otro lugar.** Haz doble clic en `elegir_respaldo.bat` y elige una USB o una carpeta de tu nube (OneDrive, Google Drive). Desde entonces, al abrir la oficina, cada media hora y al cerrarla, se actualiza un archivo `office-8-bit-AAAA-MM-DD.zip` con la base de NC Operativo, los tableros, la configuración e imágenes del mapa, Marketing, Propuestas y Ventas; se conservan 30 días. En **Inicio**, la cuenta administradora ve la fecha de la última segunda copia, o un aviso en rojo si falta o la carpeta no está disponible. El ZIP contiene datos de clientas y no va cifrado: no uses una carpeta compartida. Para recuperar, cierra la oficina y extrae el ZIP sobre la carpeta del proyecto, aceptando reemplazar. Para dejar de copiar, borra `Datos NC/respaldo-externo.txt`.

Para respaldar la instalación completa, cierra el ejecutable y cualquier servidor de la oficina. Copia el código, `Datos NC/` y los archivos y carpetas de datos locales enumerados en `.gitignore` a una carpeta privada fuera del repositorio. Conserva la copia anterior hasta comprobar la nueva.

Restaura primero a otra carpeta y prueba inicio de sesión, consulta de un folio y totales del día. Confirma la integridad de SQLite antes de usar la copia en producción. La prueba automatizada crea y valida un respaldo SQLite de un pedido ficticio.

## Validación y registro de cambios

```powershell
python -B -m unittest discover -s tests -v
```

V1.0 incorpora el registro transaccional con anticipo y saldos, búsqueda de clientes, gestión de prendas y servicios, agenda, avisos en la oficina, ticket con QR, entrega, corte de cobros, perfil con permisos y consulta administrativa. Los controles de la referencia que simulaban acciones se sustituyeron por operaciones del servidor.

Bibliotecas QR incluidas localmente: `qrcode-generator` 2.0.4 y `jsQR` 1.4.0. Sus licencias están en `web/operativo/vendor/`. El navegador carga esos archivos desde la misma oficina.
