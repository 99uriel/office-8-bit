---
name: publicidad
description: Escribe la publicidad de la semana de Nancy Couture para Facebook con las cifras de NC Operativo y la deja en la tarjeta 1 de la Campaña de Marketing, para que Uriel la apruebe en la oficina. Úsalo cuando Uriel escriba /publicidad o pida escribir la publicación de la semana.
argument-hint: "[idea o servicio que Uriel quiere promover]  (opcional)"
---

# /publicidad: la publicación de la semana

Uriel es contador, no programador. Habla con él en español sencillo. Trabajas en la PC del taller
(ROCKET), en la carpeta de Office 8-Bit. Ahí Python se llama `py` (`python` es un atajo vacío de Windows). Presupuesto $0: no uses servicios de pago ni la API de Claude.

## Lo que puedes y no puedes hacer

- **Sí:** leer las cifras, escribir el texto y dejarlo en la tarjeta 1 con `py o8b.py campana proponer`.
- **No:** aprobar ni publicar. La aprobación (tarjeta 2) y la publicación (tarjeta 3) las hace Uriel
  en **Administración → Marketing → Campaña**. No edites `Marketing/campana.json` a mano.
- Las cifras son agregadas. No busques nombres, teléfonos ni datos de clientas en `Datos NC/`.

## Pasos

1. `py o8b.py campana ver`. Si hay una campaña **aprobada**, no la toques: dile a Uriel que la
   publique o que pida cambios en la oficina, y termina.
2. `py o8b.py campana cifras`. Fíjate en el servicio que creció, cómo llegan las clientas, qué
   valoran y qué día conviene publicar. Si Uriel pidió un servicio o una idea (`$ARGUMENTS`), úsalo.
3. Escribe **tres opciones** cortas (300 a 500 caracteres, uno o dos párrafos) con enfoques distintos,
   siguiendo las reglas que imprime `cifras`: sin precios, descuentos, porcentajes, teléfonos, nombres
   de clientas ni promesas de fechas, y terminando con una invitación a escribir para apartar lugar.
   Enséñaselas a Uriel con una línea de por qué cada una y pregúntale cuál prefiere (o si la cambia).
4. Con la que elija, guárdala en un archivo temporal UTF-8 y ejecuta:
   `py o8b.py campana proponer --archivo <archivo> --servicio "<servicio>" --cuando AAAA-MM-DDTHH:MM`
   (`--servicio` y `--cuando` solo si cambian lo que sugiere la oficina). Si el comando dice
   «No se pudo», corrige el texto y vuelve a intentar; no lo saltes.
5. Sugiere qué foto tomar en el taller (por ejemplo, la prenda antes y después) y recuérdale a Uriel:
   «Ya está en la tarjeta 1. Revísala y apruébala en Administración → Marketing → Campaña».
