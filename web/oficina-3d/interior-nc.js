// Interior de Nancy Couture, abierto por el frente dentro de su propio edificio:
// recepción a la izquierda, taller a la derecha y la administración en el entrepiso.
import {
  THREE, mat, matTextura, caja, cilindro, esfera, grupo, lienzo, placa, brillaDeNoche, azar, fusionar
} from "./kit.js";
import {
  mesa, sillaOficina, sillaSimple, sillon, laptop, libros, estante, rollo, maniqui, perchero, maquinaCoser,
  florero, planta, tapete, cuadro, barandalVidrio, lampara, texturaDuela, texturaMundo
} from "./muebles.js";
import { C, PISO, zona } from "./mapa.js";
import { persona, colocar, animarPersona, PIEL } from "./personas.js";

const CENTRO = { x: 0.15, z: 0.15 };
const MITAD = 4.25;
const GRUESO = 0.3;
const DENTRO = MITAD - GRUESO;
const ALTO = 6.9;
const ENTREPISO = 3.3;
const PARED = 0xf4e6d8;
const ZOCALO = 0xe9d2bd;

function dibujarLogo(ctx, w, h) {
  ctx.fillStyle = "#f6ecd9";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#c99a46";
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, w - 68, h - 68);
  // Máquina de coser dorada
  const cx = w / 2;
  const cy = h * 0.4;
  ctx.fillStyle = "#c99a46";
  ctx.strokeStyle = "#a87a2e";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(cx - 120, cy + 40, 240, 22, 6);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 70, cy + 40);
  ctx.lineTo(cx + 70, cy - 50);
  ctx.quadraticCurveTo(cx + 70, cy - 70, cx + 50, cy - 70);
  ctx.lineTo(cx - 80, cy - 70);
  ctx.quadraticCurveTo(cx - 100, cy - 70, cx - 100, cy - 50);
  ctx.lineTo(cx - 100, cy + 5);
  ctx.lineTo(cx - 70, cy + 5);
  ctx.lineTo(cx - 70, cy - 40);
  ctx.lineTo(cx + 40, cy - 40);
  ctx.lineTo(cx + 40, cy + 40);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 92, cy - 30, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillRect(cx - 88, cy + 5, 6, 30);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#b08433";
  ctx.font = "italic 700 92px 'Segoe Script', 'Brush Script MT', 'URW Chancery L', Georgia, serif";
  ctx.fillText("Nancy Couture", cx, h * 0.74, w * 0.84);
}

function dibujarBocetos(ctx, w, h) {
  ctx.fillStyle = "#fbf8f2";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#6d5a4c";
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    const x = w * (0.2 + i * 0.3);
    ctx.beginPath();
    ctx.arc(x, h * 0.2, 8, 0, Math.PI * 2);
    ctx.moveTo(x - 14, h * 0.3);
    ctx.lineTo(x + 14, h * 0.3);
    ctx.lineTo(x + 8, h * 0.5);
    ctx.lineTo(x + 30, h * 0.88);
    ctx.lineTo(x - 30, h * 0.88);
    ctx.lineTo(x - 8, h * 0.5);
    ctx.closePath();
    ctx.stroke();
  }
}

function dibujarInspiracion(ctx, w, h) {
  ctx.fillStyle = "#b98f63";
  ctx.fillRect(0, 0, w, h);
  const colores = ["#e8b4b8", "#f3dfc1", "#8c3b4a", "#d4a5a5", "#efe6dd", "#a3b18a", "#c9a227", "#6d6875"];
  for (let i = 0; i < 8; i += 1) {
    const x = 18 + (i % 4) * (w - 30) / 4;
    const y = 18 + Math.floor(i / 4) * (h - 30) / 2;
    ctx.fillStyle = "#fffaf2";
    ctx.fillRect(x, y, (w - 30) / 4 - 14, (h - 30) / 2 - 14);
    ctx.fillStyle = colores[i];
    ctx.fillRect(x + 8, y + 8, (w - 30) / 4 - 30, (h - 30) / 2 - 42);
  }
}

function dibujarVestido(ctx, w, h) {
  ctx.fillStyle = "#efe2cf";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#fbf7f0";
  ctx.strokeStyle = "#8a6d55";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.42, h * 0.2);
  ctx.lineTo(w * 0.58, h * 0.2);
  ctx.lineTo(w * 0.55, h * 0.45);
  ctx.lineTo(w * 0.8, h * 0.88);
  ctx.lineTo(w * 0.2, h * 0.88);
  ctx.lineTo(w * 0.45, h * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

// Escalera de caracol: termina apuntando hacia +x, a la altura del entrepiso.
function caracol(o) {
  const g = grupo(o);
  const escalones = 15;
  const giro = 0.4;
  g.add(cilindro(0.07, ENTREPISO + 1.0, 0x6d4a36, { lados: 10 }));
  for (let i = 0; i < escalones; i += 1) {
    const angulo = -(escalones - 1 - i) * giro;
    const y = (i + 1) * ENTREPISO / escalones - 0.06;
    const paso = grupo({ y, ry: -angulo });
    paso.add(caja(0.95, 0.07, 0.36, 0xc8955f, { x: 0.55, r: 0.02, borde: 0.02 }));
    paso.add(cilindro(0.025, 0.9, 0x6d4a36, { x: 1.0, lados: 6, borde: 0.012 }));
    g.add(paso);
  }
  return g;
}

export function interiorNancy() {
  const g = grupo({ x: CENTRO.x, z: CENTRO.z, y: PISO });
  const aleatorio = azar(77);

  // Piso de duela
  const duela = matTextura(texturaDuela());
  const piso = caja(MITAD * 2, 0.12, MITAD * 2, null, { material: duela, borde: 0.03, sombra: false });
  texturaMundo(piso, 2.2);
  g.add(piso);
  const base = 0.12;

  // Paredes del fondo, cortadas a la altura del primer piso.
  g.add(caja(GRUESO, ALTO, MITAD * 2, PARED, { x: -MITAD + GRUESO / 2, y: base, r: 0.03 }));
  g.add(caja(MITAD * 2, ALTO, GRUESO, PARED, { z: -MITAD + GRUESO / 2, y: base, r: 0.03 }));
  g.add(caja(GRUESO + 0.12, 0.22, MITAD * 2 + 0.1, C.cafe, { x: -MITAD + GRUESO / 2, y: base + ALTO }));
  g.add(caja(MITAD * 2 + 0.1, 0.22, GRUESO + 0.12, C.cafe, { z: -MITAD + GRUESO / 2, y: base + ALTO }));
  g.add(caja(GRUESO + 0.1, ALTO, 0.1, C.cafe, { x: -MITAD + GRUESO / 2, z: MITAD - 0.05, y: base }));
  g.add(caja(0.1, ALTO, GRUESO + 0.1, C.cafe, { z: -MITAD + GRUESO / 2, x: MITAD - 0.05, y: base }));
  // Lambrín y zoclo
  g.add(caja(0.06, 1.0, DENTRO * 2, ZOCALO, { x: -DENTRO + 0.03, y: base, borde: 0.02 }));
  g.add(caja(DENTRO * 2, 1.0, 0.06, ZOCALO, { z: -DENTRO + 0.03, y: base, borde: 0.02 }));
  g.add(caja(0.1, 0.07, DENTRO * 2, C.dorado, { x: -DENTRO + 0.05, y: base + 1.0, borde: 0.015 }));
  g.add(caja(DENTRO * 2, 0.07, 0.1, C.dorado, { z: -DENTRO + 0.05, y: base + 1.0, borde: 0.015 }));

  // Muretes del frente, de la misma fachada que se ve en el mapa.
  const murete = (largo, o) => grupo(o,
    caja(largo, 1.0, GRUESO, C.crema, {}),
    caja(largo + 0.06, 0.4, GRUESO + 0.06, C.cafe, {}),
    caja(largo + 0.08, 0.12, GRUESO + 0.1, C.cafe, { y: 1.0 })
  );
  const puerta = 1.8;
  const ladoPuerta = (MITAD * 2 - puerta) / 2;
  g.add(murete(ladoPuerta, { x: -MITAD + ladoPuerta / 2, z: MITAD - GRUESO / 2, y: base }));
  g.add(murete(ladoPuerta, { x: MITAD - ladoPuerta / 2, z: MITAD - GRUESO / 2, y: base }));
  g.add(murete(MITAD * 2 - GRUESO, { x: MITAD - GRUESO / 2, z: -GRUESO / 2, ry: Math.PI / 2, y: base }));
  for (const [x, z] of [[MITAD, MITAD], [-MITAD, MITAD], [MITAD, -MITAD]]) g.add(caja(0.42, 1.25, 0.42, C.cafe, { x, z, y: base }));
  g.add(tapete(1.4, 0.8, 0xc9a36a, { x: 0, z: DENTRO - 0.6, y: base }));

  // ---------- Recepción ----------
  g.add(caja(0.08, 2.4, 3.2, C.dorado, { x: -DENTRO + 0.04, y: base + 1.15, z: 1.6, borde: 0.02 }));
  g.add(placa(3.0, 2.2, lienzo(600, 440, dibujarLogo), { x: -DENTRO + 0.1, y: base + 2.35, z: 1.6, ry: Math.PI / 2 }));
  g.add(cuadro(0.9, 1.2, dibujarVestido, { x: -DENTRO + 0.02, y: base + 3.9, z: -1.0, ry: Math.PI / 2 }));
  g.add(cuadro(1.6, 0.8, dibujarBocetos, { x: -DENTRO + 0.02, y: base + 4.1, z: 2.0, ry: Math.PI / 2, marco: 0xc99a46 }));
  g.add(perchero(2.4, [0xfbf7f0, 0xf6ead8, 0xfbf7f0, 0xf3e3d3], { x: -DENTRO + 0.55, z: 1.6, y: base, ry: Math.PI / 2 }));

  const mostrador = grupo({ x: -1.4, z: 1.25, y: base });
  mostrador.add(caja(2.2, 1.0, 0.6, 0xf6ecdc, { r: 0.05 }));
  mostrador.add(caja(2.34, 0.08, 0.72, C.dorado, { y: 1.0 }));
  mostrador.add(caja(0.6, 1.0, 1.1, 0xf6ecdc, { x: 1.1, z: -0.55, r: 0.05 }));
  mostrador.add(caja(0.72, 0.08, 1.2, C.dorado, { x: 1.1, z: -0.55, y: 1.0 }));
  for (const u of [-0.55, 0.45]) mostrador.add(caja(0.8, 0.6, 0.03, C.dorado, { x: u, y: 0.2, z: 0.31, borde: 0.01 }));
  mostrador.add(florero({ x: -0.8, y: 1.08 }));
  mostrador.add(laptop({ x: 0.3, y: 1.08, z: -0.05, ry: Math.PI }));
  g.add(mostrador);
  g.add(sillaOficina(0xd9b8a6, { x: -1.2, z: 0.35, y: base }));
  g.add(maniqui(0xfbf7f0, { x: -2.7, z: -0.4, y: base, ry: 0.5 }));
  g.add(maniqui(null, { x: 0.25, z: 2.7, y: base, ry: -0.4 }));

  // ---------- Taller ----------
  const corte = grupo({ x: 2.35, z: 1.55, y: base });
  corte.add(mesa(2.3, 1.15, 0.9, 0xa06a42, { repisa: true }));
  const telas = [0xe8a0a8, 0x7fa7c9, 0xf0d9a8, 0x9cc39b, 0xd27d6b];
  telas.forEach((color, i) => corte.add(rollo(1.7, 0.1, color, { x: -0.85, y: 0.92 + 0.1, z: -0.4 + i * 0.2, rz: -Math.PI / 2 })));
  corte.add(maquinaCoser(0xf2efe9, { x: 0.65, y: 0.9, z: 0.1, ry: -0.3 }));
  for (let i = 0; i < 3; i += 1) corte.add(caja(0.5, 0.1, 0.35, telas[i + 1], { x: -0.6 + i * 0.55, y: 0.32, borde: 0.015 }));
  g.add(corte);
  g.add(sillaSimple(0x7a9a6a, { x: 2.3, z: 0.55, y: base }));
  g.add(sillon(0xeadfcd, { x: 3.0, z: 3.1, y: base, ry: -Math.PI * 0.72 }));
  g.add(mesa(0.55, 0.55, 0.55, 0xa06a42, { x: 1.7, z: 3.35, y: base }));
  g.add(florero({ x: 1.7, z: 3.35, y: base + 0.55 }));
  const canasta = grupo({ x: 3.55, z: 0.15, y: base });
  canasta.add(cilindro(0.3, 0.45, 0xc8955f, { arriba: 0.34, lados: 12 }));
  for (const [x, z, color] of [[0.05, 0.05, 0xf3dfc1], [-0.1, -0.05, 0xd4a5a5], [0.1, -0.1, 0xa3b18a]]) {
    canasta.add(rollo(1.0, 0.07, color, { x, z, y: 0.1, rz: 0.12 }));
  }
  g.add(canasta);

  // Debajo del entrepiso
  const rollosParados = [0xe8a0a8, 0xb5484e, 0xf0d9a8, 0x7fa7c9, 0x9cc39b, 0xd8c3a5, 0x6d6875];
  rollosParados.forEach((color, i) => g.add(rollo(1.9, 0.13, color, { x: 0.05 + i * 0.3, z: -DENTRO + 0.25, y: base, rx: -0.08 })));
  g.add(perchero(1.7, [0xd8c3a5, 0xe8b4b8, 0x8c8c94, 0xf3dfc1, 0xb5484e], { x: 1.1, z: -2.05, y: base }));
  const costura = grupo({ x: 3.0, z: -3.2, y: base });
  costura.add(mesa(1.5, 0.7, 0.78, 0xe9e4dc, { pata: 0x8a8f96 }));
  costura.add(maquinaCoser(0xf7f5f0, { y: 0.78, ry: 0.1 }));
  g.add(costura);
  g.add(sillaOficina(0x3a3a40, { x: 3.0, z: -2.35, y: base, ry: Math.PI }));
  const repisa = grupo({ x: 3.0, z: -DENTRO + 0.15, y: base + 2.2 });
  repisa.add(caja(1.4, 0.06, 0.25, 0xa06a42, {}));
  for (let i = 0; i < 7; i += 1) {
    repisa.add(cilindro(0.06, 0.16, [0xe8a0a8, 0x7fa7c9, 0xf0d9a8, 0x9cc39b, 0xd27d6b, 0xb5484e, 0x6d6875][i], { x: -0.6 + i * 0.2, y: 0.06, lados: 8, borde: 0.01 }));
  }
  g.add(repisa);

  // ---------- Entrepiso: administración ----------
  const losa = caja(DENTRO + 0.6, 0.25, DENTRO - 1.0, 0xf1e2cf, { x: (DENTRO - 0.6) / 2, z: -DENTRO / 2 - 0.5, y: base + ENTREPISO - 0.25 });
  g.add(losa);
  const duelaAlta = caja(DENTRO + 0.55, 0.04, DENTRO - 1.05, null, { material: duela, x: (DENTRO - 0.6) / 2, z: -DENTRO / 2 - 0.5, y: base + ENTREPISO, borde: false, sombra: false });
  texturaMundo(duelaAlta, 2.2);
  g.add(duelaAlta);
  for (const x of [-0.55, 1.7]) g.add(caja(0.18, ENTREPISO - 0.25, 0.18, C.cafeClaro, { x, z: -1.05, y: base }));
  g.add(barandalVidrio(DENTRO + 0.6, { x: (DENTRO - 0.6) / 2, z: -1.0, y: base + ENTREPISO }));
  g.add(barandalVidrio(1.0, { x: -0.6, z: -1.5, y: base + ENTREPISO, ry: Math.PI / 2 }));
  g.add(barandalVidrio(0.95, { x: -0.6, z: -3.45, y: base + ENTREPISO, ry: Math.PI / 2 }));
  g.add(caracol({ x: -1.6, z: -2.5, y: base }));

  const arriba = base + ENTREPISO + 0.04;
  const escritorio = grupo({ x: 1.6, z: -2.55, y: arriba });
  escritorio.add(caja(1.8, 0.08, 0.85, 0x9a6440, { y: 0.72 }));
  escritorio.add(caja(1.8, 0.72, 0.08, 0x8a5a3a, { z: 0.38 }));
  escritorio.add(caja(0.08, 0.72, 0.85, 0x8a5a3a, { x: -0.86 }));
  escritorio.add(caja(0.45, 0.72, 0.85, 0x8a5a3a, { x: 0.68 }));
  escritorio.add(laptop({ y: 0.8, z: 0.02, ry: Math.PI }));  // la silla está atrás (−z): la pantalla la mira
  escritorio.add(cilindro(0.06, 0.14, 0xc99a46, { x: -0.6, y: 0.8, z: 0.1, lados: 8, borde: 0.01 }));
  escritorio.add(caja(0.2, 0.06, 0.15, 0x3a3a40, { x: 0.6, y: 0.8, z: 0.1, borde: 0.01 }));
  g.add(escritorio);
  g.add(sillaOficina(0x2f2f33, { x: 1.6, z: -3.3, y: arriba }));
  g.add(estante(1.2, 1.9, 0.4, 0x8a5a3a, 3, (i, o) => libros(1.0, aleatorio, [0x2f4b7c, 0x3d5a80, 0x9a6440, 0xb5484e, 0xe6d3b3], o), { x: 3.3, z: -DENTRO + 0.25, y: arriba }));
  g.add(planta({ x: -0.15, z: -3.45, y: arriba }));
  g.add(planta({ x: 3.55, z: -1.45, y: arriba }));
  g.add(cuadro(2.0, 1.1, dibujarInspiracion, { x: 1.2, z: -DENTRO + 0.02, y: arriba + 1.6 }));
  g.add(lampara(0xc99a46, { x: 2.55, z: -2.7, y: arriba + 0.8, alto: 0.4 }));
  g.add(lampara(0xc99a46, { x: 0.9, z: 3.5, y: base, alto: 1.5 }));

  g.userData.fijo = false;
  g.visible = false;
  fusionar(g);

  // ---------- Personas (las mismas seis de la ilustración) ----------
  const mujer = (o) => persona({ mujer: true, ...o });
  const gente = [
    // Administradora en el entrepiso, escribiendo en la laptop.
    colocar(mujer({ piel: PIEL[0], pelo: 0x5a3a22, camisa: 0xffffff, saco: 0x2b2b30, pantalon: 0x2b2b30 }),
      { x: 1.6, z: -3.27, y: arriba, accion: "teclear" }),
    // Recepcionista sentada detrás del mostrador.
    colocar(mujer({ piel: PIEL[1], pelo: 0x2b1d16, peinado: "chongo", camisa: 0xffffff, saco: 0x2b2b30, falda: 0x2b2b30, medias: 0x3a3030 }),
      { x: -1.2, z: 0.38, y: base, accion: "atender", fase: 2 }),
    // Clienta frente al mostrador, con su bolsa.
    colocar(mujer({ piel: PIEL[4], pelo: 0x6b4226, camisa: 0xc9849a, falda: 0x3a2f3a, bolsa: 0xb5484e }),
      { x: -1.15, z: 2.05, y: base, ry: Math.PI, accion: "platicar", fase: 5 }),
    // Costurera en la mesa de corte.
    colocar(mujer({ piel: PIEL[0], pelo: 0xd9b26a, peinado: "coleta", camisa: 0xb4a2d6, pantalon: 0x4a4f6a, cinta: true }),
      { x: 2.3, z: 0.58, y: base, accion: "cortar", asiento: 0.5, fase: 1 }),
    // Costurera en la máquina, debajo del entrepiso.
    colocar(mujer({ piel: PIEL[2], pelo: 0x2b1d16, peinado: "rizado", camisa: 0xe9b36a, pantalon: 0x5a6a8a, cinta: true }),
      { x: 3.0, z: -2.32, y: base, ry: Math.PI, accion: "coser", fase: 3 }),
    // Costurera escogiendo prendas en el perchero.
    colocar(mujer({ piel: PIEL[1], pelo: 0x3b2a20, peinado: "chongo", camisa: 0x5f9a8a, pantalon: 0x3a3f4a, cinta: true }),
      { x: 0.8, z: -1.45, y: base, ry: Math.PI * 0.92, accion: "buscar", fase: 4 })
  ];
  for (const p of gente) g.add(p.raiz);

  // Luces cálidas para la noche (se apagan si el interior no se ve).
  const luces = [
    [-1.2, 2.6, 1.6, 7], [2.3, 2.6, 1.2, 7], [1.6, 5.6, -2.4, 6]
  ].map(([x, y, z, distancia]) => {
    const luz = new THREE.PointLight(0xffc98a, 0, distancia, 1.2);
    luz.position.set(CENTRO.x + x, PISO + y, CENTRO.z + z);
    return luz;
  });

  const y = PISO;
  const zonas = [
    zona("estudio", CENTRO.x + (DENTRO - 0.6) / 2, CENTRO.z - DENTRO / 2 - 0.5, DENTRO + 0.6, ALTO - ENTREPISO + 0.2, DENTRO - 1.0, y + ENTREPISO),
    zona("recepcion", CENTRO.x + (0.3 - DENTRO) / 2, CENTRO.z + (DENTRO - 1.0) / 2, DENTRO + 0.3, ENTREPISO, DENTRO + 1.0, y),
    zona("taller", CENTRO.x + (DENTRO + 0.3) / 2, CENTRO.z + (DENTRO - 1.0) / 2, DENTRO - 0.3, ENTREPISO, DENTRO + 1.0, y),
    zona("taller", CENTRO.x + (DENTRO - 0.6) / 2, CENTRO.z - DENTRO / 2 - 0.5, DENTRO + 0.6, ENTREPISO - 0.25, DENTRO - 1.0, y)
  ];

  return {
    grupo: g,
    luces,
    zonas,
    vista: {
      objetivo: new THREE.Vector3(CENTRO.x, PISO + 2.6, CENTRO.z), alto: 12.5, azimut: Math.PI / 4, elevacion: 0.6,
      sol: new THREE.Vector3(0.55, 1, 0.8), sombra: 12, centro: new THREE.Vector3(CENTRO.x, 0, CENTRO.z)
    },
    anclas: {
      estudio: new THREE.Vector3(CENTRO.x + 1.6, PISO + ENTREPISO + 2.6, CENTRO.z - 2.4),
      recepcion: new THREE.Vector3(CENTRO.x - 1.3, PISO + 0.4, CENTRO.z + 2.4),
      taller: new THREE.Vector3(CENTRO.x + 2.4, PISO + 0.4, CENTRO.z + 2.4)
    },
    animar(t) {
      for (const p of gente) animarPersona(p, t);
    }
  };
}
