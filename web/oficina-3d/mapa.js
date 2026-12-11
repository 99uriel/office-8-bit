// Mapa de negocios en 3D: Nancy Couture en la esquina, LAFRA a su lado y el terreno de LIFIORE.
// Solo espacios: las personas y los carros vienen después.
import {
  THREE, mat, matTextura, repetir, caja, cilindro, esfera, torno, grupo, lienzo, placa, letrero,
  arbol, pino, arbusto, farol, maceta, extruir, azar, brillaDeNoche, fusionar, contorno
} from "./kit.js";

export const C = {
  asfalto: 0x6e6a75,
  banqueta: 0xdcd3ca,
  pasto: 0x8cc45c,
  linea: 0xf6f1e4,
  crema: 0xf4e6c9,
  cafe: 0x4d3427,
  cafeClaro: 0x6d4a36,
  dorado: 0xd1a24f,
  vidrio: 0x3f4d63,
  techo: 0x9a8f88,
  techoOscuro: 0x5f5956,
  acero: 0x3b3838,
  aceroClaro: 0x6c6a6b,
  madera: 0xbb8a5a,
  tierra: 0xcfa66b,
  vitrina: 0xf7e7c8
};

export const PISO = 0.22;

function rectangulo(x0, x1, z0, z1) {
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
}

// ---------- Texturas dibujadas ----------

export function texturaLadrillo() {
  return repetir(lienzo(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#9b5a42";
    ctx.fillRect(0, 0, w, h);
    const fila = 32;
    for (let y = 0; y < h; y += fila) {
      const desfase = (y / fila) % 2 ? 32 : 0;
      for (let x = -64; x < w + 64; x += 64) {
        const tono = 0.9 + ((x * 7 + y * 13) % 17) / 100;
        ctx.fillStyle = `rgb(${Math.round(160 * tono)}, ${Math.round(92 * tono)}, ${Math.round(66 * tono)})`;
        ctx.fillRect(x + desfase + 3, y + 3, 58, fila - 6);
      }
    }
    ctx.strokeStyle = "rgba(60, 30, 20, 0.35)";
    ctx.lineWidth = 2;
    for (let y = 0; y <= h; y += fila) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }), 3, 2.4);
}

function texturaTablas(color = "#bb8a5a") {
  return lienzo(128, 128, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(70, 40, 20, 0.55)";
    ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });
}

// Ventanas de edificios: dibujo de día y lista de cuáles se encienden de noche.
function ventanas(ancho, alto, opciones, aleatorio) {
  const escala = 40;
  const w = Math.max(64, Math.round(ancho * escala));
  const h = Math.max(64, Math.round(alto * escala));
  const columnas = Math.max(1, Math.round(ancho / opciones.paso));
  const filas = Math.max(1, Math.round(alto / opciones.piso));
  const huecos = [];
  for (let fila = 0; fila < filas; fila += 1) {
    for (let columna = 0; columna < columnas; columna += 1) {
      const cx = (columna + 0.5) * w / columnas;
      const cy = (fila + 0.5) * h / filas;
      huecos.push({ x: cx - w / columnas * 0.28, y: cy - h / filas * 0.3, w: w / columnas * 0.56, h: h / filas * 0.58, prendida: aleatorio() < 0.55 });
    }
  }
  const dia = lienzo(w, h, (ctx) => {
    for (const v of huecos) {
      ctx.fillStyle = opciones.marco;
      ctx.fillRect(v.x - 5, v.y - 5, v.w + 10, v.h + 12);
      ctx.fillStyle = "#2b1d16";
      ctx.fillRect(v.x - 2, v.y - 2, v.w + 4, v.h + 4);
      ctx.fillStyle = "#58708e";
      ctx.fillRect(v.x, v.y, v.w, v.h);
      ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
      ctx.beginPath();
      ctx.moveTo(v.x, v.y + v.h * 0.55);
      ctx.lineTo(v.x + v.w * 0.55, v.y);
      ctx.lineTo(v.x + v.w * 0.8, v.y);
      ctx.lineTo(v.x, v.y + v.h * 0.85);
      ctx.fill();
      ctx.fillStyle = "#2b1d16";
      ctx.fillRect(v.x + v.w / 2 - 1.5, v.y, 3, v.h);
      ctx.fillStyle = opciones.marco;
      ctx.fillRect(v.x - 7, v.y + v.h + 4, v.w + 14, 5);
    }
  });
  const noche = lienzo(w, h, (ctx) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    for (const v of huecos) {
      if (!v.prendida) continue;
      ctx.fillStyle = "#ffcf7a";
      ctx.fillRect(v.x, v.y, v.w, v.h);
    }
  });
  const material = matTextura(dia, { emisivo: noche, recorte: 0.5 });
  material.transparent = false;
  return brillaDeNoche(material, 0, 0.95);
}

// Charco de luz del farol en el piso, solo de noche.
let luzFarol = null;
function charcoDeLuz(radio = 2.6) {
  if (!luzFarol) {
    const textura = lienzo(128, 128, (ctx, w, h) => {
      const degradado = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      degradado.addColorStop(0, "rgba(255, 214, 140, 0.85)");
      degradado.addColorStop(0.45, "rgba(255, 190, 110, 0.35)");
      degradado.addColorStop(1, "rgba(255, 180, 100, 0)");
      ctx.fillStyle = degradado;
      ctx.fillRect(0, 0, w, h);
    });
    luzFarol = new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    brillaDeNoche(luzFarol, 0, 1, "opacity");
  }
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(radio * 2, radio * 2), luzFarol);
  malla.rotation.x = -Math.PI / 2;
  malla.renderOrder = 2;
  return malla;
}

function bombillasDeNoche() {
  brillaDeNoche(mat(0xfff1c2, { emisivo: 0xffd27a, brillo: 0.15 }), 0.15, 1.8);
}

// ---------- Calles ----------

const CALLES_X = [[-56, -50], [-25, -19], [6, 12], [37, 43]];
const CALLES_Z = [[-56, -50], [-25, -19], [6, 12], [37, 43]];

function calles(escena) {
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), mat(C.asfalto));
  piso.rotation.x = -Math.PI / 2;
  piso.receiveShadow = true;
  escena.add(piso);

  const linea = mat(C.linea);
  const raya = (x, z, w, d) => {
    const malla = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), linea);
    malla.position.set(x, 0.01, z);
    malla.receiveShadow = true;
    escena.add(malla);
  };

  // Líneas punteadas al centro.
  for (const [a, b] of CALLES_Z) {
    const centro = (a + b) / 2;
    for (let x = -60; x < 60; x += 3) {
      if (CALLES_X.some(([c, d]) => x + 1.4 > c - 1 && x < d + 1)) continue;
      raya(x + 0.7, centro, 1.4, 0.16);
    }
  }
  for (const [a, b] of CALLES_X) {
    const centro = (a + b) / 2;
    for (let z = -60; z < 60; z += 3) {
      if (CALLES_Z.some(([c, d]) => z + 1.4 > c - 1 && z < d + 1)) continue;
      raya(centro, z + 0.7, 0.16, 1.4);
    }
  }

  // Pasos de cebra en cada cruce.
  for (const [x0, x1] of CALLES_X) {
    for (const [z0, z1] of CALLES_Z) {
      for (let i = 0; i < 6; i += 1) {
        const paso = x0 + 0.55 + i * 0.95;
        raya(paso, z0 - 1.6, 0.5, 2.2);
        raya(paso, z1 + 1.6, 0.5, 2.2);
        const otro = z0 + 0.55 + i * 0.95;
        raya(x0 - 1.6, otro, 2.2, 0.5);
        raya(x1 + 1.6, otro, 2.2, 0.5);
      }
    }
  }
}

// Manzana: banqueta con guarnición y, adentro, pasto o piso.
let losetas = null;
function manzana(escena, x0, x1, z0, z1, relleno) {
  const r = rectangulo(x0, x1, z0, z1);
  if (!losetas) {
    losetas = matTextura(repetir(lienzo(128, 128, (ctx, w, h) => {
      ctx.fillStyle = "#dcd3ca";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#c9beb3";
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, w, h);
    }), 1, 1));
  }
  const banqueta = caja(r.w, PISO, r.d, null, { x: r.x, z: r.z, r: 0.12, borde: 0.03, sombra: false, material: losetas });
  // Losetas de 1.5 m medidas en el piso, no estiradas por manzana.
  banqueta.geometry = banqueta.geometry.clone();
  const posicion = banqueta.geometry.attributes.position;
  const uv = banqueta.geometry.attributes.uv;
  for (let i = 0; i < posicion.count; i += 1) uv.setXY(i, (posicion.getX(i) + r.x) / 1.5, (posicion.getZ(i) + r.z) / 1.5);
  escena.add(banqueta);
  if (relleno) {
    for (const zona of relleno) {
      const z = rectangulo(...zona.area);
      escena.add(caja(z.w, 0.08, z.d, zona.color ?? C.pasto, { x: z.x, z: z.z, y: PISO - 0.02, r: 0.06, borde: 0.02, sombra: false }));
    }
  }
}

// ---------- Edificios de relleno ----------

function edificio(escena, o, aleatorio) {
  const { x, z, w, d, h, color, acento = C.cafe, marco = "#f4ead8", paso = 2.2, piso = 3 } = o;
  const g = grupo({ x, z, y: PISO });
  g.add(caja(w, h, d, color, { r: 0.06 }));
  g.add(caja(w + 0.3, 0.45, d + 0.3, acento, { y: h - 0.1 }));
  g.add(caja(w - 0.5, 0.06, d - 0.5, C.techo, { y: h + 0.32, borde: false }));
  const inicio = o.tienda ? 3.2 : 0.6;
  const altoVentanas = h - inicio - 0.5;
  // Cara que mira hacia +z
  g.add(pared(w - 0.8, altoVentanas, ventanas(w - 0.8, altoVentanas, { paso, piso, marco }, aleatorio), { y: inicio + altoVentanas / 2, z: d / 2 + 0.02 }));
  g.add(pared(d - 0.8, altoVentanas, ventanas(d - 0.8, altoVentanas, { paso, piso, marco }, aleatorio), { y: inicio + altoVentanas / 2, x: w / 2 + 0.02, ry: Math.PI / 2 }));
  if (o.tienda) tienda(g, w, d, o.tienda);
  techo(g, w, d, h, aleatorio);
  escena.add(g);
  return g;
}

function pared(ancho, alto, material, o) {
  const malla = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), material);
  malla.receiveShadow = true;
  malla.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
  malla.rotation.y = o.ry ?? 0;
  return malla;
}

function tienda(g, w, d, color) {
  for (const cara of [{ z: d / 2, largo: w }, { x: w / 2, ry: Math.PI / 2, largo: d }]) {
    const f = grupo(cara);
    const vanos = Math.max(1, Math.floor((cara.largo - 1) / 3));
    for (let i = 0; i < vanos; i += 1) {
      const u = -cara.largo / 2 + (i + 0.5) * cara.largo / vanos;
      f.add(caja(2.2, 2.2, 0.16, C.cafe, { x: u, y: 0.2 }));
      const vidrio = caja(1.9, 1.9, 0.08, 0x6b8299, { x: u, y: 0.35, z: 0.1, m: { emisivo: 0xffcf7a }, borde: false });
      brillaDeNoche(vidrio.material, 0, 0.9);
      f.add(vidrio);
      f.add(toldoRecto(2.5, color, { x: u, y: 2.55, z: 0.1 }));
    }
    g.add(f);
  }
}

function toldoRecto(ancho, color, o) {
  const g = grupo(o);
  const tela = caja(ancho, 0.12, 1.1, color, { r: 0.03, rx: 0.42, z: 0.45 });
  g.add(tela);
  g.add(caja(ancho, 0.32, 0.08, color, { y: -0.5, z: 0.98, r: 0.02 }));
  return g;
}

function techo(g, w, d, h, aleatorio) {
  const y = h + 0.35;
  const opcion = aleatorio();
  if (opcion < 0.4) {
    g.add(aireAcondicionado({ x: -w / 4 + aleatorio(), z: -d / 4, y }));
  } else if (opcion < 0.7) {
    g.add(tinaco({ x: w / 5, z: -d / 5, y }));
  } else {
    g.add(caja(1.6, 0.7, 1.6, C.techoOscuro, { x: -w / 5, z: d / 6, y }));
    g.add(cilindro(0.18, 0.9, C.aceroClaro, { x: w / 4, z: -d / 4, y, lados: 10 }));
  }
}

function aireAcondicionado(o) {
  const rejilla = lienzo(64, 64, (ctx) => {
    ctx.fillStyle = "#d7d9db";
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = "#5b5f63";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(32, 32, 22, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(32, 32);
      ctx.lineTo(32 + Math.cos(i) * 20, 32 + Math.sin(i) * 20);
      ctx.stroke();
    }
  });
  const g = grupo(o);
  g.add(caja(1.5, 0.75, 1.3, 0xd7d9db, { r: 0.08 }));
  const tapa = placa(1.0, 1.0, rejilla, { y: 0.77, rx: -Math.PI / 2 });
  tapa.userData.sinSombra = true;
  g.add(tapa);
  return g;
}

function tinaco(o) {
  return grupo(o,
    caja(1.4, 0.3, 1.4, C.acero, { r: 0.04 }),
    torno([[0, 0], [0.62, 0], [0.66, 0.15], [0.66, 1.25], [0.5, 1.45], [0.12, 1.55], [0, 1.55]], 0x2d2d33, { y: 0.3 })
  );
}

// ---------- Nancy Couture ----------

export function marco(ancho, alto, grosor, fondo, color, o = {}) {
  return grupo(o,
    caja(ancho, grosor, fondo, color, { y: 0, z: fondo / 2 }),
    caja(ancho, grosor, fondo, color, { y: alto - grosor, z: fondo / 2 }),
    caja(grosor, alto, fondo, color, { x: -(ancho - grosor) / 2, z: fondo / 2 }),
    caja(grosor, alto, fondo, color, { x: (ancho - grosor) / 2, z: fondo / 2 })
  );
}

function vestido(color, o) {
  return grupo(o,
    cilindro(0.05, 0.25, C.cafe, { lados: 8 }),
    cilindro(0.28, 0.06, C.cafe, { lados: 12 }),
    torno([[0, 0.2], [0.52, 0.2], [0.48, 0.35], [0.36, 0.75], [0.2, 1.1], [0.15, 1.28], [0.2, 1.4], [0.22, 1.55], [0.14, 1.66], [0, 1.68]], color, { lados: 16 }),
    esfera(0.07, C.cafe, { y: 1.76, lados: 8 })
  );
}

export function formaArco(ancho, alto) {
  const forma = new THREE.Shape();
  const r = ancho / 2;
  forma.moveTo(-r, 0);
  forma.lineTo(r, 0);
  forma.lineTo(r, alto - r);
  forma.absarc(0, alto - r, r, 0, Math.PI, false);
  forma.lineTo(-r, 0);
  return forma;
}

function ventanaArco(o) {
  const g = grupo(o);
  g.add(extruir(formaArco(1.45, 2.15), 0.14, C.dorado, { z: 0.08, bisel: 0.03 }));
  const vidrio = extruir(formaArco(1.08, 1.85), 0.08, C.vidrio, { z: 0.18, y: 0.1, bisel: 0.01, m: { emisivo: 0xffcf7a }, borde: false });
  brillaDeNoche(vidrio.material, 0, 0.85);
  g.add(vidrio);
  g.add(caja(0.07, 1.6, 0.05, C.crema, { y: 0.12, z: 0.24, borde: false }));
  g.add(caja(1.05, 0.07, 0.05, C.crema, { y: 1.05, z: 0.24, borde: false }));
  g.add(caja(1.75, 0.16, 0.42, C.cafe, { y: -0.12, z: 0.18 }));
  return g;
}

// Toldo redondo de rayas, como los del mapa original.
let rayasToldo = null;
function toldoRedondo(ancho, o) {
  if (!rayasToldo) {
    const textura = lienzo(32, 256, (ctx, w, h) => {
      for (let i = 0; i < 8; i += 1) {
        ctx.fillStyle = i % 2 ? "#f1e3c4" : "#4d3427";
        ctx.fillRect(0, i * h / 8, w, h / 8);
      }
    });
    rayasToldo = matTextura(textura);
    rayasToldo.side = THREE.DoubleSide;
  }
  // Cuarto de cilindro: el eje queda a lo largo de la pared y la curva sale hacia la calle.
  const radio = 0.8;
  const geometria = new THREE.CylinderGeometry(radio, radio, ancho, 20, 1, false, 0, Math.PI / 2);
  geometria.applyMatrix4(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)
  ));
  geometria.translate(0, -radio, 0);
  const malla = new THREE.Mesh(geometria, rayasToldo);
  malla.castShadow = true;
  malla.receiveShadow = true;
  contorno(malla, 0.03);
  const g = grupo(o);
  g.add(malla);
  g.add(caja(ancho + 0.05, 0.12, 0.14, C.cafe, { y: -radio - 0.06, z: radio - 0.04, borde: 0.02 }));
  return g;
}

function nancyCouture(escena) {
  const W = 8.5;
  const H1 = 3.5;
  const H2 = 3.4;
  const H3 = 3.2;
  const alto = H1 + H2 + H3;
  const g = grupo({ x: 0.15, z: 0.15, y: PISO });
  g.add(caja(W, alto, W, C.crema, { r: 0.06 }));
  g.add(caja(W + 0.3, 0.5, W + 0.3, C.cafe));
  g.add(caja(W + 0.35, 0.34, W + 0.35, C.cafe, { y: H1 - 0.17 }));
  g.add(caja(W + 0.25, 0.24, W + 0.25, C.cafe, { y: H1 + H2 - 0.12 }));
  g.add(caja(W + 0.7, 0.62, W + 0.7, C.cafe, { y: alto }));
  g.add(caja(W + 0.4, 0.08, W + 0.4, C.techo, { y: alto + 0.6, borde: false }));
  for (const [x, z, w, d] of [[0, (W + 0.4) / 2, W + 0.7, 0.3], [0, -(W + 0.4) / 2, W + 0.7, 0.3], [(W + 0.4) / 2, 0, 0.3, W + 0.4], [-(W + 0.4) / 2, 0, 0.3, W + 0.4]]) {
    g.add(caja(w, 0.45, d, C.cafeClaro, { x, z, y: alto + 0.6 }));
  }
  // Esquineros
  for (const [x, z] of [[W / 2, W / 2], [-W / 2, W / 2], [W / 2, -W / 2]]) {
    g.add(caja(0.42, alto, 0.42, C.cafe, { x, z, r: 0.05 }));
  }

  const colores = [[0xfbf7f0, 0xf1dcc0, 0xfbf7f0], [0xfbf7f0, 0x3a3236, 0xf6e7d6]];
  [{ z: W / 2 }, { x: W / 2, ry: Math.PI / 2 }].forEach((cara, numero) => {
    const f = grupo(cara);
    [-2.65, 0, 2.65].forEach((u, i) => {
      // Planta baja: vitrinas con toldo y la puerta al centro del frente.
      const puerta = numero === 0 && i === 1;
      f.add(marco(2.0, 2.5, 0.15, 0.22, C.cafe, { x: u, y: 0.5 }));
      const vidrio = caja(1.75, 2.25, 0.06, puerta ? 0x5c4334 : 0x7d93aa, { x: u, y: 0.6, z: 0.05, m: { emisivo: 0xffcf7a }, borde: false });
      brillaDeNoche(vidrio.material, 0, 0.8);
      f.add(vidrio);
      if (puerta) {
        f.add(caja(0.08, 2.2, 0.05, C.dorado, { x: u, y: 0.62, z: 0.1, borde: false }));
        f.add(esfera(0.06, C.dorado, { x: u + 0.22, y: 1.7, z: 0.14, borde: false }));
        f.add(esfera(0.06, C.dorado, { x: u - 0.22, y: 1.7, z: 0.14, borde: false }));
      } else {
        f.add(caja(1.5, 0.3, 0.26, C.cafe, { x: u, y: 0.6, z: 0.13 }));
      }
      f.add(toldoRedondo(2.3, { x: u, y: H1 - 0.35, z: 0.05 }));

      // Primer piso: aparadores con vestidos.
      const fondo = caja(1.85, 2.3, 0.06, C.vitrina, { x: u, y: H1 + 0.45, z: 0.03, m: { emisivo: 0xffd9a0 }, borde: false });
      brillaDeNoche(fondo.material, 0.05, 0.9);
      f.add(fondo);
      f.add(marco(2.15, 2.65, 0.15, 0.42, C.cafe, { x: u, y: H1 + 0.3 }));
      f.add(vestido(colores[numero][i], { x: u, y: H1 + 0.45, z: 0.22, ry: (i - 1) * 0.25 }));
      f.add(caja(2.35, 0.16, 0.55, C.cafe, { x: u, y: H1 + 0.18, z: 0.24 }));

      // Segundo piso: ventanas de arco doradas.
      f.add(ventanaArco({ x: u, y: H1 + H2 + 0.45 }));
    });
    g.add(f);
  });

  // Letrero con remate de arco sobre la cornisa.
  const forma = new THREE.Shape();
  forma.moveTo(-3.7, 0);
  forma.lineTo(3.7, 0);
  forma.lineTo(3.7, 0.95);
  forma.quadraticCurveTo(0, 2.3, -3.7, 0.95);
  forma.lineTo(-3.7, 0);
  g.add(extruir(forma, 0.35, C.cafe, { y: alto + 0.45, z: W / 2 + 0.2, bisel: 0.05 }));
  g.add(letrero("Nancy Couture", {
    ancho: 6.8, alto: 1.5, y: alto + 1.18, z: W / 2 + 0.5, brilla: 0.75,
    color: "#e8c477", fuente: "italic 700 170px 'Segoe Script', 'Brush Script MT', 'URW Chancery L', Georgia, serif"
  }));

  // Azotea
  g.add(aireAcondicionado({ x: 1.6, z: -1.2, y: alto + 0.62 }));
  g.add(cilindro(0.16, 0.8, C.aceroClaro, { x: -2.5, z: -2.6, y: alto + 0.62, lados: 10 }));
  g.add(caja(1.3, 0.9, 1.3, C.techoOscuro, { x: -2.2, z: 1.8, y: alto + 0.62 }));

  g.userData.fijo = false;
  escena.add(g);
  return { grupo: g, techo: new THREE.Vector3(0.6, PISO + alto + 2.6, 0.6), entrada: new THREE.Vector3(4.4, PISO + 1.2, 4.4) };
}

// ---------- LAFRA ----------

function lafra(escena) {
  const W = 10;
  const D = 8.5;
  const H = 7.8;
  const g = grupo({ x: -10.6, z: 0.15, y: PISO });
  const ladrillo = matTextura(texturaLadrillo());
  g.add(caja(W, H, D, null, { material: ladrillo, r: 0.04 }));
  g.add(caja(W + 0.3, 0.4, D + 0.3, C.acero));
  g.add(caja(W + 0.5, 0.8, D + 0.5, C.acero, { y: H - 0.3 }));
  g.add(caja(W + 0.2, 0.08, D + 0.2, C.techoOscuro, { y: H + 0.5, borde: false }));
  for (const [x, z] of [[W / 2, D / 2], [-W / 2, D / 2], [W / 2, -D / 2]]) {
    g.add(caja(0.6, H, 0.6, C.acero, { x, z, r: 0.04 }));
  }
  // Chimenea de la fragua
  g.add(cilindro(0.38, 2.6, C.acero, { x: -3, z: -2, y: H + 0.5, lados: 12 }));
  g.add(cilindro(0.55, 0.3, C.acero, { x: -3, z: -2, y: H + 3.0, arriba: 0.45, lados: 12 }));
  g.add(caja(2.6, 0.35, 1.8, C.acero, { x: 2, z: -1.2, y: H + 0.5, r: 0.04 }));
  g.add(caja(2.3, 0.12, 1.5, 0x9cc3e0, { x: 2, z: -1.2, y: H + 0.82, r: 0.03, borde: 0.02 }));
  for (const u of [-0.55, 0, 0.55]) g.add(caja(0.06, 0.06, 1.5, C.acero, { x: 2 + u, z: -1.2, y: H + 0.94, borde: false }));

  // Frente (+z): portón abierto con la fragua encendida, letrero y ventanas.
  const frente = grupo({ z: D / 2 });
  const fuego = lienzo(256, 220, (ctx, w, h) => {
    const degradado = ctx.createRadialGradient(w * 0.45, h * 0.8, 10, w * 0.45, h * 0.8, w * 0.75);
    degradado.addColorStop(0, "#ffe39a");
    degradado.addColorStop(0.25, "#ff9a3c");
    degradado.addColorStop(0.6, "#9a3c1c");
    degradado.addColorStop(1, "#2a1712");
    ctx.fillStyle = degradado;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#2a1712";
    // Yunque
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.62);
    ctx.lineTo(w * 0.8, h * 0.62);
    ctx.lineTo(w * 0.8, h * 0.68);
    ctx.lineTo(w * 0.72, h * 0.7);
    ctx.lineTo(w * 0.72, h * 0.8);
    ctx.lineTo(w * 0.78, h * 0.86);
    ctx.lineTo(w * 0.56, h * 0.86);
    ctx.lineTo(w * 0.62, h * 0.8);
    ctx.lineTo(w * 0.62, h * 0.7);
    ctx.quadraticCurveTo(w * 0.52, h * 0.69, w * 0.5, h * 0.62);
    ctx.fill();
    ctx.fillRect(w * 0.55, h * 0.86, w * 0.2, h * 0.14);
    // Fragua con campana
    ctx.fillRect(w * 0.08, h * 0.55, w * 0.24, h * 0.45);
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.45);
    ctx.lineTo(w * 0.35, h * 0.45);
    ctx.lineTo(w * 0.25, h * 0.2);
    ctx.lineTo(w * 0.15, h * 0.2);
    ctx.fill();
    ctx.fillRect(w * 0.17, 0, w * 0.06, h * 0.2);
    ctx.fillStyle = "#ffd36b";
    ctx.fillRect(w * 0.11, h * 0.5, w * 0.18, h * 0.05);
  });
  const fragua = new THREE.MeshBasicMaterial({ map: fuego });
  const boca = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.1), fragua);
  boca.position.set(-1.6, 1.95, 0.03);
  frente.add(boca);
  frente.add(marco(4.2, 3.7, 0.3, 0.3, C.acero, { x: -1.6, y: 0.35 }));
  frente.add(caja(3.6, 0.9, 0.12, 0x8c8a88, { x: -1.6, y: 3.0, z: 0.08, r: 0.03 }));
  for (let i = 0; i < 4; i += 1) frente.add(caja(3.6, 0.05, 0.03, 0x5b5958, { x: -1.6, y: 3.15 + i * 0.2, z: 0.15, borde: false }));

  const letreroLafra = grupo({ x: -1.6, y: 4.6, z: 0.1 });
  letreroLafra.add(caja(4.8, 1.7, 0.2, C.acero, { r: 0.05 }));
  letreroLafra.add(letrero("LAFRA", {
    ancho: 4.4, alto: 1.35, y: 0.85, z: 0.12, fondo: "#e2dfd8", borde: "#3b3838", color: "#2f2c2c", brilla: 0.35,
    fuente: "900 170px 'Arial Black', 'Segoe UI', Impact, sans-serif"
  }));
  frente.add(letreroLafra);

  const ventanaFabrica = lienzo(128, 160, (ctx, w, h) => {
    ctx.fillStyle = "#2f2c2c";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#6e86a0";
    for (let fila = 0; fila < 4; fila += 1) {
      for (let col = 0; col < 3; col += 1) ctx.fillRect(8 + col * 40, 8 + fila * 38, 33, 31);
    }
  });
  const nocheFabrica = lienzo(128, 160, (ctx, w, h) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffb560";
    for (let fila = 0; fila < 4; fila += 1) {
      for (let col = 0; col < 3; col += 1) ctx.fillRect(8 + col * 40, 8 + fila * 38, 33, 31);
    }
  });
  const vidrioFabrica = brillaDeNoche(matTextura(ventanaFabrica, { emisivo: nocheFabrica }), 0, 0.9);
  const ventanaLafra = (cara, x, y) => {
    const v = placa(1.7, 2.2, ventanaFabrica, { x, y, z: 0.04 });
    v.material = vidrioFabrica;
    cara.add(v);
    cara.add(caja(2.0, 0.16, 0.35, C.acero, { x, y: y - 1.2, z: 0.12 }));
  };
  ventanaLafra(frente, 2.75, 5.0);
  frente.add(marco(1.4, 2.5, 0.16, 0.2, C.acero, { x: 2.9, y: 0.35 }));
  frente.add(caja(1.1, 2.2, 0.06, 0x5a4636, { x: 2.9, y: 0.45, z: 0.05, borde: false }));
  frente.add(farolPared({ x: 1.6, y: 2.8, z: 0.05 }));
  g.add(frente);

  const lado = grupo({ x: W / 2, ry: Math.PI / 2 });
  ventanaLafra(lado, -2.2, 4.7);
  ventanaLafra(lado, 1.6, 4.7);
  ventanaLafra(lado, -2.2, 1.9);
  ventanaLafra(lado, 1.6, 1.9);
  g.add(lado);

  // Luz de la fragua que se derrama a la banqueta (va fuera del grupo: el grupo se oculta al entrar).
  const brasa = new THREE.PointLight(0xff8a3a, 6, 9, 1.6);
  brasa.position.set(-10.6 - 1.6, PISO + 1.4, 0.15 + D / 2 + 1.2);
  escena.add(brasa);

  g.userData.fijo = false;
  escena.add(g);
  return { grupo: g, entrada: new THREE.Vector3(-11.8, PISO + 2.2, 4.8), brasa, fragua };
}

function farolPared(o) {
  const foco = esfera(0.14, 0xfff1c2, { y: -0.15, z: 0.35, m: { emisivo: 0xffd27a, brillo: 0.15 }, borde: false });
  return grupo(o,
    caja(0.12, 0.35, 0.12, C.acero, {}),
    caja(0.08, 0.08, 0.4, C.acero, { y: 0.25, z: 0.2 }),
    cilindro(0.2, 0.14, C.acero, { y: 0.05, z: 0.35, arriba: 0.08, lados: 10 }),
    foco
  );
}

// ---------- LIFIORE (terreno en obra) ----------

function lifiore(escena, aleatorio) {
  const r = rectangulo(-4.1, 4.4, -16.6, -6);
  const g = grupo({ x: r.x, z: r.z, y: PISO });
  g.add(caja(r.w, 0.1, r.d, C.tierra, { r: 0.05, borde: 0.02, sombra: false }));
  for (let i = 0; i < 18; i += 1) {
    g.add(esfera(0.12 + aleatorio() * 0.12, 0xa8875a, { x: (aleatorio() - 0.5) * (r.w - 1), z: (aleatorio() - 0.5) * (r.d - 1), y: 0.08, escala: [1.4, 0.45, 1.1], borde: false, sombra: false }));
  }

  // Barda de madera hacia la calle y reja de metal atrás.
  const tablas = matTextura(texturaTablas());
  const barda = (largo, o) => {
    const b = grupo(o);
    const n = Math.round(largo / 0.42);
    for (let i = 0; i < n; i += 1) {
      const alto = 1.85 + (i % 3 === 0 ? 0.12 : 0) - (i % 5 === 2 ? 0.1 : 0);
      b.add(caja(0.38, alto, 0.12, C.madera, { x: -largo / 2 + (i + 0.5) * largo / n, r: 0.03, material: tablas, borde: 0.025 }));
    }
    b.add(caja(largo, 0.12, 0.1, 0x8f6a45, { y: 0.45, z: -0.1, borde: 0.02 }));
    b.add(caja(largo, 0.12, 0.1, 0x8f6a45, { y: 1.45, z: -0.1, borde: 0.02 }));
    return b;
  };
  g.add(barda(r.d, { x: r.w / 2, ry: Math.PI / 2 }));
  g.add(barda(r.w - 3.2, { z: r.d / 2, x: -1.6 }));
  const reja = (largo, o) => {
    const b = grupo(o);
    const n = Math.round(largo / 0.35);
    for (let i = 0; i <= n; i += 1) b.add(cilindro(0.035, 2.2, C.aceroClaro, { x: -largo / 2 + i * largo / n, lados: 6, borde: 0.015 }));
    b.add(caja(largo, 0.08, 0.08, C.aceroClaro, { y: 2.1, borde: 0.015 }));
    b.add(caja(largo, 0.08, 0.08, C.aceroClaro, { y: 0.4, borde: 0.015 }));
    return b;
  };
  g.add(reja(r.d, { x: -r.w / 2, ry: Math.PI / 2 }));
  g.add(reja(r.w, { z: -r.d / 2 }));

  // Material de obra
  g.add(cilindro(0.42, 1.05, 0xb5582f, { x: -2.4, z: -3.6, lados: 14 }));
  g.add(cilindro(0.42, 1.05, 0x8a4a2a, { x: -1.5, z: -3.9, lados: 14 }));
  for (const [i, [x, y]] of [[-0.25, 0.2], [0.25, 0.2], [0.75, 0.2], [0, 0.62], [0.5, 0.62]].entries()) {
    g.add(cilindro(0.21, 3.2, i % 2 ? 0x8f9396 : 0x7a7e82, { x: 1.0 + x, y, z: -0.6, rz: Math.PI / 2, lados: 10 }));
  }
  for (let i = 0; i < 5; i += 1) g.add(caja(3.4, 0.14, 0.5, 0xd3a66d, { x: -1.8, y: 0.1 + i * 0.15, z: 1.6 + (i % 2) * 0.06, ry: 0.08 * (i % 2) }));
  g.add(torno([[0, 0], [1.4, 0], [0.9, 0.5], [0.3, 0.95], [0, 1.0]], 0xd9b27a, { x: -2.2, z: 3.4, lados: 14 }));
  for (const [x, y, z] of [[0.8, 0, 3.6], [1.45, 0, 3.6], [1.1, 0.45, 3.6]]) g.add(caja(0.6, 0.45, 0.9, 0xb9b1a4, { x, y, z }));

  // Espectacular de «Próximamente».
  const anuncio = grupo({ x: 2.2, z: -0.5, ry: Math.PI / 2 - 0.45 });
  anuncio.add(caja(0.25, 3.6, 0.25, C.aceroClaro, { x: -1.8 }));
  anuncio.add(caja(0.25, 3.6, 0.25, C.aceroClaro, { x: 1.8 }));
  anuncio.add(caja(5.4, 2.7, 0.22, 0x5c5a5a, { y: 3.0, r: 0.05 }));
  const cartel = lienzo(1280, 600, (ctx, w, h) => {
    ctx.fillStyle = "#f7f5f0";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#262323";
    ctx.lineWidth = 14;
    ctx.strokeRect(22, 22, w - 44, h - 44);
    ctx.fillStyle = "#262323";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 96px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("PRÓXIMAMENTE", w / 2, h * 0.27);
    ctx.font = "900 230px 'Arial Black', 'Segoe UI', Impact, sans-serif";
    ctx.fillText("LIFIORE", w / 2, h * 0.64, w * 0.88);
  });
  anuncio.add(placa(5.0, 2.35, cartel, { y: 4.35, z: 0.13 }));
  g.add(anuncio);

  escena.add(g);
  return { entrada: new THREE.Vector3(r.x + 1.5, PISO + 2.5, r.z + 0.5) };
}

// ---------- Parques y calle ----------

function banca(o) {
  return grupo(o,
    caja(1.8, 0.1, 0.5, 0xa0673c, { y: 0.45 }),
    caja(1.8, 0.45, 0.08, 0xa0673c, { y: 0.55, z: -0.25 }),
    caja(0.1, 0.45, 0.5, C.acero, { x: -0.75 }),
    caja(0.1, 0.45, 0.5, C.acero, { x: 0.75 })
  );
}

function bote(o) {
  return grupo(o, cilindro(0.25, 0.7, 0x4b6b52, { arriba: 0.28, lados: 12 }), cilindro(0.3, 0.08, C.acero, { y: 0.7, lados: 12 }));
}

function poste(escena, x, z, giro) {
  const f = farol({ x, z, y: PISO, ry: giro });
  escena.add(f);
  const charco = charcoDeLuz();
  const sale = new THREE.Vector3(0, 0, 0.62).applyAxisAngle(new THREE.Vector3(0, 1, 0), giro);
  charco.position.set(x + sale.x, PISO + 0.02, z + sale.z);
  escena.add(charco);
}

function hidrante(o) {
  return grupo(o,
    cilindro(0.16, 0.55, 0xc8402e, { lados: 10 }),
    esfera(0.16, 0xc8402e, { y: 0.55, lados: 10 }),
    cilindro(0.06, 0.4, 0xc8402e, { y: 0.32, rz: Math.PI / 2, x: 0.2, lados: 8 })
  );
}

// Agrega la ciudad a la escena. Los edificios de NC y LAFRA quedan como grupos aparte
// para poder ocultarlos cuando se entra a su interior.
export function crearMapa(escena) {
  const aleatorio = azar(2026);
  bombillasDeNoche();
  calles(escena);

  // Manzana principal (NC, LAFRA y LIFIORE)
  manzana(escena, -19, 6, -19, 6, [{ area: [-17.3, -6.5, -17.3, -6.8], color: C.pasto }]);
  // Manzanas vecinas
  manzana(escena, -19, 6, 12, 37, [{ area: [-6.5, 4.4, 13.6, 24] }]);
  manzana(escena, 12, 37, -19, 6, [{ area: [13.6, 25.5, -17.4, 4.4] }]);
  manzana(escena, 12, 37, 12, 37, [{ area: [13.6, 24, 13.6, 21.5] }]);
  manzana(escena, -50, -25, -19, 6);
  manzana(escena, -50, -25, 12, 37);
  manzana(escena, -19, 6, -50, -25);
  manzana(escena, 12, 37, -50, -25);
  manzana(escena, -50, -25, -50, -25);
  manzana(escena, 43, 68, -19, 6);
  manzana(escena, -19, 6, 43, 68);
  manzana(escena, 43, 68, 12, 37);
  manzana(escena, 12, 37, 43, 68);

  const nancy = nancyCouture(escena);
  const taller = lafra(escena);
  const obra = lifiore(escena, aleatorio);

  // Detrás de los negocios
  edificio(escena, { x: -11.5, z: -12.5, w: 9, d: 8, h: 9.5, color: 0xe5d3b3, acento: 0x7a5a45 }, aleatorio);
  // Al otro lado de la calle (izquierda arriba)
  edificio(escena, { x: -31, z: -2, w: 10, d: 12, h: 11, color: 0xe8dcc6, acento: 0x3f6b4c, tienda: 0x3f7a52 }, aleatorio);
  edificio(escena, { x: -31, z: -14, w: 10, d: 8, h: 13, color: 0xd7a07f, acento: 0x7a4a36 }, aleatorio);
  edificio(escena, { x: -30.5, z: 22, w: 9, d: 10, h: 8, color: 0xc77a5a, acento: 0x5a3a2c }, aleatorio);
  // Arriba a la derecha
  edificio(escena, { x: -8, z: -31, w: 10, d: 10, h: 12, color: 0xc4664f, acento: 0x6a3426, tienda: 0xb83b33 }, aleatorio);
  edificio(escena, { x: 2, z: -31, w: 7, d: 10, h: 10, color: 0xe3b98e, acento: 0x7a5a45 }, aleatorio);
  edificio(escena, { x: 22, z: -31, w: 12, d: 10, h: 9, color: 0xd88f5c, acento: 0x6a3426, tienda: 0xc94b3a }, aleatorio);
  edificio(escena, { x: -31, z: -31, w: 10, d: 10, h: 14, color: 0xd9c7a8, acento: 0x5a4a3c }, aleatorio);
  // Derecha (al otro lado de la calle de LIFIORE)
  edificio(escena, { x: 31, z: -2, w: 9, d: 12, h: 9, color: 0xf0d7b0, acento: 0x8a5a3c, tienda: 0x5b7fa6 }, aleatorio);
  edificio(escena, { x: 31, z: -14, w: 9, d: 9, h: 11, color: 0xc98a6a, acento: 0x5a3a2c }, aleatorio);
  // Abajo
  // Este queda entre la cámara y LAFRA cuando se entra al taller: se oculta en esa vista.
  const frenteLafra = edificio(escena, { x: -13, z: 18, w: 9, d: 9, h: 7, color: 0xb86a4e, acento: 0x5a3a2c, tienda: 0x3f6b4c }, aleatorio);
  frenteLafra.userData.fijo = false;
  edificio(escena, { x: 28, z: 26, w: 12, d: 12, h: 9, color: 0xe7c79c, acento: 0x7a5a45 }, aleatorio);
  edificio(escena, { x: 17, z: 30, w: 8, d: 10, h: 7, color: 0xdcb48c, acento: 0x6a4a36 }, aleatorio);
  edificio(escena, { x: -3, z: 31, w: 12, d: 9, h: 8, color: 0xd38a6a, acento: 0x5a3a2c, tienda: 0xc94b3a }, aleatorio);

  // Árboles y jardines
  const verdes = [0x5d9b3c, 0x67a646, 0x4f8f38];
  const arboles = [
    [-1.5, 15.5], [2.5, 19], [-4.5, 21.5], [1, 22.5], [-5, 15],
    [15.5, 15.5], [19.5, 18.5], [22.5, 15],
    [15, -11], [19.5, -15.5], [15, -16], [16, 2.5], [22.5, 0.5], [18.5, -4.5], [23.5, -7.5], [16.5, -7.5],
    [-5.6, -9], [-5.8, -13.2]
  ];
  arboles.forEach(([x, z], i) => escena.add(arbol({ x, z, y: PISO, alto: 2.2 + (i % 3) * 0.35, verde: verdes[i % 3], ry: i })));
  for (const [x, z] of [[3.4, -5.15], [-5.6, -16.8], [21, -10]]) escena.add(pino({ x, z, y: PISO, alto: 3.4 }));
  for (const [x, z] of [[1.3, -5.1], [-4.85, 4.75], [14.5, 21], [-6, 23.5], [16.8, -9.6]]) escena.add(arbusto({ x, z, y: PISO }));
  // Árboles en la banqueta, donde dejan pasar a la gente que camina.
  for (const [x, z] of [[-17.6, 3.0], [-7, 13.0], [13.6, -4], [13.6, 3.5], [-17.6, -2]]) {
    escena.add(cilindro(0.55, 0.06, 0x6b4a32, { x, z, y: PISO, borde: false, lados: 12 }));
    escena.add(arbol({ x, z, y: PISO, alto: 2.1 }));
  }
  escena.add(banca({ x: -1.5, z: 18.5, y: PISO + 0.06, ry: 0.4 }));
  escena.add(banca({ x: 18, z: 20.4, y: PISO + 0.06, ry: Math.PI }));
  escena.add(banca({ x: 21, z: 14.3, y: PISO + 0.06 }));
  escena.add(banca({ x: 19.5, z: 3.6, y: PISO + 0.06, ry: Math.PI / 2 }));
  escena.add(banca({ x: 14.4, z: -2, y: PISO + 0.06, ry: Math.PI / 2 }));
  escena.add(bote({ x: 14.4, z: 0.2, y: PISO }));
  escena.add(bote({ x: 23, z: 20.8, y: PISO }));
  escena.add(bote({ x: 5.2, z: 4.7, y: PISO }));
  escena.add(hidrante({ x: 5.2, z: -4.5, y: PISO }));
  escena.add(maceta({ x: 4.9, z: 1.5, y: PISO }));
  escena.add(maceta({ x: 1.5, z: 4.9, y: PISO }));

  // Faroles sobre las banquetas
  for (const [x, z, giro] of [
    [-8, 5.3, 0], [-17.6, 5.3, 0], [5.3, 5.3, Math.PI / 4], [5.3, -8, Math.PI / 2], [5.3, -17.5, Math.PI / 2],
    [13, 13, -Math.PI * 3 / 4], [-5, 12.7, Math.PI], [12.7, -6, -Math.PI / 2], [12.7, 24, -Math.PI / 2], [24, 12.7, Math.PI],
    [-18.4, -10, -Math.PI / 2], [-12, -18.4, Math.PI]
  ]) poste(escena, x, z, giro);

  fusionar(escena);
  fusionar(nancy.grupo);
  fusionar(taller.grupo);
  fusionar(frenteLafra);

  const zonas = [
    zona("nancy", 0.15, 0.15, 9.4, 13, 9.4),
    zona("lafra", -10.6, 0.15, 10.6, 9, 9.2),
    zona("lifiore", 0.15, -11.3, 9, 6, 11)
  ];
  zonas.forEach((z) => escena.add(z));

  return {
    zonas,
    exteriores: { nancy: nancy.grupo, lafra: taller.grupo, frenteLafra },
    vista: {
      objetivo: new THREE.Vector3(-1.5, 3.2, -1.5), alto: 25, azimut: Math.PI / 4, elevacion: 0.56,
      sol: new THREE.Vector3(-0.55, 1, 0.35), sombra: 34, centro: new THREE.Vector3(-2, 0, 2)
    },
    anclas: {
      nancy: nancy.entrada,
      lafra: taller.entrada,
      lifiore: obra.entrada,
      techo: nancy.techo
    },
    animar(t, noche) {
      taller.fragua.color.setScalar(0.9 + Math.sin(t * 9.3) * 0.06 + Math.sin(t * 15.1) * 0.04);
      const pulso = 0.82 + Math.sin(t * 7.1) * 0.08 + Math.sin(t * 12.7) * 0.05;
      taller.brasa.intensity = (noche ? 14 : 5) * pulso;
    }
  };
}

export function zona(id, x, z, w, h, d, y = PISO) {
  const malla = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  malla.position.set(x, y + h / 2, z);
  malla.userData = { zona: id, fijo: false, huella: { x, z, w, d, y } };
  return malla;
}
