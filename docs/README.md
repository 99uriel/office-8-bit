# Retomar OFFICE 8-BIT

- Repositorio público de GitHub. [99uriel/office-8-bit](https://github.com/99uriel/office-8-bit), rama `main`. El [README principal](../README.md) explica la instalación.
- En Windows, abre `Escritorio/office_8-bit.exe` o ejecuta `iniciar_tablero.bat`. Para ver la versión web, ejecuta `python server.py` y entra en `http://127.0.0.1:8080`. `Escritorio/compilar.ps1` genera el EXE.
- El acercamiento del mapa vive en `web/map-zoom.js`. Cambia las variables `--map-zoom`, `--map-pan-x` y `--map-pan-y` de `.scene-exterior` en `web/board.css`; su origen (50 % 46 %) debe coincidir en los dos archivos.
- El mapa usa `web/map-motion.js`, `web/map-motion.css`, `web/mapa-lafra.jpg`, `web/mapa-limpio.png` y `web/sprites/`. Se mueven los cinco autos y doce peatones originales. El día y la noche siguen el tema de la oficina (`web/office-theme.js`): claro de 07:00 a 19:00, hora local, salvo que se elija otro con el botón de sol y luna.
- El showroom usa la opción 2 con fondo café oscuro. La ilustración completa es `web/showroom-estatico.png`; los fondos y recortes animados se cargan desde `web/showroom-limpio.png` e `web/interior-sprites/` mediante `web/interior-motion.js`. Los seis personajes hacen gestos en sus puestos.
- IDs de los tres accesos: `recepcion` (Recepción, Ventas y CRM), `estudio` (Administración, Marketing y Propuestas) y `taller` (Operativo, Producción). Los IDs vinculan la navegación con el editor y el tablero.
- El interior de LAFRA usa `web/lafra-interior.jpg`. Sus tres accesos son `lafra-estudio` (Administración y Marketing, arriba), `lafra-taller` (Operativo, izquierda) y `lafra-crm` (CRM y cartera de clientes, mesa de planos). LAFRA guarda sus datos de trabajo por separado en `LAFRA/`.
- Cada escena animada conserva su ilustración completa si falta un recurso. El exterior se comprobó en el escritorio y el showroom en el navegador local, incluyendo accesos, pausa, movimiento reducido y respaldo.
- Los datos reales, la configuración local, las credenciales y los ejecutables se guardan por instalación. Sigue lo indicado en `.gitignore`.

Continúa en [PENDIENTES.md](PENDIENTES.md).
