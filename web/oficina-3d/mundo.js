// Un solo mundo: el mapa y, en su lugar, los interiores de Nancy Couture y LAFRA.
// Al entrar a un negocio se oculta su fachada y aparece el cuarto abierto por el frente.
import { THREE } from "./kit.js";
import { crearMapa } from "./mapa.js";
import { interiorNancy } from "./interior-nc.js";
import { interiorLafra } from "./interior-lafra.js";
import { crearCalle } from "./calle.js";

export function crearMundo() {
  const escena = new THREE.Scene();
  const mapa = crearMapa(escena);
  const nancy = interiorNancy();
  const lafra = interiorLafra();
  const calle = crearCalle(escena);
  escena.add(nancy.grupo, lafra.grupo, ...nancy.luces, ...lafra.luces);
  for (const zona of [...mapa.zonas, ...nancy.zonas, ...lafra.zonas]) escena.add(zona);

  const vistas = {
    exterior: { ...mapa.vista, zonas: mapa.zonas, anclas: mapa.anclas },
    interior: { ...nancy.vista, zonas: nancy.zonas, anclas: nancy.anclas },
    lafra: { ...lafra.vista, zonas: lafra.zonas, anclas: lafra.anclas }
  };

  let actual = "exterior";
  let noche = false;

  function encenderLuces() {
    for (const luz of nancy.luces) luz.intensity = actual === "interior" && noche ? 9 : 0;
    for (const luz of lafra.luces.slice(1)) luz.intensity = actual === "lafra" && noche ? 9 : 0;
    if (actual !== "lafra") lafra.luces[0].intensity = 0;
  }

  return {
    escena,
    vistas,
    mostrar(vista) {
      actual = vista;
      mapa.exteriores.nancy.visible = vista !== "interior";
      nancy.grupo.visible = vista === "interior";
      mapa.exteriores.lafra.visible = vista !== "lafra";
      mapa.exteriores.frenteLafra.visible = vista !== "lafra";
      lafra.grupo.visible = vista === "lafra";
      encenderLuces();
    },
    ponerNoche(valor) {
      noche = valor;
      encenderLuces();
    },
    animar(t) {
      mapa.animar(t, noche);
      calle.animar(t);
      if (actual === "interior") nancy.animar(t);
      if (actual === "lafra") lafra.animar(t, noche);
    }
  };
}
