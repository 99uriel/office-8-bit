# Fase 3: dibujos del mapa y de LAFRA

Este documento sirve para retomar el trabajo en una conversación nueva. La propuesta con imágenes está en el artifact «Estilo de Office 8-bit». Su enlace solo funciona en la cuenta de Uriel: https://claude.ai/artifact/Y4HuMTLK8uDwtMbVGpubp5

## Lo que ya está hecho

- **Fase 1. Paletas.** Uriel aprobó el 2026-12-11 la paleta de LAFRA «Marino y chispa» en claro y oscuro, y el tema oscuro de Nancy Couture. Los colores están en `web/board.css`. El tema claro de Nancy Couture es la paleta Couture Luxury de `web/styles.css` y no se cambia.
- **Fase 2. Botón de tema.** En la esquina superior derecha hay un sol para el tema claro y una luna para el oscuro (`web/office-theme.js`). Si nadie elige, el tema sigue el reloj: claro desde las 7:00 y oscuro desde las 19:00. El mapa usa el mismo tema. Entró a main con el PR #63.

## Fase 3: espacios dibujados con código (2026-12-11)

Uriel pidió que el mapa deje de ser una imagen y que el mapa, Nancy Couture y LAFRA se vean como un mismo lugar. Primero los espacios; las personas y los autos vienen después.

- `web/escenas.js` dibuja las tres escenas en el navegador con un solo pincel: vista isométrica 2:1, la misma tinta, la misma luz desde arriba a la izquierda y sombras de dos tonos. Los dos interiores comparten el cuarto (piso con grosor, dos muros, entrepiso con escalera); cambian los materiales y la paleta de cada negocio. En el mapa, la fachada de cada negocio usa los colores de su interior.
- Con el tema oscuro, el mapa pasa a noche con ventanas y faroles encendidos; los interiores solo bajan la luz.
- Las zonas clicables y los botones de `web/index.html` ya siguen a los dibujos nuevos. Si se mueve algo en `escenas.js`, `window.escenas.zonas` da los contornos nuevos.
- Si alguien sube una ilustración propia en «Editar oficina», esa imagen sustituye al dibujo. Las imágenes anteriores siguen en `web/` y no se descargan mientras se usa el dibujo. Borrarlas queda pendiente de que Uriel lo autorice.
- La gente y los autos animados del mapa y del showroom solo se muestran sobre las imágenes anteriores. Volverán dibujados con el mismo pincel en la fase de personajes.
- En celular la escena conserva su forma y se desliza de lado; abre centrada.

La propuesta de abajo (imágenes generadas con una herramienta) queda como antecedente.

## Propuesta anterior de dibujo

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

Adjuntar dos imágenes: `web/showroom-estatico.png` (estilo) y `web/lafra-interior.jpg` (acomodo).

> Dibuja el interior del taller de herrería LAFRA con el estilo de la primera imagen: ilustración isométrica 2:1, cálida y limpia, línea fina café oscuro, sombras suaves de dos tonos, luz desde arriba a la izquierda y personas de cabeza grande y cuerpo corto. Usa el acomodo de la segunda imagen: corte del local con dos muros y el piso con grosor visible; entrepiso al fondo con escritorio, computadora y muestras de material; a la izquierda la fragua encendida con un herrero en el yunque y un soldador trabajando un barandal con chispas; abajo a la derecha una mesa de planos con un dibujante; a la derecha racks con perfiles y tubos de acero. Colores: muros gris acero claro, estructura azul marino (#0E1A30), detalles azul (#1546A0), chispas y luz de fragua naranja y dorado (#D9A02E), madera cálida en el entrepiso. Un letrero azul con la palabra LAFRA en el muro. Fondo liso azul marino (#0E1A30). Formato horizontal de 1376 × 768 con el cuarto centrado y margen libre alrededor. Ningún otro texto.

Si la herramienta no acepta imágenes de referencia, Claude escribe una versión de las instrucciones sin ellas.

## Cómo acomodar las imágenes nuevas

Notas para quien integre las imágenes. Antes de empezar, revisa que sigan siendo ciertas en el código.

| Imagen | Archivo actual | Tamaño | Dónde se usa |
| --- | --- | --- | --- |
| Mapa con gente | `web/mapa-lafra.jpg` | 1280 × 714 | `web/index.html` (escena exterior y fachada animada), `web/office.js` |
| Mapa sin gente | `web/mapa-limpio.png` | 1376 × 768 | `web/map-motion.js`, base del mapa animado |
| Interior de LAFRA | `web/lafra-interior.jpg` | 1280 × 714 | `web/index.html` (escena `lafra`), `web/office.js` |
| Interior de Nancy Couture | `web/showroom-estatico.png` y `web/showroom-limpio.png` | 1376 × 768 | No cambia |

1. Pide permiso a Uriel antes de cambiar el nombre o el formato de un archivo (por ejemplo, de `.jpg` a `.webp`). Si conservas el nombre, solo reemplazas el contenido.
2. Ajusta cada imagen a su tamaño de la tabla, o a 1376 × 768 si se acuerda cambiarlo. Si cambia el tamaño, actualiza `width` y `height` en `web/index.html`.
3. Las zonas clicables son polígonos en `web/index.html`, en un lienzo de 1376 × 768 (`viewBox`). Las del mapa son `lafra`, `nancy` y `lifiore`. Las de LAFRA son `lafra-estudio`, `lafra-taller` y `lafra-crm`. Cada una tiene un botón `scene-pin` con `--x` y `--y` en porcentaje. Ajústalos al dibujo nuevo.
4. El mapa animado pone la fachada de LAFRA encima de `mapa-limpio.png` (`.scene-motion-facade` en `web/map-motion.css` y `web/map-motion.js`). Las dos versiones del mapa deben coincidir pixel por pixel fuera de la gente y los autos.
5. Si hay archivos nuevos, agrégalos a `STATIC_FILES` en `server/__init__.py`. Los personajes animados van en `web/sprites/` o `web/interior-sprites/`.
6. Revisa en el navegador el tema claro y el oscuro de cada negocio y el ancho de celular. En pantallas angostas el mapa ya se veía apretado de lado; corrígelo en esta fase.
7. Antes de subir, corre las mismas revisiones que GitHub: `python -B -m unittest discover -s tests` y `python -m pre_commit run --all-files`.
