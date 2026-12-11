// La calle con vida: gente que camina por las banquetas, gente sentada en las bancas
// y autos que avanzan por su carril y se esperan en los cruces.
import { THREE, Pieza, F, brillaDeNoche } from "./kit.js";
import { persona, colocar, animarPersona, caminar, PIEL, telefono } from "./personas.js";
import { PISO } from "./mapa.js";

// ---------- Banquetas ----------
// Recorridos cerrados alrededor de cada manzana, por fuera de faroles, árboles y bancas.
export const RUTAS = {
  negocios: [[5.72, 5.66], [5.72, -18.75], [-18.78, -18.75], [-18.78, 5.66]],
  enfrente: [
    [-18.5, 12.38], [-8.2, 12.38], [-8.2, 14.15], [-5.8, 14.15], [-5.8, 12.38], [5.55, 12.38], [5.55, 36.5], [-18.5, 36.5]
  ],
  lifiore: [[12.35, -18.5], [12.35, 5.62], [36.5, 5.62], [36.5, -18.5]]
};

function preparar(puntos) {
  const tramos = [];
  let total = 0;
  puntos.forEach(([x1, z1], i) => {
    const [x2, z2] = puntos[(i + 1) % puntos.length];
    const largo = Math.hypot(x2 - x1, z2 - z1);
    tramos.push({ x1, z1, dx: (x2 - x1) / largo, dz: (z2 - z1) / largo, desde: total });
    total += largo;
  });
  return { tramos, total };
}

function sobre(ruta, distancia, salida) {
  const d = ((distancia % ruta.total) + ruta.total) % ruta.total;
  let tramo = ruta.tramos[0];
  for (const t of ruta.tramos) {
    if (d < t.desde) break;
    tramo = t;
  }
  const avance = d - tramo.desde;
  salida.x = tramo.x1 + tramo.dx * avance;
  salida.z = tramo.z1 + tramo.dz * avance;
  return salida;
}

const ROPA = [0xc94b3a, 0x5b8f6a, 0x3d6ea8, 0xe9b36a, 0xb4a2d6, 0xe8a0a8, 0x7fa7c9, 0xd9a02e, 0x6d6875, 0xf3dfc1];
const PANTALON = [0x2f3a52, 0x3a3f4a, 0x5a4a3c, 0x6b7a8f, 0x2b2b30];
const PELO = [0x2b1d16, 0x3b2a20, 0x5a3a22, 0x8a5a32, 0xd9b26a, 0x9a9a9a];
const PEINADOS = ["largo", "chongo", "coleta", "rizado"];

// Peatones: [ruta, dónde empieza (0 a 1), sentido, velocidad]
const PEATONES = [
  ["negocios", 0.02, 1, 1.15], ["negocios", 0.3, -1, 1.0], ["negocios", 0.55, 1, 1.2], ["negocios", 0.8, -1, 1.05],
  ["enfrente", 0.05, 1, 1.1], ["enfrente", 0.42, -1, 1.2], ["enfrente", 0.75, 1, 0.95],
  ["lifiore", 0.12, -1, 1.1], ["lifiore", 0.6, 1, 1.0]
];

// Bancas del mapa (las mismas de mapa.js): x, z, giro, qué hace.
const SENTADOS = [
  [-1.5, 18.5, 0.4, "leer", -0.35], [14.4, -2, Math.PI / 2, "descansar", 0.3], [21, 14.3, 0, "leer", 0.4]
];

function vestir(i) {
  const mujer = i % 2 === 0;
  return {
    mujer,
    piel: PIEL[(i * 3) % PIEL.length],
    pelo: PELO[(i * 5) % PELO.length],
    peinado: mujer ? PEINADOS[i % PEINADOS.length] : "corto",
    camisa: ROPA[(i * 7) % ROPA.length],
    mangas: i % 3 === 0 ? "cortas" : "largas",
    pantalon: PANTALON[(i * 3) % PANTALON.length],
    falda: mujer && i % 4 === 0 ? ROPA[(i * 3 + 2) % ROPA.length] : null,
    bolsa: mujer && i % 3 === 1 ? 0x8a5a3a : null
  };
}

// ---------- Autos ----------
const VIDRIO = 0x3f566b;
const CROMO = 0xd9d4cc;

let materialLuces = null;
let materialHaz = null;
function luces() {
  materialLuces ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  return materialLuces;
}

// Charco de luz de los faros: solo de noche.
function haz() {
  if (!materialHaz) {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const brillo = ctx.createRadialGradient(32, 120, 4, 32, 80, 70);
    brillo.addColorStop(0, "rgba(255, 236, 170, 0.9)");
    brillo.addColorStop(0.5, "rgba(255, 220, 150, 0.35)");
    brillo.addColorStop(1, "rgba(255, 220, 150, 0)");
    ctx.fillStyle = brillo;
    ctx.fillRect(0, 0, 64, 128);
    const textura = new THREE.CanvasTexture(canvas);
    textura.colorSpace = THREE.SRGBColorSpace;
    materialHaz = new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    brillaDeNoche(materialHaz, 0, 0.75, "opacity");
  }
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.2), materialHaz);
  malla.rotation.x = -Math.PI / 2;
  malla.renderOrder = 2;
  malla.raycast = () => {};
  return malla;
}

const CABINAS = {
  compacto: { largo: 2.2, ancho: 1.2, cabina: 1.25, z: -0.12, alto: 0.48 },
  sedan: { largo: 2.6, ancho: 1.32, cabina: 1.4, z: -0.15, alto: 0.46 },
  camioneta: { largo: 2.75, ancho: 1.34, cabina: 2.15, z: -0.22, alto: 0.62 },
  pickup: { largo: 2.85, ancho: 1.34, cabina: 1.0, z: 0.42, alto: 0.52 }
};

export function auto({ tipo = "sedan", color, techo = color, letrero = false }) {
  const { largo, ancho, cabina, z, alto } = CABINAS[tipo];
  const cuerpo = new Pieza();
  cuerpo.agregar(F.caja(ancho, 0.5, largo, 0.14), color, { y: 0.47 });
  cuerpo.agregar(F.caja(ancho - 0.12, alto, cabina, 0.12), VIDRIO, { y: 0.7 + alto / 2, z });
  cuerpo.agregar(F.caja(ancho - 0.04, 0.1, cabina + 0.04, 0.05), techo, { y: 0.68 + alto, z });
  if (tipo !== "pickup") cuerpo.agregar(F.caja(ancho - 0.09, alto, 0.12, 0.03), techo, { y: 0.7 + alto / 2, z: z - (tipo === "camioneta" ? 0.3 : 0.05) });
  if (letrero) cuerpo.agregar(F.caja(0.4, 0.14, 0.2, 0.04), 0xfaf6ee, { y: 0.78 + alto, z });
  if (tipo === "pickup") {
    // Caja de carga con unas barras de herrería.
    const atras = -largo / 2 + 0.85;
    for (const lado of [-1, 1]) cuerpo.agregar(F.caja(0.08, 0.28, 1.55, 0.03), color, { x: lado * (ancho / 2 - 0.04), y: 0.84, z: atras });
    cuerpo.agregar(F.caja(ancho, 0.28, 0.08, 0.03), color, { y: 0.84, z: -largo / 2 + 0.06 });
    for (let i = 0; i < 4; i += 1) cuerpo.agregar(F.cono(0.035, 0.035, 2.0, 6), 0x8a9099, { x: -0.3 + i * 0.2, y: 0.8, z: atras + 0.2, rx: Math.PI / 2 });
  }
  for (const extremo of [-1, 1]) cuerpo.agregar(F.caja(ancho + 0.04, 0.16, 0.14, 0.05), CROMO, { y: 0.3, z: extremo * largo / 2 });
  for (const [x, zz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const lugar = { x: x * (ancho / 2 - 0.1), y: 0.27, z: zz * (largo / 2 - 0.55), rz: Math.PI / 2 };
    cuerpo.agregar(F.cono(0.27, 0.27, 0.22, 14), 0x2b2b2b, lugar);
    cuerpo.agregar(F.cono(0.12, 0.12, 0.24, 10), 0xcfcfcf, lugar);
  }
  const focos = new Pieza();
  for (const lado of [-1, 1]) {
    focos.agregar(F.caja(0.24, 0.13, 0.05, 0.02), 0xfff2c4, { x: lado * (ancho / 2 - 0.22), y: 0.56, z: largo / 2 + 0.01 });
    focos.agregar(F.caja(0.22, 0.11, 0.05, 0.02), 0xd8352a, { x: lado * (ancho / 2 - 0.2), y: 0.58, z: -largo / 2 - 0.01 });
  }
  const g = new THREE.Group();
  g.add(cuerpo.malla(0.03), focos.malla(0, false, luces()));
  const luz = haz();
  luz.position.set(0, 0.03, largo / 2 + 1.7);
  g.add(luz);
  return { grupo: g, largo };
}

// Carriles: por qué eje avanzan, en qué línea y hacia dónde. Se maneja por la derecha.
const CALLES_X = [[-56, -50], [-25, -19], [6, 12], [37, 43]];
const CALLES_Z = [[-56, -50], [-25, -19], [6, 12], [37, 43]];
const CARRILES = [
  { eje: "x", linea: 10.5, sentido: 1 }, { eje: "x", linea: 7.5, sentido: -1 },
  { eje: "z", linea: 7.5, sentido: 1 }, { eje: "z", linea: 10.5, sentido: -1 },
  { eje: "z", linea: -23.5, sentido: 1 }, { eje: "z", linea: -20.5, sentido: -1 },
  { eje: "x", linea: -20.5, sentido: 1 }, { eje: "x", linea: -23.5, sentido: -1 }
];
const LIMITE = 64;
const ACELERA = 2.4;
const FRENA = 6;

// Cada carril sabe en qué cruces entra: los que comparte con las calles que lo atraviesan.
function crucesDe(carril) {
  const cruzadas = carril.eje === "x" ? CALLES_X : CALLES_Z;
  const propia = (carril.eje === "x" ? CALLES_Z : CALLES_X).findIndex(([a, b]) => carril.linea > a && carril.linea < b);
  return cruzadas.map(([a, b], i) => ({
    clave: carril.eje === "x" ? `${i}|${propia}` : `${propia}|${i}`,
    entrada: carril.sentido > 0 ? a - 0.4 : b + 0.4,
    salida: carril.sentido > 0 ? b + 0.4 : a - 0.4
  }));
}

// Autos: [carril, posición inicial, tipo, color, techo, velocidad, letrero]
const AUTOS = [
  [0, -14, "sedan", 0xc94b3a, 0xc94b3a, 3.6],
  [0, 18, "compacto", 0x7cc4b0, 0xf4efe6, 3.2],
  [1, 4, "camioneta", 0xf0d9a8, 0xf0d9a8, 3.0],
  [1, -30, "sedan", 0xf4efe6, 0xe46c8c, 3.4, true],
  [2, -12, "pickup", 0x1f3f8a, 0x1f3f8a, 3.3],
  [3, 20, "compacto", 0xd9a02e, 0xd9a02e, 3.5],
  [5, 10, "sedan", 0x3d6ea8, 0x3d6ea8, 3.7],
  [6, -2, "sedan", 0x5a8f4a, 0xf4efe6, 3.4],
  [7, 26, "compacto", 0xe8a0a8, 0xe8a0a8, 3.1]
];

export function crearCalle(escena) {
  const raiz = new THREE.Group();
  raiz.name = "calle";
  escena.add(raiz);

  // Peatones
  const rutas = Object.fromEntries(Object.entries(RUTAS).map(([nombre, puntos]) => [nombre, preparar(puntos)]));
  const peatones = PEATONES.map(([nombre, inicio, sentido, velocidad], i) => {
    const p = persona(vestir(i));
    colocar(p, { y: PISO, accion: "caminar" });
    raiz.add(p.raiz);
    const ruta = rutas[nombre];
    return { p, ruta, inicio: inicio * ruta.total, sentido, velocidad };
  });

  // Gente en las bancas
  const sentados = SENTADOS.map(([x, z, giro, accion, corrimiento], i) => {
    const p = persona(vestir(i + 20));
    const dx = Math.cos(giro) * corrimiento + Math.sin(giro) * 0.04;
    const dz = -Math.sin(giro) * corrimiento + Math.cos(giro) * 0.04;
    colocar(p, { x: x + dx, z: z + dz, y: PISO + 0.06, ry: giro, accion, asiento: 0.55, fase: i * 3 });
    if (accion === "leer") p.mano[1].add(telefono());
    raiz.add(p.raiz);
    return p;
  });

  // Autos
  const carriles = CARRILES.map((carril) => ({ ...carril, cruces: crucesDe(carril) }));
  const cruces = new Map();
  const autos = AUTOS.map(([indice, inicio, tipo, color, techo, velocidad, letrero]) => {
    const forma = auto({ tipo, color, techo, letrero });
    const carril = carriles[indice];
    forma.grupo.rotation.y = carril.eje === "x" ? carril.sentido * Math.PI / 2 : (carril.sentido > 0 ? 0 : Math.PI);
    raiz.add(forma.grupo);
    return { ...forma, carril, s: inicio, v: velocidad, maxima: velocidad, tomados: new Set() };
  });

  function soltar(coche, clave) {
    cruces.get(clave)?.delete(coche);
    coche.tomados.delete(clave);
  }

  function avanzar(coche, dt) {
    const { carril, largo } = coche;
    const sentido = carril.sentido;
    const frente = coche.s + sentido * largo / 2;
    const cola = coche.s - sentido * largo / 2;
    let limite = coche.maxima;
    const frenar = (distancia) => {
      limite = Math.min(limite, Math.sqrt(2 * FRENA * Math.max(0, distancia)));
    };
    // El de adelante en el mismo carril.
    for (const otro of autos) {
      if (otro === coche || otro.carril !== carril) continue;
      const distancia = (otro.s - coche.s) * sentido;
      if (distancia > 0) frenar(distancia - (largo + otro.largo) / 2 - 1.4);
    }
    // Cruces: se aparta el cruce antes de entrar; si lo ocupa alguien que va de lado, espera.
    for (const cruce of carril.cruces) {
      const antes = (cruce.entrada - frente) * sentido;
      const pasado = (cola - cruce.salida) * sentido;
      if (pasado > 0) {
        if (coche.tomados.has(cruce.clave)) soltar(coche, cruce.clave);
        continue;
      }
      if (coche.tomados.has(cruce.clave) || antes > 7) continue;
      const ocupantes = cruces.get(cruce.clave) ?? new Map();
      cruces.set(cruce.clave, ocupantes);
      const deLado = [...ocupantes.values()].some((eje) => eje !== carril.eje);
      if (deLado) frenar(antes - 0.3);
      else if (antes < 1.8) {
        ocupantes.set(coche, carril.eje);
        coche.tomados.add(cruce.clave);
      }
    }
    coche.v = coche.v < limite ? Math.min(limite, coche.v + ACELERA * dt) : limite;
    coche.s += sentido * coche.v * dt;
    if (coche.s * sentido > LIMITE) {
      coche.s = -LIMITE * sentido;
      for (const clave of [...coche.tomados]) soltar(coche, clave);
    }
    const { grupo } = coche;
    if (carril.eje === "x") grupo.position.set(coche.s, 0, carril.linea);
    else grupo.position.set(carril.linea, 0, coche.s);
  }

  const aqui = { x: 0, z: 0 };
  const atras = { x: 0, z: 0 };
  const adelante = { x: 0, z: 0 };
  let antes = null;

  function animar(t) {
    const dt = antes === null ? 0 : Math.min(0.1, Math.max(0, t - antes));
    antes = t;
    for (const { p, ruta, inicio, sentido, velocidad } of peatones) {
      const d = inicio + sentido * velocidad * t;
      sobre(ruta, d - sentido * 0.35, atras);
      sobre(ruta, d + sentido * 0.35, adelante);
      aqui.x = (atras.x + adelante.x) / 2;
      aqui.z = (atras.z + adelante.z) / 2;
      p.base.x = aqui.x;
      p.base.z = aqui.z;
      p.raiz.position.set(aqui.x, PISO, aqui.z);
      p.raiz.rotation.y = Math.atan2(adelante.x - atras.x, adelante.z - atras.z);
      caminar(p, (velocidad * t / (0.6 * p.escala)) * Math.PI);
    }
    for (const p of sentados) animarPersona(p, t);
    for (const coche of autos) avanzar(coche, dt);
  }
  animar(0);
  return { raiz, animar, autos };
}
