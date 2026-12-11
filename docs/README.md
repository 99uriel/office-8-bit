# Retomar OFFICE 8-BIT

- Repositorio público de GitHub. [99uriel/office-8-bit](https://github.com/99uriel/office-8-bit), rama `main`. El [README principal](../README.md) explica la instalación.
- En Windows, abre `Escritorio/office_8-bit.exe` o ejecuta `iniciar_tablero.bat`. Para ver la versión web, ejecuta `python server.py` y entra en `http://127.0.0.1:8080`. `Escritorio/compilar.ps1` genera el EXE.
- El acercamiento del mapa vive en `web/map-zoom.js`. Cambia las variables `--map-zoom`, `--map-pan-x` y `--map-pan-y` de `.scene-exterior` en `web/board.css`; su origen (50 % 46 %) debe coincidir en los dos archivos.
- El mapa usa `web/map-motion.js`, `web/map-motion.css`, `web/mapa-lafra.jpg`, `web/mapa-limpio.png` y `web/sprites/`. Se mueven los cinco autos y doce peatones originales. El día y la noche siguen el tema de la oficina (`web/office-theme.js`): claro de 07:00 a 19:00, hora local, salvo que se elija otro con el botón de sol y luna.
- Desde el 2026-12-11 los interiores son `web/interior-nc.png` y `web/interior-lafra.png`: los dos cuartos que Uriel generó con Gemini, separados y con fondo transparente en lienzos de 1376 × 768. `board.css` les da sombra y, en LAFRA, la luz de la fragua y la chispa (`.lafra-glow`), que se ocultan si se sube otra ilustración con el editor.
- El showroom anterior (`web/showroom-estatico.png`, `web/showroom-limpio.png` e `web/interior-sprites/`) ya no se muestra. `web/interior-motion.js` solo descarga sus recortes si vuelve esa ilustración, así que los personajes de Nancy Couture no se mueven por ahora.
- IDs de los tres accesos: `recepcion` (Recepción, Ventas y CRM), `estudio` (Administración, Marketing y Propuestas) y `taller` (Operativo, Producción). Los IDs vinculan la navegación con el editor y el tablero.
- El interior de LAFRA usa `web/interior-lafra.png`. Sus tres accesos son `lafra-estudio` (Administración y Marketing, el entrepiso), `lafra-taller` (Operativo: racks, yunque, soldadura y fragua) y `lafra-crm` (CRM y cartera de clientes: mostrador y mesa de juntas). La ilustración anterior, `web/lafra-interior.jpg`, ya no se usa. LAFRA guarda sus datos de trabajo por separado en `LAFRA/`.
- Cada escena animada conserva su ilustración completa si falta un recurso. El exterior se comprobó en el escritorio y el showroom en el navegador local, incluyendo accesos, pausa, movimiento reducido y respaldo.
- Los datos reales, la configuración local, las credenciales y los ejecutables se guardan por instalación. Sigue lo indicado en `.gitignore`.

Continúa en [PENDIENTES.md](PENDIENTES.md).
