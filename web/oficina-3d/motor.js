// Dibuja un mundo 3D dentro de un contenedor: cámara isométrica, luz de día o de noche, sombras,
// acercamiento sin pixelarse y detección de clics sobre las zonas.
import { THREE, ponerNoche } from "./kit.js";

const DIA = {
  cielo: 0xfff3df, suelo: 0x8f7f72, hemisferio: 1.45,
  sol: 0xfff0d2, fuerza: 2.3
};
const NOCHE = {
  cielo: 0x5a6aa8, suelo: 0x221c2c, hemisferio: 0.75,
  sol: 0x9db2ff, fuerza: 0.55
};

export function crearVista(contenedor, mundo) {
  const lienzo = document.createElement("canvas");
  lienzo.className = "scene-3d";
  lienzo.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  contenedor.prepend(lienzo);

  const { escena, encuadre, luz } = mundo;
  const hemisferio = new THREE.HemisphereLight(DIA.cielo, DIA.suelo, DIA.hemisferio);
  escena.add(hemisferio);
  const sol = new THREE.DirectionalLight(DIA.sol, DIA.fuerza);
  sol.position.copy(luz.centro).addScaledVector(luz.sol.clone().normalize(), 80);
  sol.target.position.copy(luz.centro);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -luz.sombra, right: luz.sombra, top: luz.sombra, bottom: -luz.sombra, near: 10, far: 180 });
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.03;
  escena.add(sol, sol.target);

  const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  const direccion = new THREE.Vector3(
    Math.cos(encuadre.elevacion) * Math.sin(encuadre.azimut),
    Math.sin(encuadre.elevacion),
    Math.cos(encuadre.elevacion) * Math.cos(encuadre.azimut)
  );
  camara.position.copy(encuadre.objetivo).addScaledVector(direccion, 150);
  camara.lookAt(encuadre.objetivo);

  const vista = { zoom: 1, pan: { x: 0, y: 0 }, origen: { x: 0.5, y: 0.5 } };
  let ancho = 0;
  let alto = 0;
  let noche = false;

  function encuadrar() {
    const aspecto = ancho && alto ? ancho / alto : 1376 / 768;
    const mitadAlto = encuadre.alto / 2;
    const mitadAncho = mitadAlto * aspecto;
    // Ventana visible, en fracciones del encuadre completo (igual que el acercamiento del mapa plano).
    const { zoom, pan, origen } = vista;
    const desde = { x: origen.x + (0 - origen.x - pan.x) / zoom, y: origen.y + (0 - origen.y - pan.y) / zoom };
    const hasta = { x: origen.x + (1 - origen.x - pan.x) / zoom, y: origen.y + (1 - origen.y - pan.y) / zoom };
    camara.left = -mitadAncho + 2 * mitadAncho * desde.x;
    camara.right = -mitadAncho + 2 * mitadAncho * hasta.x;
    camara.top = mitadAlto - 2 * mitadAlto * desde.y;
    camara.bottom = mitadAlto - 2 * mitadAlto * hasta.y;
    camara.updateProjectionMatrix();
  }

  function medir() {
    const caja = lienzo.getBoundingClientRect();
    const nuevoAncho = Math.round(caja.width);
    const nuevoAlto = Math.round(caja.height);
    if (!nuevoAncho || !nuevoAlto || (nuevoAncho === ancho && nuevoAlto === alto)) return false;
    ancho = nuevoAncho;
    alto = nuevoAlto;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(ancho, alto, false);
    encuadrar();
    return true;
  }

  function ponerTema(esNoche) {
    noche = esNoche;
    const t = esNoche ? NOCHE : DIA;
    hemisferio.color.set(t.cielo);
    hemisferio.groundColor.set(t.suelo);
    hemisferio.intensity = t.hemisferio;
    sol.color.set(t.sol);
    sol.intensity = t.fuerza;
    ponerNoche(esNoche);
  }

  const rayo = new THREE.Raycaster();
  const puntero = new THREE.Vector2();
  function elegir(clienteX, clienteY) {
    const caja = lienzo.getBoundingClientRect();
    if (!caja.width || !caja.height) return null;
    puntero.set(((clienteX - caja.left) / caja.width) * 2 - 1, -((clienteY - caja.top) / caja.height) * 2 + 1);
    rayo.setFromCamera(puntero, camara);
    const golpe = rayo.intersectObjects(mundo.zonas, false)[0];
    return golpe ? golpe.object.userData.zona : null;
  }

  const punto = new THREE.Vector3();
  function proyectar(posicion) {
    punto.copy(posicion).project(camara);
    return { x: (punto.x + 1) / 2, y: (1 - punto.y) / 2 };
  }

  return {
    lienzo,
    camara,
    get noche() { return noche; },
    medir,
    ponerTema,
    elegir,
    proyectar,
    acercar(zoom, pan, origen) {
      vista.zoom = zoom;
      vista.pan = { ...pan };
      vista.origen = { ...origen };
      encuadrar();
    },
    dibujar(t) {
      medir();
      mundo.animar?.(t, noche);
      renderer.render(escena, camara);
    },
    info: () => renderer.info
  };
}
