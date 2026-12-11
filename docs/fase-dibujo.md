# Fase 3: dibujos del mapa y de LAFRA

Este documento sirve para retomar el trabajo en una conversación nueva. La propuesta con imágenes está en el artifact «Estilo de Office 8-bit». Su enlace solo funciona en la cuenta de Uriel: https://claude.ai/artifact/Y4HuMTLK8uDwtMbVGpubp5

## Lo que ya está hecho

- **Fase 1. Paletas.** Uriel aprobó el 2026-12-11 la paleta de LAFRA «Marino y chispa» en claro y oscuro, y el tema oscuro de Nancy Couture. Los colores están en `web/board.css`. El tema claro de Nancy Couture es la paleta Couture Luxury de `web/styles.css` y no se cambia.
- **Fase 2. Botón de tema.** En la esquina superior derecha hay un sol para el tema claro y una luna para el oscuro (`web/office-theme.js`). Si nadie elige, el tema sigue el reloj: claro desde las 7:00 y oscuro desde las 19:00. El mapa usa el mismo tema. Entró a main con el PR #63.

- **Fase 3, avance del 2026-12-11.**
  - El mapa se acerca con la ruedita, se arrastra, se pellizca y tiene botones +, − y ↺ (PR #65).
  - Uriel generó con Gemini los dos interiores en una sola imagen, del mismo estilo que el mapa, y aprobó usar los dos, incluido el nuevo de Nancy Couture.
  - Claude los separó en `web/interior-nc.png` y `web/interior-lafra.png` con fondo transparente, acomodó las zonas clicables y agregó la luz de la fragua.

- **Fase 3, oficina en 3D (2026-12-11).** Uriel pidió quitar los PNG flotantes y eligió «3D en vivo»: la escena se dibuja en tiempo real con three.js, estilo juego de ciudad isométrico (contornos de tinta, sombreado por escalones, colores cálidos). Primero los espacios, sin personas ni autos. kenney.nl no permite descargas automáticas, así que todos los modelos se hicieron con código en `web/oficina-3d/`. Los PNG quedan como respaldo para computadoras sin 3D.

## Lo que falta de la fase 3

0. ~~**Personas y autos en 3D.**~~ Hecho el 2026-12-11. Las once personas de las ilustraciones trabajan en 3D: escriben, atienden, platican, cosen, cortan, martillan con chispas y sueldan con destello azul. En la calle caminan nueve peatones por las banquetas, tres personas descansan en las bancas y nueve autos (entre ellos un taxi rosa y la camioneta azul de LAFRA con varillas) circulan por su carril y se esperan en los cruces. De noche los autos llevan los faros prendidos. Para que la gente pase, se movieron unos árboles, un pino, un arbusto y un bote de basura del mapa.

1. **Mejor resolución.** La imagen de Gemini mide 1220 × 658 con los dos cuartos, así que cada uno ocupa unos 600 píxeles de ancho. Si Gemini da una descarga más grande, se repite el recorte con el mismo método.
2. ~~**Personajes animados.**~~ Hecho el 2026-12-11: Uriel mandó los cuartos sin personas. Gemini respetó el encuadre (solo los bajó 6 píxeles), así que cada persona se recortó por diferencia entre las dos imágenes. Los letreros de la versión vacía (logo dorado de Nancy Couture y «Herrería LAFRA» en azul) quedaron en las dos versiones.
3. **Edificio de LAFRA en el mapa.** Es opcional (instrucciones 1 y 2): el mapa ya combina con los interiores nuevos.
4. ~~**Archivos viejos.**~~ Hecho el 2026-12-11 con permiso de Uriel: se borraron el showroom anterior (`showroom-estatico.png`, `showroom-limpio.png`), el interior viejo de LAFRA (`lafra-interior.jpg`) y los recortes viejos de recepción, mesa y taller con su archivo de posiciones. Siguen en `git log` por si se necesitan.

## Propuesta de dibujo original

Uriel la revisa al empezar la fase. La propuesta es esta:

- **Seguir con la ilustración isométrica, no pasar a pixel art.** Las herramientas de imágenes dibujan mal el pixel art, y a ese tamaño se pierden los detalles del oficio. El guiño 8-bit se queda en la interfaz: el logo OFFICE 8-BIT, las etiquetas con letra de máquina y las sombras duras de los botones del mapa.
- **Interior de Nancy Couture:** se queda como está. Es la referencia del estilo.
- **Mapa:** se queda. Solo se repinta el edificio de LAFRA con su marino, acero y azul.
- **Interior de LAFRA:** se rehace con el estilo de Nancy Couture y la paleta de LAFRA. Conserva el acomodo para que las zonas clicables casi no se muevan.
- **LIFIORE:** cuando abra, con la misma receta.
- **Logo de LAFRA:** sigue pendiente. Mientras tanto, el letrero dice solo «LAFRA».

Uriel genera las imágenes con su herramienta y se las pasa a Claude, que las acomoda en la oficina.

## Instrucciones para la herramienta de imágenes

### 1. Mapa: LAFRA con su paleta

Adjuntar el mapa actual: `web/mapa-lafra.jpg`.

> Edita esta ilustración sin cambiar el encuadre, el tamaño ni nada fuera del edificio de la izquierda que dice LAFRA. Repinta solo ese edificio como un taller de herrería moderno: fachada de lámina y perfiles de acero en azul marino (#0E1A30) y gris acero (#7D8794), un letrero rectangular azul (#1546A0) con la palabra LAFRA en letras blancas gruesas, y la cortina metálica abierta con el resplandor naranja de la fragua adentro y una chispa dorada (#D9A02E) de soldadura. Mismo estilo, mismo grosor de contorno y misma luz que el resto de la imagen. Conserva a las personas y los autos donde están.

### 2. Mapa: versión sin gente

Pedirla en la misma conversación, después de la imagen anterior.

> Entrega una copia idéntica de la imagen que acabas de hacer, con el mismo encuadre y tamaño, pero sin personas ni autos en calles y banquetas. No cambies nada más.

### 3. Interior de LAFRA

Adjuntar dos imágenes: `web/interior-nc.png` (estilo) y `web/interior-lafra.png` (acomodo). Antes se usaban `showroom-estatico.png` y `lafra-interior.jpg`, que ya se borraron.

> Dibuja el interior del taller de herrería LAFRA con el estilo de la primera imagen: ilustración isométrica 2:1, cálida y limpia, línea fina café oscuro, sombras suaves de dos tonos, luz desde arriba a la izquierda y personas de cabeza grande y cuerpo corto. Usa el acomodo de la segunda imagen: corte del local con dos muros y el piso con grosor visible; entrepiso al fondo con escritorio, computadora y muestras de material; a la izquierda la fragua encendida con un herrero en el yunque y un soldador trabajando un barandal con chispas; abajo a la derecha una mesa de planos con un dibujante; a la derecha racks con perfiles y tubos de acero. Colores: muros gris acero claro, estructura azul marino (#0E1A30), detalles azul (#1546A0), chispas y luz de fragua naranja y dorado (#D9A02E), madera cálida en el entrepiso. Un letrero azul con la palabra LAFRA en el muro. Fondo liso azul marino (#0E1A30). Formato horizontal de 1376 × 768 con el cuarto centrado y margen libre alrededor. Ningún otro texto.

Si la herramienta no acepta imágenes de referencia, Claude escribe una versión de las instrucciones sin ellas.

## Cómo acomodar las imágenes nuevas

Notas para quien integre las imágenes. Antes de empezar, revisa que sigan siendo ciertas en el código.

| Imagen | Archivo actual | Tamaño | Dónde se usa |
| --- | --- | --- | --- |
| Mapa con gente | `web/mapa-lafra.jpg` | 1280 × 714 | `web/index.html` (escena exterior y fachada animada), `web/office.js` |
| Mapa sin gente | `web/mapa-limpio.png` | 1376 × 768 | `web/map-motion.js`, base del mapa animado |
| Interior de Nancy Couture | `web/interior-nc.png` | 1376 × 768, fondo transparente | `web/index.html` (escena `interior`), `web/office.js` |
| Interior de LAFRA | `web/interior-lafra.png` | 1376 × 768, fondo transparente | `web/index.html` (escena `lafra`), `web/office.js`, `.lafra-glow` en `web/board.css` |

Los interiores salieron así: fondo gris liso conectado con el borde → transparente, con borde suave; corte entre los dos cuartos en la columna 612 de la imagen original; cada cuarto escalado a 728 píxeles de alto y centrado. Si cambia el dibujo de LAFRA, mueve también `--x` y `--y` de `.lafra-glow--fragua` y `.lafra-glow--chispa`.

1. Pide permiso a Uriel antes de cambiar el nombre o el formato de un archivo (por ejemplo, de `.jpg` a `.webp`). Si conservas el nombre, solo reemplazas el contenido.
2. Ajusta cada imagen a su tamaño de la tabla, o a 1376 × 768 si se acuerda cambiarlo. Si cambia el tamaño, actualiza `width` y `height` en `web/index.html`.
3. Las zonas clicables son polígonos en `web/index.html`, en un lienzo de 1376 × 768 (`viewBox`). Las del mapa son `lafra`, `nancy` y `lifiore`. Las de LAFRA son `lafra-estudio`, `lafra-taller` y `lafra-crm`. Cada una tiene un botón `scene-pin` con `--x` y `--y` en porcentaje. Ajústalos al dibujo nuevo.
4. El mapa animado pone la fachada de LAFRA encima de `mapa-limpio.png` (`.scene-motion-facade` en `web/map-motion.css` y `web/map-motion.js`). Las dos versiones del mapa deben coincidir pixel por pixel fuera de la gente y los autos.
5. Si hay archivos nuevos, agrégalos a `STATIC_FILES` en `server/__init__.py`. Los personajes animados van en `web/sprites/` o `web/interior-sprites/`.
6. Revisa en el navegador el tema claro y el oscuro de cada negocio y el ancho de celular. En pantallas angostas el mapa ya se veía apretado de lado; corrígelo en esta fase.
7. Antes de subir, corre las mismas revisiones que GitHub: `python -B -m unittest discover -s tests` y `python -m pre_commit run --all-files`.
