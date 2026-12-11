// Muebles y objetos para los interiores. Medidas en metros, apoyados en y = 0.
import { THREE, mat, matTextura, repetir, caja, cilindro, esfera, torno, grupo, lienzo, placa, maceta, brillaDeNoche, contorno } from "./kit.js";

export const TINTA_MADERA = 0x8a5a3a;

export function mesa(ancho, fondo, alto, color, o = {}) {
  const pata = o.pata ?? color;
  const g = grupo(o, caja(ancho, 0.08, fondo, color, { y: alto - 0.08 }));
  const dx = ancho / 2 - 0.1;
  const dz = fondo / 2 - 0.1;
  for (const [x, z] of [[dx, dz], [-dx, dz], [dx, -dz], [-dx, -dz]]) g.add(caja(0.08, alto - 0.08, 0.08, pata, { x, z }));
  if (o.repisa) g.add(caja(ancho - 0.2, 0.05, fondo - 0.2, color, { y: 0.25 }));
  return g;
}

export function sillaOficina(color, o = {}) {
  const g = grupo(o);
  for (let i = 0; i < 5; i += 1) g.add(caja(0.34, 0.05, 0.07, 0x2f2f33, { ry: i * Math.PI * 2 / 5, x: Math.sin(i * Math.PI * 2 / 5) * 0.14, z: Math.cos(i * Math.PI * 2 / 5) * 0.14, y: 0.05 }));
  g.add(cilindro(0.035, 0.42, 0x2f2f33, { y: 0.06, lados: 8 }));
  g.add(caja(0.52, 0.1, 0.5, color, { y: 0.46, r: 0.04 }));
  g.add(caja(0.48, 0.62, 0.09, color, { y: 0.6, z: -0.24, r: 0.05, rx: -0.08 }));
  return g;
}

export function sillaSimple(color, o = {}) {
  const g = grupo(o);
  g.add(caja(0.44, 0.05, 0.42, color, { y: 0.45 }));
  g.add(caja(0.44, 0.45, 0.05, color, { y: 0.5, z: -0.2 }));
  for (const [x, z] of [[0.19, 0.18], [-0.19, 0.18], [0.19, -0.18], [-0.19, -0.18]]) g.add(caja(0.04, 0.45, 0.04, color, { x, z }));
  return g;
}

export function sillon(color, o = {}) {
  return grupo(o,
    caja(1.2, 0.38, 0.9, color, { y: 0.08, r: 0.08 }),
    caja(1.0, 0.16, 0.75, color, { y: 0.44, z: 0.06, r: 0.06 }),
    caja(1.2, 0.62, 0.2, color, { y: 0.3, z: -0.36, r: 0.08 }),
    caja(0.18, 0.5, 0.9, color, { x: 0.52, y: 0.3, r: 0.07 }),
    caja(0.18, 0.5, 0.9, color, { x: -0.52, y: 0.3, r: 0.07 }),
    ...[[0.5, 0.35], [-0.5, 0.35], [0.5, -0.35], [-0.5, -0.35]].map(([x, z]) => cilindro(0.04, 0.08, 0x6b4a32, { x, z, lados: 6 }))
  );
}

export function laptop(o = {}) {
  const pantalla = caja(0.42, 0.28, 0.015, 0x9fb7d0, { y: 0.03, z: -0.12, rx: -0.25, m: { emisivo: 0xbcd6ff }, borde: 0.01 });
  brillaDeNoche(pantalla.material, 0.2, 1.1);
  return grupo(o, caja(0.44, 0.025, 0.3, 0xb8bcc2, { borde: 0.012 }), pantalla, caja(0.46, 0.3, 0.02, 0xb8bcc2, { y: 0.02, z: -0.135, rx: -0.25, borde: 0.012 }));
}

export function libros(ancho, aleatorio, colores, o = {}) {
  const g = grupo(o);
  let x = -ancho / 2;
  while (x < ancho / 2 - 0.06) {
    const grueso = 0.05 + aleatorio() * 0.05;
    const alto = 0.26 + aleatorio() * 0.12;
    g.add(caja(grueso, alto, 0.22, colores[Math.floor(aleatorio() * colores.length)], { x: x + grueso / 2, r: 0.01, borde: 0.012 }));
    x += grueso + 0.01;
  }
  return g;
}

export function estante(ancho, alto, fondo, color, repisas, relleno, o = {}) {
  const g = grupo(o);
  g.add(caja(ancho, 0.06, fondo, color, { y: alto - 0.06 }));
  g.add(caja(0.06, alto, fondo, color, { x: -ancho / 2 + 0.03 }));
  g.add(caja(0.06, alto, fondo, color, { x: ancho / 2 - 0.03 }));
  g.add(caja(ancho, alto, 0.04, color, { z: -fondo / 2 + 0.02, borde: false }));
  for (let i = 0; i < repisas; i += 1) {
    const y = 0.05 + i * (alto - 0.1) / repisas;
    g.add(caja(ancho - 0.08, 0.05, fondo - 0.02, color, { y }));
    if (relleno) g.add(relleno(i, { y: y + 0.05, z: 0.02 }));
  }
  return g;
}

export function rollo(largo, radio, color, o = {}) {
  return cilindro(radio, largo, color, { lados: 12, borde: 0.02, ...o });
}

// Maniquí de costura con o sin vestido.
export function maniqui(vestido, o = {}) {
  const g = grupo(o);
  for (let i = 0; i < 3; i += 1) g.add(caja(0.32, 0.04, 0.05, 0x5a3e2b, { ry: i * Math.PI * 2 / 3, x: Math.sin(i * Math.PI * 2 / 3) * 0.12, z: Math.cos(i * Math.PI * 2 / 3) * 0.12, y: 0.03 }));
  g.add(cilindro(0.025, 0.9, 0x5a3e2b, { y: 0.05, lados: 6 }));
  g.add(torno([[0, 0.9], [0.17, 0.92], [0.2, 1.05], [0.15, 1.25], [0.2, 1.42], [0.16, 1.52], [0.05, 1.58], [0.05, 1.66], [0, 1.68]], 0xeadbc6, { lados: 14 }));
  if (vestido) g.add(torno([[0, 0.55], [0.38, 0.55], [0.3, 0.8], [0.2, 1.08], [0.16, 1.24], [0.21, 1.42], [0.17, 1.52], [0, 1.54]], vestido, { lados: 16 }));
  g.add(esfera(0.05, 0x5a3e2b, { y: 1.72, lados: 8 }));
  return g;
}

export function vestidoColgado(color, o = {}) {
  return grupo(o,
    caja(0.32, 0.03, 0.03, 0x8f8f95, { y: 1.62, borde: 0.01 }),
    torno([[0, 0.25], [0.36, 0.25], [0.26, 0.6], [0.15, 1.05], [0.13, 1.25], [0.18, 1.45], [0.12, 1.58], [0, 1.6]], color, { lados: 14, escala: [1, 1, 0.7] })
  );
}

export function perchero(ancho, prendas, o = {}) {
  const g = grupo(o);
  const metal = 0x9a9aa2;
  g.add(cilindro(0.03, 1.8, metal, { x: -ancho / 2, lados: 8, borde: 0.015 }));
  g.add(cilindro(0.03, 1.8, metal, { x: ancho / 2, lados: 8, borde: 0.015 }));
  g.add(cilindro(0.028, ancho, metal, { y: 1.8, x: ancho / 2, rz: Math.PI / 2, lados: 8, borde: 0.015 }));
  for (const lado of [-1, 1]) g.add(caja(0.08, 0.05, 0.6, metal, { x: lado * ancho / 2, borde: 0.015 }));
  prendas.forEach((color, i) => {
    const x = -ancho / 2 + (i + 0.6) * ancho / (prendas.length + 0.2);
    g.add(vestidoColgado(color, { x, y: 0.15, ry: Math.PI / 2 + (i % 2 ? 0.15 : -0.1) }));
  });
  return g;
}

// Máquina de coser estilizada.
export function maquinaCoser(color = 0xf2efe9, o = {}) {
  return grupo(o,
    caja(0.55, 0.08, 0.26, color, { r: 0.03, borde: 0.015 }),
    caja(0.12, 0.34, 0.2, color, { x: 0.2, y: 0.07, r: 0.04, borde: 0.015 }),
    caja(0.5, 0.11, 0.18, color, { x: 0.01, y: 0.36, r: 0.04, borde: 0.015 }),
    caja(0.08, 0.16, 0.12, color, { x: -0.22, y: 0.22, r: 0.03, borde: 0.015 }),
    cilindro(0.07, 0.04, 0x8a8f96, { x: 0.28, y: 0.3, rz: Math.PI / 2, lados: 12, borde: 0.01 }),
    cilindro(0.03, 0.08, 0xc0392b, { x: 0.05, y: 0.47, lados: 8, borde: 0.01 })
  );
}

export function florero(o = {}) {
  const g = grupo(o, torno([[0, 0], [0.1, 0], [0.14, 0.12], [0.1, 0.25], [0.08, 0.32], [0, 0.32]], 0xf4ede4, { lados: 12, borde: 0.015 }));
  const colores = [0xf2a1b5, 0xf7c7d2, 0xe8879f, 0xfbe0e6];
  for (let i = 0; i < 9; i += 1) {
    const angulo = i * 2.4;
    const r = i === 0 ? 0 : 0.1 + (i % 3) * 0.03;
    g.add(esfera(0.07, colores[i % colores.length], { x: Math.cos(angulo) * r, y: 0.42 + (i % 2) * 0.05, z: Math.sin(angulo) * r, lados: 8, borde: 0.012 }));
  }
  for (let i = 0; i < 4; i += 1) g.add(esfera(0.06, 0x6aa84a, { x: Math.cos(i * 1.7) * 0.16, y: 0.36, z: Math.sin(i * 1.7) * 0.16, escala: [1.4, 0.5, 1], lados: 8, borde: 0.01 }));
  return g;
}

export function planta(o = {}) {
  return maceta({ colorMaceta: 0xe6ddd0, ...o });
}

export function tapete(ancho, fondo, color, o = {}) {
  return caja(ancho, 0.03, fondo, color, { r: 0.015, borde: 0.015, sombra: false, ...o });
}

export function cuadro(ancho, alto, dibujar, o = {}) {
  const textura = lienzo(Math.round(ancho * 200), Math.round(alto * 200), dibujar);
  return grupo(o, caja(ancho + 0.08, alto + 0.08, 0.05, o.marco ?? 0x4a3226, { y: -0.04, z: 0.025 }), placa(ancho, alto, textura, { y: alto / 2, z: 0.06 }));
}

// Escalera recta: sube de z = 0 hacia -largo, de y = 0 a y = alto.
export function escalera(ancho, largo, alto, color, o = {}) {
  const g = grupo(o);
  const escalones = Math.round(alto / 0.24);
  const paso = largo / escalones;
  for (let i = 0; i < escalones; i += 1) {
    g.add(caja(ancho - 0.12, 0.07, paso + 0.04, color, { y: (i + 1) * alto / escalones - 0.07, z: -(i + 0.5) * paso, r: 0.02, borde: 0.02 }));
  }
  const largoReal = Math.hypot(largo, alto);
  const angulo = Math.atan2(alto, largo);
  for (const lado of [-1, 1]) {
    g.add(caja(0.08, 0.3, largoReal, o.lateral ?? color, { x: lado * (ancho / 2 - 0.04), y: alto / 2 - 0.15, z: -largo / 2, rx: angulo, r: 0.02 }));
  }
  return g;
}

let vidrioMaterial = null;
export function barandalVidrio(largo, o = {}) {
  if (!vidrioMaterial) {
    vidrioMaterial = new THREE.MeshToonMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.32, depthWrite: false });
  }
  const g = grupo(o);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(largo, 0.9, 0.04), vidrioMaterial);
  panel.position.y = 0.5;
  panel.renderOrder = 3;
  g.add(panel);
  g.add(caja(largo + 0.04, 0.06, 0.08, o.color ?? 0xb9b2a8, { y: 0.98, borde: 0.015 }));
  g.add(caja(largo + 0.04, 0.05, 0.08, o.color ?? 0xb9b2a8, { y: 0.03, borde: 0.015 }));
  return g;
}

export function barandalMetal(largo, o = {}) {
  const g = grupo(o);
  const color = o.color ?? 0x6c6f75;
  const postes = Math.max(2, Math.round(largo / 1.1) + 1);
  for (let i = 0; i < postes; i += 1) g.add(caja(0.06, 1.0, 0.06, color, { x: -largo / 2 + i * largo / (postes - 1), borde: 0.015 }));
  g.add(caja(largo + 0.06, 0.07, 0.07, color, { y: 1.0, borde: 0.015 }));
  g.add(caja(largo + 0.06, 0.05, 0.05, color, { y: 0.55, borde: 0.015 }));
  g.add(caja(largo + 0.06, 0.12, 0.04, color, { y: 0.02, borde: 0.015 }));
  return g;
}

// Lámpara que se enciende de noche; regresa también la luz para el motor.
export function lampara(color, o = {}) {
  const pantalla = cilindro(0.2, 0.22, 0xf6ead2, { arriba: 0.13, y: o.alto ?? 1.5, lados: 12, m: { emisivo: 0xffd9a0, brillo: 0.1 }, borde: 0.015 });
  brillaDeNoche(pantalla.material, 0.1, 1.4);
  return grupo(o,
    cilindro(0.16, 0.04, color, { lados: 12 }),
    cilindro(0.025, o.alto ?? 1.5, color, { lados: 6, borde: 0.012 }),
    pantalla
  );
}

export function texturaDuela(base = "#e1b98c", linea = "rgba(120, 76, 40, 0.35)") {
  return repetir(lienzo(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = linea;
    ctx.lineWidth = 3;
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      const corte = ((y / 32) * 97) % w;
      ctx.beginPath();
      ctx.moveTo(corte, y);
      ctx.lineTo(corte, y + 32);
      ctx.stroke();
    }
  }), 1, 1);
}

// Coordenadas de textura medidas en el piso para que el dibujo no se estire.
export function texturaMundo(malla, escala, desdeX = 0, desdeZ = 0) {
  malla.geometry = malla.geometry.clone();
  const posicion = malla.geometry.attributes.position;
  const uv = malla.geometry.attributes.uv;
  for (let i = 0; i < posicion.count; i += 1) uv.setXY(i, (posicion.getX(i) + desdeX) / escala, (posicion.getZ(i) + desdeZ) / escala);
  return malla;
}

export { mat, matTextura, repetir, caja, cilindro, esfera, torno, grupo, lienzo, placa, brillaDeNoche, contorno, THREE };
