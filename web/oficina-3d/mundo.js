// Un solo mundo: el mapa y, en su lugar, los interiores de Nancy Couture y LAFRA.
// Al entrar a un negocio se oculta su fachada y aparece el cuarto abierto por el frente.
// El taller de LAFRA se arma después de mostrar el mapa (prepararLafra), para que la oficina abra antes.
import { THREE } from "./kit.js";
import { crearMapa } from "./mapa.js";
import { interiorNancy } from "./interior-nc.js";
import { interiorLafra, lucesLafra } from "./interior-lafra.js";
import { crearCalle } from "./calle.js";

export function crearMundo() {
  const escena = new THREE.Scene();
  const mapa = crearMapa(escena);
  const nancy = interiorNancy();
  const luces = lucesLafra();
  const calle = crearCalle(escena);
  escena.add(nancy.grupo, ...nancy.luces, ...luces);
  for (const zona of [...mapa.zonas, ...nancy.zonas]) escena.add(zona);
  let lafra = null;

  const vistas = {
    exterior: { ...mapa.vista, zonas: mapa.zonas, anclas: mapa.anclas },
    interior: { ...nancy.vista, zonas: nancy.zonas, anclas: nancy.anclas },
    get lafra() { return prepararLafra().datos; }
  };

  let actual = "exterior";
  let noche = false;

  function prepararLafra() {
    if (!lafra) {
      lafra = interiorLafra(luces);
      lafra.datos = { ...lafra.vista, zonas: lafra.zonas, anclas: lafra.anclas };
      lafra.grupo.visible = actual === "lafra";
      escena.add(lafra.grupo, ...lafra.zonas);
    }
    return lafra;
  }

  function encenderLuces() {
    for (const luz of nancy.luces) luz.intensity = actual === "interior" && noche ? 9 : 0;
    for (const luz of luces.slice(1)) luz.intensity = actual === "lafra" && noche ? 9 : 0;
    if (actual !== "lafra") luces[0].intensity = 0;
  }

  return {
    escena,
    vistas,
    prepararLafra,
    mostrar(vista) {
      actual = vista;
      if (vista === "lafra") prepararLafra();
      mapa.exteriores.nancy.visible = vista !== "interior";
      nancy.grupo.visible = vista === "interior";
      mapa.exteriores.lafra.visible = vista !== "lafra";
      mapa.exteriores.frenteLafra.visible = vista !== "lafra";
      if (lafra) lafra.grupo.visible = vista === "lafra";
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
