// Dibuja el mundo 3D en un lienzo: cámara isométrica que vuela entre el mapa y los interiores,
// luz de día o de noche, sombras, acercamiento sin pixelarse y clics sobre las zonas.
import { THREE, lienzo as dibujarLienzo, ponerNoche } from "./kit.js";

const DIA = { cielo: 0xfff3df, suelo: 0x8f7f72, hemisferio: 1.45, sol: 0xfff0d2, fuerza: 2.3 };
const NOCHE = { cielo: 0x5a6aa8, suelo: 0x221c2c, hemisferio: 0.75, sol: 0x9db2ff, fuerza: 0.55 };
const DURACION = 900;
const ASPECTO = 1376 / 768;

const suave = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function copiarPose(vista) {
  return {
    objetivo: vista.objetivo.clone(), alto: vista.alto, azimut: vista.azimut, elevacion: vista.elevacion,
    sol: vista.sol.clone().normalize(), sombra: vista.sombra, centro: vista.centro.clone()
  };
}

function mezclar(a, b, t) {
  let giro = b.azimut - a.azimut;
  if (giro > Math.PI) giro -= Math.PI * 2;
  if (giro < -Math.PI) giro += Math.PI * 2;
  return {
    objetivo: a.objetivo.clone().lerp(b.objetivo, t),
    alto: a.alto + (b.alto - a.alto) * t,
    azimut: a.azimut + giro * t,
    elevacion: a.elevacion + (b.elevacion - a.elevacion) * t,
    sol: a.sol.clone().lerp(b.sol, t).normalize(),
    sombra: a.sombra + (b.sombra - a.sombra) * t,
    centro: a.centro.clone().lerp(b.centro, t)
  };
}

let texturaResalte = null;
function materialResalte() {
  if (!texturaResalte) {
    texturaResalte = dibujarLienzo(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "rgba(255, 214, 120, 0.22)";
      ctx.strokeStyle = "rgba(255, 196, 80, 0.95)";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.roundRect(10, 10, w - 20, h - 20, 40);
      ctx.fill();
      ctx.stroke();
    });
  }
  return new THREE.MeshBasicMaterial({
    map: texturaResalte, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
}

export function crearVista(contenedor, mundo) {
  const lienzo = document.createElement("canvas");
  lienzo.className = "scene-3d";
  lienzo.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  contenedor.prepend(lienzo);

  const { escena, vistas } = mundo;
  const hemisferio = new THREE.HemisphereLight(DIA.cielo, DIA.suelo, DIA.hemisferio);
  const sol = new THREE.DirectionalLight(DIA.sol, DIA.fuerza);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.bias = -0.0015;
  sol.shadow.normalBias = 0.07;
  escena.add(hemisferio, sol, sol.target);

  const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  const zoom = { valor: 1, pan: { x: 0, y: 0 }, origen: { x: 0.5, y: 0.5 } };
  let nombre = "exterior";
  let pose = copiarPose(vistas.exterior);
  let viaje = null;
  let ancho = 0;
  let alto = 0;
  let noche = false;

  function colocar() {
    const direccion = new THREE.Vector3(
      Math.cos(pose.elevacion) * Math.sin(pose.azimut),
      Math.sin(pose.elevacion),
      Math.cos(pose.elevacion) * Math.cos(pose.azimut)
    );
    camara.position.copy(pose.objetivo).addScaledVector(direccion, 150);
    camara.up.set(0, 1, 0);
    camara.lookAt(pose.objetivo);

    // El encuadre de cada vista está pensado para 1376 × 768. Si el lienzo es más angosto
    // (el panel abierto a la derecha), se conserva todo el ancho y se ve más calle arriba y abajo.
    const aspecto = ancho && alto ? ancho / alto : ASPECTO;
    let mitadAlto = pose.alto / 2;
    if (aspecto < ASPECTO) mitadAlto *= ASPECTO / aspecto;
    const mitadAncho = mitadAlto * aspecto;
    // Ventana visible, en fracciones del encuadre completo (igual que el acercamiento del mapa plano).
    const { valor, pan, origen } = zoom;
    const desde = { x: origen.x + (0 - origen.x - pan.x) / valor, y: origen.y + (0 - origen.y - pan.y) / valor };
    const hasta = { x: origen.x + (1 - origen.x - pan.x) / valor, y: origen.y + (1 - origen.y - pan.y) / valor };
    camara.left = -mitadAncho + 2 * mitadAncho * desde.x;
    camara.right = -mitadAncho + 2 * mitadAncho * hasta.x;
    camara.top = mitadAlto - 2 * mitadAlto * desde.y;
    camara.bottom = mitadAlto - 2 * mitadAlto * hasta.y;
    camara.updateProjectionMatrix();
    camara.updateMatrixWorld();

    sol.position.copy(pose.centro).addScaledVector(pose.sol, 80);
    sol.target.position.copy(pose.centro);
    const sombra = sol.shadow.camera;
    sombra.left = -pose.sombra;
    sombra.right = pose.sombra;
    sombra.top = pose.sombra;
    sombra.bottom = -pose.sombra;
    sombra.near = 10;
    sombra.far = 180;
    sombra.updateProjectionMatrix();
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
    colocar();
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
    mundo.ponerNoche(esNoche);
  }

  function ponerVista(siguiente, animado = true) {
    if (!vistas[siguiente]) return;
    nombre = siguiente;
    mundo.mostrar(siguiente);
    resaltar(null);
    const destino = copiarPose(vistas[siguiente]);
    if (animado) viaje = { desde: pose, hasta: destino, inicio: performance.now() };
    else {
      viaje = null;
      pose = destino;
    }
    colocar();
  }

  const rayo = new THREE.Raycaster();
  const puntero = new THREE.Vector2();
  function elegir(clienteX, clienteY) {
    const caja = lienzo.getBoundingClientRect();
    if (!caja.width || !caja.height || viaje) return null;
    puntero.set(((clienteX - caja.left) / caja.width) * 2 - 1, -((clienteY - caja.top) / caja.height) * 2 + 1);
    rayo.setFromCamera(puntero, camara);
    const golpe = rayo.intersectObjects(vistas[nombre].zonas, false)[0];
    return golpe ? golpe.object.userData.zona : null;
  }

  const resaltes = new Map();
  let resaltado = null;
  function resaltar(id) {
    if (id === resaltado) return false;
    resaltado = id;
    for (const malla of resaltes.values()) malla.visible = false;
    if (!id) return true;
    for (const zona of vistas[nombre].zonas) {
      if (zona.userData.zona !== id) continue;
      if (!resaltes.has(zona)) {
        const { x, z, w, d, y } = zona.userData.huella;
        const extra = nombre === "exterior" ? 1.6 : 0.2;
        const malla = new THREE.Mesh(new THREE.PlaneGeometry(w + extra, d + extra), materialResalte());
        malla.rotation.x = -Math.PI / 2;
        malla.position.set(x, y + (nombre === "exterior" ? 0.03 : 0.16), z);
        malla.renderOrder = 4;
        escena.add(malla);
        resaltes.set(zona, malla);
      }
      resaltes.get(zona).visible = true;
    }
    return true;
  }

  const punto = new THREE.Vector3();
  function proyectar(posicion) {
    punto.copy(posicion).project(camara);
    return { x: (punto.x + 1) / 2, y: (1 - punto.y) / 2 };
  }

  mundo.mostrar("exterior");
  colocar();

  return {
    lienzo,
    get noche() { return noche; },
    get vista() { return nombre; },
    get viajando() { return Boolean(viaje); },
    anclas: (vista = nombre) => vistas[vista].anclas,
    medir,
    ponerTema,
    ponerVista,
    elegir,
    resaltar,
    proyectar,
    acercar(valor, pan, origen) {
      zoom.valor = valor;
      zoom.pan = { ...pan };
      zoom.origen = { ...origen };
      colocar();
    },
    dibujar(t) {
      medir();
      if (viaje) {
        const avance = Math.min(1, (performance.now() - viaje.inicio) / DURACION);
        pose = mezclar(viaje.desde, viaje.hasta, suave(avance));
        if (avance >= 1) viaje = null;
        colocar();
      }
      mundo.animar(t);
      renderer.render(escena, camara);
    },
    info: () => renderer.info
  };
}
