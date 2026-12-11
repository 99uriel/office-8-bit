// Personas de caricatura para la oficina en 3D. Cada una tiene articulaciones
// (cuello, cintura, hombros, codos, cadera y rodillas) para sentarse, caminar y trabajar.
// Cada parte del cuerpo se dibuja de una sola vez: el color va en cada punto de la figura.
import { THREE, Pieza, F, caja, cilindro, grupo } from "./kit.js";

export const PIEL = [0xf3cfb1, 0xe6b48e, 0xc98d64, 0x9c6a48, 0xf6d9c2];
const OJOS = 0x2b1d16;
const CHAPAS = 0xf09a88;

const CINTURA = 0.9;
const CUELLO = 1.52;
const CARA = 0.16;

function peinar(cabeza, peinado, pelo) {
  const tapa = (r, abertura, inclinacion) => cabeza.agregar(F.casquete(r, abertura), pelo, { y: CARA + 0.005, z: -0.008, rx: inclinacion });
  if (peinado === "largo") {
    tapa(0.186, Math.PI * 0.57, -0.5);
    cabeza.agregar(F.caja(0.33, 0.44, 0.13, 0.06), pelo, { y: CARA - 0.15, z: -0.09 });
    for (const lado of [-1, 1]) cabeza.agregar(F.caja(0.07, 0.3, 0.13, 0.03), pelo, { x: lado * 0.15, y: CARA - 0.08, z: -0.03 });
  } else if (peinado === "chongo") {
    tapa(0.183, Math.PI * 0.56, -0.45);
    cabeza.agregar(F.esfera(0.09, 12, 8), pelo, { y: CARA + 0.13, z: -0.12 });
  } else if (peinado === "coleta") {
    tapa(0.183, Math.PI * 0.56, -0.45);
    cabeza.agregar(F.esfera(0.05, 8, 6), pelo, { y: CARA + 0.05, z: -0.19 });
    cabeza.agregar(F.capsula(0.065, 0.28), pelo, { y: CARA - 0.08, z: -0.22, rx: 0.3 });
  } else if (peinado === "rizado") {
    tapa(0.19, Math.PI * 0.6, -0.4);
    for (let i = 0; i < 9; i += 1) {
      const a = -1.9 + i * 0.475;
      cabeza.agregar(F.esfera(0.075, 10, 8), pelo, { x: Math.sin(a) * 0.17, y: CARA - 0.02 + (i % 2) * 0.07, z: Math.cos(a) * 0.17 * -1 });
    }
  } else {
    tapa(0.182, Math.PI * 0.55, -0.5);
  }
}

// o.mujer cambia la figura; o.falda pinta falda y medias; o.saco pone saco sobre la camisa.
export function persona(o = {}) {
  const {
    mujer = false, piel = PIEL[0], pelo = 0x3b2a20, peinado = mujer ? "largo" : "corto",
    camisa = 0x6d8fb3, saco = null, mangas = "largas", pantalon = 0x3a3f4a, falda = null, medias = null,
    zapatos = 0x2b2420, escala = mujer ? 0.92 : 0.97, mandil = null, careta = null, cinta = false,
    casco = null, lentes = false, bolsa = null
  } = o;
  const tela = saco ?? camisa;
  const ancho = mujer ? 0.93 : 1;
  const raiz = new THREE.Group();
  raiz.scale.setScalar(escala);

  // ---------- Tronco: cadera, torso y cuello; se inclina desde la cintura ----------
  const tronco = new THREE.Group();
  tronco.position.y = CINTURA;
  const cuerpo = new Pieza();
  cuerpo.agregar(F.caja(0.3 * ancho, 0.2, 0.21, 0.07), falda ?? pantalon, { y: 0.92 - CINTURA });
  const perfil = mujer
    ? [[0, 0.95], [0.14, 0.95], [0.126, 1.08], [0.152, 1.26], [0.156, 1.37], [0.11, 1.45], [0, 1.47]]
    : [[0, 0.95], [0.15, 0.95], [0.146, 1.08], [0.168, 1.28], [0.172, 1.38], [0.12, 1.45], [0, 1.47]];
  cuerpo.agregar(F.torno(perfil), tela, { y: -CINTURA, escala: [1, 1, 0.68] });
  cuerpo.agregar(F.cono(0.052, 0.05, 0.12, 10), piel, { y: 1.48 - CINTURA });
  // Cuello en V de la camisa bajo el saco.
  if (saco) cuerpo.agregar(F.cono(0.075, 0.075, 0.03, 3), camisa, { y: 1.375 - CINTURA, z: 0.1, rx: Math.PI / 2 });
  if (mandil) {
    cuerpo.agregar(F.caja(0.22, 0.36, 0.025, 0.01), mandil, { y: 1.2 - CINTURA, z: 0.118 });
    cuerpo.agregar(F.caja(0.34, 0.52, 0.025, 0.01), mandil, { y: 0.78 - CINTURA, z: 0.128 });
  }
  if (cinta) for (const lado of [-1, 1]) cuerpo.agregar(F.caja(0.028, 0.3, 0.01, 0.004), 0xf2c230, { x: lado * 0.07, y: 1.27 - CINTURA, z: 0.118, rz: lado * 0.08 });
  tronco.add(cuerpo.malla());
  raiz.add(tronco);

  // ---------- Cabeza ----------
  const cuello = new THREE.Group();
  cuello.position.y = CUELLO - CINTURA;
  const cabeza = new Pieza();
  cabeza.agregar(F.esfera(0.17, 18, 14), piel, { y: CARA });
  if (peinado !== "largo") for (const lado of [-1, 1]) cabeza.agregar(F.esfera(0.036, 8, 6), piel, { x: lado * 0.167, y: CARA, escala: [0.6, 1, 1] });
  if (casco) {
    cabeza.agregar(F.casquete(0.182, Math.PI * 0.55), pelo, { y: CARA, z: -0.01, rx: -0.6 });
    cabeza.agregar(F.casquete(0.196, Math.PI * 0.5), casco, { y: CARA + 0.03, rx: -0.12 });
    cabeza.agregar(F.cono(0.225, 0.225, 0.022, 18), casco, { y: CARA + 0.035, z: 0.02, rx: -0.12 });
    cabeza.agregar(F.caja(0.05, 0.05, 0.3, 0.02), casco, { y: CARA + 0.215, rx: -0.12 });
  } else {
    peinar(cabeza, peinado, pelo);
  }
  if (careta) cabeza.agregar(F.caja(0.3, 0.36, 0.06, 0.05), 0x353b42, { y: CARA - 0.01, z: 0.17 });
  cuello.add(cabeza.malla());

  // Ojos, nariz y chapas, sin contorno.
  const gestos = new Pieza();
  if (careta) {
    gestos.agregar(F.caja(0.18, 0.07, 0.02, 0.008), 0x4f86a8, { y: CARA + 0.04, z: 0.2 });
  } else {
    for (const lado of [-1, 1]) {
      gestos.agregar(F.esfera(0.024, 8, 6), OJOS, { x: lado * 0.062, y: CARA + 0.02, z: 0.152 });
      gestos.agregar(F.esfera(0.032, 8, 6), CHAPAS, { x: lado * 0.1, y: CARA - 0.04, z: 0.13, escala: [1, 0.6, 0.5] });
      if (lentes) gestos.agregar(F.aro(0.038, 0.008), 0x2b2b2b, { x: lado * 0.064, y: CARA + 0.02, z: 0.172 });
    }
    gestos.agregar(F.esfera(0.026, 8, 6), piel, { y: CARA - 0.02, z: 0.168 });
    if (lentes) gestos.agregar(F.caja(0.05, 0.012, 0.01, 0.004), 0x2b2b2b, { y: CARA + 0.025, z: 0.176 });
  }
  cuello.add(gestos.malla(0, false));
  tronco.add(cuello);

  // ---------- Brazos: 0 = izquierdo (+x), 1 = derecho (-x) ----------
  const hombro = [];
  const codo = [];
  const mano = [];
  for (const lado of [1, -1]) {
    const h = new THREE.Group();
    h.position.set(lado * 0.2 * ancho, 1.38 - CINTURA, 0);
    const brazo = new Pieza();
    if (mangas === "cortas") {
      brazo.agregar(F.capsula(0.05, 0.3), piel, { y: -0.13 });
      brazo.agregar(F.cono(0.068, 0.064, 0.15, 10), tela, { y: -0.05 });
    } else {
      brazo.agregar(F.capsula(0.057, 0.32), tela, { y: -0.13 });
    }
    h.add(brazo.malla());
    const c = new THREE.Group();
    c.position.y = -0.28;
    const antebrazo = new Pieza();
    antebrazo.agregar(F.capsula(mangas === "cortas" ? 0.046 : 0.052, 0.27), mangas === "cortas" ? piel : tela, { y: -0.11 });
    antebrazo.agregar(F.esfera(0.056, 10, 8), piel, { y: -0.27, escala: [0.85, 1.1, 0.8] });
    if (bolsa && lado === 1) {
      antebrazo.agregar(F.aro(0.07, 0.012), bolsa, { y: -0.07, z: 0.05, ry: Math.PI / 2 });
      antebrazo.agregar(F.caja(0.09, 0.2, 0.26, 0.04), bolsa, { y: -0.18, z: 0.05 });
    }
    c.add(antebrazo.malla());
    const m = new THREE.Object3D();
    m.position.y = -0.29;
    c.add(m);
    h.add(c);
    tronco.add(h);
    hombro.push(h);
    codo.push(c);
    mano.push(m);
  }

  // ---------- Piernas ----------
  const cadera = [];
  const rodilla = [];
  for (const lado of [1, -1]) {
    const h = new THREE.Group();
    h.position.set(lado * 0.088 * ancho, 0.88, 0);
    const muslo = new Pieza();
    if (falda) muslo.agregar(F.cono(0.145, 0.115, 0.46, 12), falda, { y: -0.2 });
    else muslo.agregar(F.capsula(0.078, 0.5), pantalon, { y: -0.2 });
    h.add(muslo.malla());
    const r = new THREE.Group();
    r.position.y = -0.42;
    const pierna = new Pieza();
    pierna.agregar(F.capsula(0.062, 0.42), falda ? (medias ?? piel) : pantalon, { y: -0.19 });
    pierna.agregar(F.caja(0.12, 0.09, 0.25, 0.04), zapatos, { y: -0.415, z: 0.045 });
    r.add(pierna.malla());
    h.add(r);
    raiz.add(h);
    cadera.push(h);
    rodilla.push(r);
  }

  return { raiz, tronco, cuello, hombro, codo, mano, cadera, rodilla, escala, base: { x: 0, y: 0, z: 0, ry: 0 }, accion: null, fase: 0 };
}

// Pone a la persona en su lugar y le da una tarea que repite.
export function colocar(p, { x = 0, y = 0, z = 0, ry = 0, accion = "parado", asiento = 0.56, fase = 0 } = {}) {
  p.base = { x, y, z, ry };
  p.accion = accion;
  p.asiento = asiento;
  p.fase = fase;
  p.raiz.position.set(x, y, z);
  p.raiz.rotation.y = ry;
  animarPersona(p, 0);
  return p;
}

// Herramientas que se ponen en la mano (sin fusionar: se mueven con ella).
export function martillo() {
  return grupo({ rx: Math.PI / 2 },
    cilindro(0.022, 0.36, 0x8a5a3a, { y: -0.05, borde: 0.012 }),
    caja(0.07, 0.07, 0.17, 0x3a3e45, { y: 0.28, borde: 0.012 })
  );
}

export function soplete() {
  return grupo({ rx: Math.PI / 2 },
    cilindro(0.03, 0.2, 0x3a3e45, { y: -0.04, borde: 0.01 }),
    cilindro(0.014, 0.12, 0xb8bcc2, { y: 0.16, borde: 0.008 })
  );
}

export function papeles(color = 0xf4f6f8) {
  return caja(0.2, 0.02, 0.27, color, { borde: 0.01, z: 0.02 });
}

export function telefono() {
  return caja(0.07, 0.012, 0.13, 0x2f2f33, { borde: 0.008, z: 0.03 });
}

// ---------- Movimientos ----------
const ondas = (t, ...frecuencias) => frecuencias.reduce((suma, f, i) => suma + Math.sin(t * f + i * 1.7), 0) / frecuencias.length;

function quieto(p) {
  p.raiz.position.set(p.base.x, p.base.y, p.base.z);
  p.raiz.rotation.y = p.base.ry;
  p.tronco.rotation.set(0, 0, 0);
  p.cuello.rotation.set(0, 0, 0);
  p.hombro[0].rotation.set(0.05, 0, 0.1);
  p.hombro[1].rotation.set(0.05, 0, -0.1);
  for (const i of [0, 1]) {
    p.codo[i].rotation.set(-0.15, 0, 0);
    p.mano[i].rotation.set(0, 0, 0);
    p.cadera[i].rotation.set(0, 0, 0);
    p.rodilla[i].rotation.set(0, 0, 0);
  }
}

function sentar(p) {
  const e = p.escala;
  p.raiz.position.y = p.base.y + p.asiento - 0.83 * e;
  const caida = Math.acos(Math.min(1, Math.max(0, (p.asiento - 0.41 * e) / (0.42 * e))));
  const a = Math.min(1.5, Math.max(1.2, caida));
  for (const i of [0, 1]) {
    p.cadera[i].rotation.set(-a, 0, i ? -0.05 : 0.05);
    p.rodilla[i].rotation.set(a - 0.1, 0, 0);
  }
}

// Mira a los lados de vez en cuando, sin girar todo el tiempo.
function mirar(p, t, cuanto = 0.35) {
  const ciclo = (t * 0.13) % 1;
  const hacia = ciclo < 0.25 ? Math.sin(ciclo / 0.25 * Math.PI) : 0;
  p.cuello.rotation.y = hacia * cuanto * (Math.floor(t * 0.13) % 2 ? 1 : -1);
}

function brazosAlFrente(p, hombro, codo, abre = 0.12) {
  p.hombro[0].rotation.set(-hombro, 0, abre);
  p.hombro[1].rotation.set(-hombro, 0, -abre);
  p.codo[0].rotation.set(-codo, 0, 0);
  p.codo[1].rotation.set(-codo, 0, 0);
}

export const ACCIONES = {
  parado(p, t) {
    quieto(p);
    p.tronco.rotation.z = ondas(t, 0.6) * 0.02;
    mirar(p, t);
  },
  teclear(p, t) {
    quieto(p);
    sentar(p);
    brazosAlFrente(p, 0.55, 0.95, -0.05);
    p.codo[0].rotation.x += Math.max(0, Math.sin(t * 13)) * 0.08;
    p.codo[1].rotation.x += Math.max(0, Math.sin(t * 13 + 1.9)) * 0.08;
    p.cuello.rotation.x = -0.05 + ondas(t, 0.5) * 0.04;
    mirar(p, t, 0.25);
  },
  coser(p, t) {
    quieto(p);
    sentar(p);
    p.tronco.rotation.x = 0.18;
    brazosAlFrente(p, 0.7, 0.75, -0.08);
    const empuja = Math.sin(t * 1.6) * 0.1;
    p.hombro[0].rotation.x -= empuja;
    p.hombro[1].rotation.x -= empuja;
    p.cuello.rotation.x = 0.35;
  },
  cortar(p, t) {
    quieto(p);
    sentar(p);
    p.tronco.rotation.x = 0.15;
    brazosAlFrente(p, 0.75, 0.7, -0.05);
    p.codo[1].rotation.x -= Math.abs(Math.sin(t * 5)) * 0.15;
    p.hombro[1].rotation.y = Math.sin(t * 0.8) * 0.15;
    p.cuello.rotation.x = 0.3;
    p.cuello.rotation.y = Math.sin(t * 0.8) * 0.12;
  },
  dibujar(p, t) {
    quieto(p);
    sentar(p);
    p.tronco.rotation.x = 0.2;
    brazosAlFrente(p, 0.7, 0.8, -0.04);
    p.hombro[1].rotation.y = Math.sin(t * 1.3) * 0.18;
    p.codo[1].rotation.x -= Math.sin(t * 2.6) * 0.08;
    p.cuello.rotation.x = 0.35 + ondas(t, 0.4) * 0.05;
  },
  atender(p, t) {
    quieto(p);
    sentar(p);
    brazosAlFrente(p, 0.5, 0.85, 0);
    const habla = Math.max(0, Math.sin(t * 0.7));
    p.hombro[1].rotation.x -= habla * 0.35;
    p.codo[1].rotation.x -= habla * Math.max(0, Math.sin(t * 4)) * 0.3;
    p.cuello.rotation.x = -0.05 + Math.sin(t * 2.1) * 0.05 * habla;
  },
  platicar(p, t) {
    quieto(p);
    p.tronco.rotation.z = ondas(t, 0.5) * 0.03;
    p.raiz.position.x += Math.sin(t * 0.5) * 0.01;
    const habla = Math.max(0, Math.sin(t * 0.7 + 2));
    p.hombro[1].rotation.set(-0.35 - habla * 0.4, 0, -0.25);
    p.codo[1].rotation.x = -1.0 - Math.sin(t * 3.5) * 0.2 * habla;
    p.cuello.rotation.x = Math.sin(t * 2.3) * 0.06;
    p.cuello.rotation.z = Math.sin(t * 0.6) * 0.06;
  },
  revisar(p, t) {
    quieto(p);
    p.hombro[0].rotation.set(-0.5, 0, 0.05);
    p.codo[0].rotation.x = -1.0;
    p.hombro[1].rotation.set(-0.45, 0, -0.1);
    p.codo[1].rotation.x = -1.05;
    p.cuello.rotation.x = 0.35 + ondas(t, 0.7) * 0.05;
    p.tronco.rotation.z = ondas(t, 0.4) * 0.03;
  },
  buscar(p, t) {
    quieto(p);
    const alcanza = Math.max(0, Math.sin(t * 0.6));
    p.hombro[1].rotation.set(-0.4 - alcanza * 0.9, 0, -0.15);
    p.codo[1].rotation.x = -0.2 - alcanza * 0.2;
    p.hombro[0].rotation.set(-0.2, 0, 0.12);
    p.codo[0].rotation.x = -0.9;
    p.cuello.rotation.x = -0.1 * alcanza;
    p.cuello.rotation.y = Math.sin(t * 0.3) * 0.3;
  },
  martillar(p, t) {
    quieto(p);
    p.tronco.rotation.x = 0.2;
    // Sube despacio y baja rápido: un golpe cada 1.1 s.
    const ciclo = (t / 1.1) % 1;
    const alto = ciclo < 0.7 ? Math.sin((ciclo / 0.7) * Math.PI / 2) : 1 - (ciclo - 0.7) / 0.3;
    // Brazo derecho: arriba con la muñeca hacia atrás; al golpear, la cabeza del martillo cae plana.
    p.hombro[1].rotation.set(-0.9 - alto * 1.3, 0, -0.08);
    p.codo[1].rotation.x = -0.6 - alto * 0.6;
    p.mano[1].rotation.x = 1.35 - alto * 1.35;
    p.hombro[0].rotation.set(-0.8, 0, 0.12);
    p.codo[0].rotation.x = -0.65;
    p.cuello.rotation.x = 0.3;
    p.golpe = ciclo;
  },
  soldar(p, t) {
    quieto(p);
    p.tronco.rotation.x = 0.35;
    brazosAlFrente(p, 0.85, 0.55, -0.06);
    p.hombro[1].rotation.y = Math.sin(t * 0.9) * 0.12;
    p.codo[1].rotation.x += Math.sin(t * 17) * 0.015;
    p.cuello.rotation.x = 0.3;
    for (const i of [0, 1]) p.rodilla[i].rotation.x = 0.12;
    for (const i of [0, 1]) p.cadera[i].rotation.x = -0.1;
  },
  leer(p, t) {
    quieto(p);
    sentar(p);
    brazosAlFrente(p, 0.35, 1.25, -0.18);
    p.cuello.rotation.x = 0.4 + ondas(t, 0.3) * 0.05;
  },
  descansar(p, t) {
    quieto(p);
    sentar(p);
    p.hombro[0].rotation.set(-0.3, 0, 0.12);
    p.hombro[1].rotation.set(-0.3, 0, -0.12);
    p.codo[0].rotation.x = -0.5;
    p.codo[1].rotation.x = -0.5;
    mirar(p, t, 0.5);
  }
};

export function animarPersona(p, t) {
  (ACCIONES[p.accion] ?? ACCIONES.parado)(p, t + p.fase);
}

// Al caminar: avance en radianes del paso (lo calcula quien la mueve).
export function caminar(p, paso) {
  const s = Math.sin(paso);
  const c = Math.cos(paso);
  p.tronco.rotation.set(0.03, s * 0.06, 0);
  p.cuello.rotation.set(0, -s * 0.04, 0);
  p.cadera[0].rotation.set(s * 0.45, 0, 0);
  p.cadera[1].rotation.set(-s * 0.45, 0, 0);
  p.rodilla[0].rotation.set(Math.max(0, -c) * 0.75 + 0.05, 0, 0);
  p.rodilla[1].rotation.set(Math.max(0, c) * 0.75 + 0.05, 0, 0);
  p.hombro[0].rotation.set(-s * 0.4, 0, 0.08);
  p.hombro[1].rotation.set(s * 0.4, 0, -0.08);
  p.codo[0].rotation.set(-0.3, 0, 0);
  p.codo[1].rotation.set(-0.3, 0, 0);
  p.raiz.position.y = p.base.y + Math.abs(c) * 0.025;
}

// Chispas que saltan en arco cada vez que algo golpea o suelda.
export function chispas(cantidad = 8, color = 0xffb347, semilla = 1) {
  const material = new THREE.MeshBasicMaterial({ color });
  const forma = new THREE.SphereGeometry(0.022, 5, 4);
  const g = new THREE.Group();
  const rumbos = [];
  let estado = semilla;
  const azar = () => ((estado = (estado * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < cantidad; i += 1) {
    const chispa = new THREE.Mesh(forma, material);
    chispa.raycast = () => {};
    g.add(chispa);
    const a = azar() * Math.PI * 2;
    const v = 0.6 + azar() * 1.1;
    rumbos.push({ x: Math.cos(a) * v, z: Math.sin(a) * v, y: 1.2 + azar() * 1.6, retraso: azar() * 0.08 });
  }
  return {
    grupo: g,
    // momento: segundos desde el golpe (0 = acaba de golpear).
    animar(momento, duracion = 0.45) {
      g.children.forEach((chispa, i) => {
        const r = rumbos[i];
        const s = momento - r.retraso;
        chispa.visible = s >= 0 && s < duracion;
        if (!chispa.visible) return;
        chispa.position.set(r.x * s, r.y * s - 4.9 * s * s, r.z * s);
        chispa.scale.setScalar(1 - s / duracion * 0.6);
      });
    }
  };
}

// Resplandor redondo que se suma a la luz (soldadura, faros).
const resplandores = new Map();
export function resplandor(color, radio = 0.5) {
  if (!resplandores.has(color)) {
    const c = new THREE.Color(color);
    const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const brillo = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    brillo.addColorStop(0, `rgba(${rgb}, 1)`);
    brillo.addColorStop(0.35, `rgba(${rgb}, 0.45)`);
    brillo.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = brillo;
    ctx.fillRect(0, 0, 64, 64);
    const textura = new THREE.CanvasTexture(canvas);
    textura.colorSpace = THREE.SRGBColorSpace;
    resplandores.set(color, textura);
  }
  const material = new THREE.MeshBasicMaterial({ map: resplandores.get(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(radio * 2, radio * 2), material);
  malla.raycast = () => {};
  malla.renderOrder = 3;
  return malla;
}

