// Piezas comunes de la oficina en 3D: materiales de caricatura, contornos, letreros y objetos.
// Todo se dibuja con código: no se usan imágenes.
import * as THREE from "../vendor/three.min.js";

export { THREE };

// Sombreado por escalones, como dibujo animado.
const escalones = new Uint8Array([96, 160, 215, 255]);
const degradado = new THREE.DataTexture(escalones, escalones.length, 1, THREE.RedFormat);
degradado.minFilter = THREE.NearestFilter;
degradado.magFilter = THREE.NearestFilter;
degradado.generateMipmaps = false;
degradado.needsUpdate = true;

const materiales = new Map();

export function mat(color, opciones = {}) {
  const clave = JSON.stringify([color, opciones]);
  if (!materiales.has(clave)) {
    const { brillo, emisivo, transparente, mapa, lados } = opciones;
    const material = new THREE.MeshToonMaterial({ color, gradientMap: degradado });
    if (emisivo) {
      material.emissive = new THREE.Color(emisivo);
      material.emissiveIntensity = brillo ?? 1;
    }
    if (transparente !== undefined) {
      material.transparent = true;
      material.opacity = transparente;
      material.depthWrite = false;
    }
    if (mapa) material.map = mapa;
    if (lados) material.side = THREE.DoubleSide;
    materiales.set(clave, material);
  }
  return materiales.get(clave);
}

// Material que toma el color de cada punto: una persona o un auto se dibuja de una sola vez.
let deColores = null;
export function matColores() {
  deColores ??= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: degradado });
  return deColores;
}

// Figuras sencillas para armar personas y autos con Pieza.
const tono = new THREE.Color();
const lugar = new THREE.Vector3();
const tamano = new THREE.Vector3();
const angulo = new THREE.Euler();
const giro = new THREE.Quaternion();
const matriz = new THREE.Matrix4();

export const F = {
  esfera: (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b),
  // largo: medida total, con las puntas redondas.
  capsula: (r, largo) => new THREE.CapsuleGeometry(r, Math.max(0.001, largo - 2 * r), 3, 10),
  caja: (w, h, d, r = 0.03) => new THREE.RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2)),
  torno: (perfil, lados = 14) => new THREE.LatheGeometry(perfil.map(([r, h]) => new THREE.Vector2(r, h)), lados),
  cono: (abajo, arriba, alto, lados = 12) => new THREE.CylinderGeometry(arriba, abajo, alto, lados),
  casquete: (r, abertura) => new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, abertura),
  aro: (r, grueso) => new THREE.TorusGeometry(r, grueso, 5, 14)
};

// Varias figuras de distinto color que se mueven juntas y se dibujan de una sola vez.
export class Pieza {
  constructor() {
    this.partes = [];
  }

  agregar(geometria, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, escala = null } = {}) {
    geometria.deleteAttribute("uv");
    matriz.compose(lugar.set(x, y, z), giro.setFromEuler(angulo.set(rx, ry, rz)), escala ? tamano.set(...escala) : tamano.set(1, 1, 1));
    geometria.applyMatrix4(matriz);
    tono.setHex(color);
    const total = geometria.attributes.position.count;
    const colores = new Float32Array(total * 3);
    for (let i = 0; i < total; i += 1) {
      colores[i * 3] = tono.r;
      colores[i * 3 + 1] = tono.g;
      colores[i * 3 + 2] = tono.b;
    }
    geometria.setAttribute("color", new THREE.BufferAttribute(colores, 3));
    this.partes.push(geometria);
    return this;
  }

  malla(grosor = 0.018, sombra = true, material = matColores()) {
    const indexadas = this.partes.every((p) => p.index);
    const lista = indexadas ? this.partes : this.partes.map((p) => (p.index ? p.toNonIndexed() : p));
    const malla = new THREE.Mesh(THREE.mergeGeometries(lista, false), material);
    malla.castShadow = sombra;
    malla.receiveShadow = true;
    if (grosor) contorno(malla, grosor);
    return malla;
  }
}

// Material con dibujo (ladrillo, duela, ventanas).
export function matTextura(textura, opciones = {}) {
  const material = new THREE.MeshToonMaterial({ color: opciones.color ?? 0xffffff, map: textura, gradientMap: degradado });
  if (opciones.emisivo) {
    material.emissive = new THREE.Color(0xffffff);
    material.emissiveMap = opciones.emisivo;
  }
  if (opciones.recorte) material.alphaTest = opciones.recorte;
  return material;
}

export function repetir(textura, x, y) {
  textura.wrapS = THREE.RepeatWrapping;
  textura.wrapT = THREE.RepeatWrapping;
  textura.repeat.set(x, y);
  return textura;
}

// Contorno de tinta: copia por dentro, un poco más grande y vista de espaldas.
const tintas = new Map();
function tinta(grosor, color) {
  const clave = grosor + "|" + color;
  if (!tintas.has(clave)) {
    const material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.grosor = { value: grosor };
      shader.vertexShader = "uniform float grosor;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        "vec3 transformed = position + normalize(normal) * grosor;"
      );
    };
    material.customProgramCacheKey = () => "tinta" + clave;
    material.userData.tinta = true;
    tintas.set(clave, material);
  }
  return tintas.get(clave);
}

const cascos = new WeakMap();
function casco(geometria) {
  if (!cascos.has(geometria)) {
    const copia = geometria.clone();
    for (const nombre of Object.keys(copia.attributes)) if (nombre !== "position") copia.deleteAttribute(nombre);
    const unida = THREE.mergeVertices(copia, 1e-3);
    unida.computeVertexNormals();
    cascos.set(geometria, unida);
  }
  return cascos.get(geometria);
}

export const TINTA = 0x2b1d16;

export function contorno(malla, grosor = 0.035, color = TINTA) {
  const borde = new THREE.Mesh(casco(malla.geometry), tinta(grosor, color));
  borde.userData.esContorno = true;
  borde.raycast = () => {};
  malla.add(borde);
  return malla;
}

function colocar(objeto, { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0 } = {}) {
  objeto.position.set(x, y, z);
  objeto.rotation.set(rx, ry, rz);
  return objeto;
}

function terminar(malla, o) {
  malla.castShadow = o.sombra !== false;
  malla.receiveShadow = true;
  if (o.borde !== false) contorno(malla, o.borde ?? 0.035);
  return colocar(malla, o);
}

const cajas = new Map();
// Caja redondeada apoyada en el piso: y es la base.
export function caja(ancho, alto, fondo, color, o = {}) {
  const radio = Math.min(o.r ?? 0.04, ancho / 2.2, alto / 2.2, fondo / 2.2);
  const clave = [ancho, alto, fondo, radio].join("|");
  if (!cajas.has(clave)) {
    const segmentos = Math.max(ancho, alto, fondo) > 1.5 ? 2 : 1;
    const geometria = new THREE.RoundedBoxGeometry(ancho, alto, fondo, segmentos, radio);
    geometria.translate(0, alto / 2, 0);
    cajas.set(clave, geometria);
  }
  const malla = new THREE.Mesh(cajas.get(clave), o.material ?? mat(color, o.m));
  return terminar(malla, o);
}

export function cilindro(radio, alto, color, o = {}) {
  const geometria = new THREE.CylinderGeometry(o.arriba ?? radio, radio, alto, o.lados ?? 16);
  geometria.translate(0, alto / 2, 0);
  return terminar(new THREE.Mesh(geometria, o.material ?? mat(color, o.m)), o);
}

export function esfera(radio, color, o = {}) {
  const geometria = new THREE.SphereGeometry(radio, o.lados ?? 14, Math.max(8, (o.lados ?? 14) - 4));
  const malla = terminar(new THREE.Mesh(geometria, o.material ?? mat(color, o.m)), o);
  if (o.escala) malla.scale.set(...o.escala);
  return malla;
}

// Figura de revolución: perfil [[radio, altura], ...].
export function torno(perfil, color, o = {}) {
  const puntos = perfil.map(([r, h]) => new THREE.Vector2(r, h));
  return terminar(new THREE.Mesh(new THREE.LatheGeometry(puntos, o.lados ?? 18), o.material ?? mat(color, o.m)), o);
}

export function grupo(o = {}, ...hijos) {
  const g = colocar(new THREE.Group(), o);
  if (hijos.length) g.add(...hijos);
  return g;
}

// Textura dibujada en un lienzo: letreros, ventanas, duelas.
export function lienzo(ancho, alto, dibujar) {
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  dibujar(canvas.getContext("2d"), ancho, alto);
  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 4;
  return textura;
}

export function placa(ancho, alto, textura, o = {}) {
  const material = o.basico
    ? new THREE.MeshBasicMaterial({ map: textura, transparent: true })
    : new THREE.MeshToonMaterial({ map: textura, gradientMap: degradado, transparent: true });
  if (o.brilla) {
    material.emissive = new THREE.Color(0xffffff);
    material.emissiveMap = textura;
    brillaDeNoche(material, 0, o.brilla);
  }
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), material);
  malla.receiveShadow = !o.basico;
  return colocar(malla, o);
}

export function letrero(texto, o = {}) {
  const { ancho = 4, alto = 1, fondo = null, color = "#2b1d16", fuente = "bold 120px Georgia, serif", borde = null, sub = null, colorSub = color } = o;
  const escala = 256;
  const textura = lienzo(Math.round(ancho * escala), Math.round(alto * escala), (ctx, w, h) => {
    if (fondo) {
      ctx.fillStyle = fondo;
      ctx.beginPath();
      ctx.roundRect(4, 4, w - 8, h - 8, 18);
      ctx.fill();
    }
    if (borde) {
      ctx.strokeStyle = borde;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.roundRect(14, 14, w - 28, h - 28, 12);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = fuente;
    let medida = ctx.measureText(texto).width;
    if (medida > w * 0.9) ctx.font = fuente.replace(/\d+px/, (m) => Math.floor(parseInt(m) * (w * 0.9) / medida) + "px");
    ctx.fillText(texto, w / 2, sub ? h * 0.42 : h / 2);
    if (sub) {
      ctx.fillStyle = colorSub;
      ctx.font = o.fuenteSub ?? "bold 56px system-ui, sans-serif";
      ctx.fillText(sub, w / 2, h * 0.78);
    }
  });
  return placa(ancho, alto, textura, o);
}

// Árbol de copa redonda, como en el mapa original.
export function arbol(o = {}) {
  const alto = o.alto ?? 2.2;
  const verde = o.verde ?? 0x5d9b3c;
  return grupo(o,
    cilindro(0.14, alto * 0.55, 0x6b4a32, { lados: 8 }),
    esfera(alto * 0.36, verde, { y: alto * 0.72, lados: 12 }),
    esfera(alto * 0.26, verde, { x: alto * 0.2, y: alto * 0.6, z: alto * 0.12, lados: 10 }),
    esfera(alto * 0.24, 0x6fae48, { x: -alto * 0.16, y: alto * 0.92, z: -alto * 0.08, lados: 10 }),
  );
}

export function pino(o = {}) {
  const alto = o.alto ?? 2.6;
  return grupo(o,
    cilindro(0.12, alto * 0.3, 0x6b4a32, { lados: 8 }),
    cilindro(alto * 0.32, alto * 0.45, 0x3f7f3a, { arriba: alto * 0.12, y: alto * 0.25, lados: 10 }),
    cilindro(alto * 0.24, alto * 0.4, 0x4b8f43, { arriba: 0.02, y: alto * 0.55, lados: 10 }),
  );
}

export function arbusto(o = {}) {
  return grupo(o,
    esfera(0.45, 0x5a9440, { y: 0.3, escala: [1.3, 0.8, 1] }),
    esfera(0.32, 0x6aa84a, { x: 0.35, y: 0.28, z: 0.15, escala: [1, 0.8, 1] }),
  );
}

// Farol: la bombilla se enciende de noche.
export function farol(o = {}) {
  const bombilla = esfera(0.16, 0xfff1c2, { y: 3.05, m: { emisivo: 0xffd27a, brillo: 0.15 }, borde: false });
  bombilla.userData.bombilla = true;
  return grupo(o,
    cilindro(0.07, 3, 0x3a3f47, { lados: 8 }),
    caja(0.12, 0.12, 0.7, 0x3a3f47, { y: 2.95, z: 0.3, r: 0.03 }),
    grupo({ z: 0.62 }, bombilla, cilindro(0.2, 0.12, 0x3a3f47, { y: 3.12, arriba: 0.08, lados: 10 })),
  );
}

export function maceta(o = {}) {
  return grupo(o,
    cilindro(0.22, 0.35, o.colorMaceta ?? 0xb7774f, { arriba: 0.26, lados: 12 }),
    esfera(0.32, 0x5a9440, { y: 0.55, escala: [1, 1.15, 1] }),
    esfera(0.2, 0x6fae48, { x: 0.15, y: 0.78, z: 0.05 }),
  );
}

export function extruir(forma, profundidad, color, o = {}) {
  const geometria = new THREE.ExtrudeGeometry(forma, {
    depth: profundidad,
    bevelEnabled: o.bisel !== false,
    bevelSize: o.bisel ?? 0.03,
    bevelThickness: o.bisel ?? 0.03,
    bevelSegments: 2,
    curveSegments: o.curvas ?? 16
  });
  geometria.translate(0, 0, -profundidad / 2);
  return terminar(new THREE.Mesh(geometria, o.material ?? mat(color, o.m)), o);
}

// Rectángulo con esquinas redondeadas para extruir.
export function formaRedonda(ancho, alto, radio) {
  const forma = new THREE.Shape();
  const x = -ancho / 2;
  forma.moveTo(x + radio, 0);
  forma.lineTo(x + ancho - radio, 0);
  forma.quadraticCurveTo(x + ancho, 0, x + ancho, radio);
  forma.lineTo(x + ancho, alto - radio);
  forma.quadraticCurveTo(x + ancho, alto, x + ancho - radio, alto);
  forma.lineTo(x + radio, alto);
  forma.quadraticCurveTo(x, alto, x, alto - radio);
  forma.lineTo(x, radio);
  forma.quadraticCurveTo(x, 0, x + radio, 0);
  return forma;
}

// Números al azar que se repiten igual cada vez: la ciudad no cambia al recargar.
export function azar(semilla = 1) {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Materiales que cambian entre el día y la noche.
const deNoche = new Map();
export function brillaDeNoche(material, dia = 0, noche = 1, propiedad = "emissiveIntensity") {
  deNoche.set(material.uuid + propiedad, { material, dia, noche, propiedad });
  material[propiedad] = dia;
  return material;
}

export function ponerNoche(esNoche) {
  for (const { material, dia, noche, propiedad } of deNoche.values()) material[propiedad] = esNoche ? noche : dia;
}

// Junta todas las piezas fijas que comparten material: menos llamadas a la tarjeta de video.
export function fusionar(raiz) {
  raiz.updateMatrixWorld(true);
  const inversa = raiz.matrixWorld.clone().invert();
  const relativa = new THREE.Matrix4();
  const grupos = new Map();
  const quitar = [];
  raiz.traverse((objeto) => {
    if (objeto.userData.fijo === false) return;
    let padre = objeto;
    while (padre && padre !== raiz) {
      if (padre.userData.fijo === false) return;
      padre = padre.parent;
    }
    if (!objeto.isMesh || objeto.isInstancedMesh) return;
    const clave = objeto.material.uuid + "|" + objeto.castShadow + "|" + objeto.receiveShadow;
    if (!grupos.has(clave)) grupos.set(clave, { material: objeto.material, sombra: objeto.castShadow, recibe: objeto.receiveShadow, piezas: [] });
    const geometria = objeto.geometry.clone().applyMatrix4(relativa.multiplyMatrices(inversa, objeto.matrixWorld));
    grupos.get(clave).piezas.push(geometria);
    quitar.push(objeto);
  });
  const quitados = new Set(quitar);
  for (const objeto of quitar) {
    for (const hijo of [...objeto.children]) if (!quitados.has(hijo)) raiz.attach(hijo);
  }
  for (const objeto of quitar) objeto.removeFromParent();
  const fusionado = new THREE.Group();
  fusionado.name = "fusionado";
  for (const { material, sombra, recibe, piezas } of grupos.values()) {
    const nombres = Object.keys(piezas[0].attributes).filter((nombre) => piezas.every((p) => p.attributes[nombre]));
    const conIndice = piezas.every((p) => p.index);
    const listas = piezas.map((p) => {
      for (const nombre of Object.keys(p.attributes)) if (!nombres.includes(nombre)) p.deleteAttribute(nombre);
      return conIndice ? p : (p.index ? p.toNonIndexed() : p);
    });
    const geometria = THREE.mergeGeometries(listas, false);
    if (!geometria) continue;
    const malla = new THREE.Mesh(geometria, material);
    malla.castShadow = sombra;
    malla.receiveShadow = recibe;
    if (material.userData.tinta) malla.raycast = () => {};
    fusionado.add(malla);
  }
  raiz.add(fusionado);
  return fusionado;
}
