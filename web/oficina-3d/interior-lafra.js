// Interior de LAFRA dentro de su edificio: el taller con la fragua a la izquierda,
// la atención a clientes junto a la puerta y la oficina en el entrepiso de acero.
import { THREE, mat, matTextura, repetir, caja, cilindro, esfera, grupo, lienzo, placa, letrero, brillaDeNoche, azar, fusionar } from "./kit.js";
import { mesa, sillaOficina, sillaSimple, laptop, estante, barandalMetal, escalera, cuadro, lampara, texturaMundo } from "./muebles.js";
import { C, PISO, zona, texturaLadrillo } from "./mapa.js";
import { persona, colocar, animarPersona, PIEL, martillo as martilloEnMano, soplete, papeles, chispas, resplandor } from "./personas.js";

const CENTRO = { x: -10.6, z: 0.15 };
const MX = 5;
const MZ = 4.25;
const GRUESO = 0.3;
const DX = MX - GRUESO;
const DZ = MZ - GRUESO;
const ALTO = 7.8;
const ENTREPISO = 3.4;
const PARED = 0x34405a;
const ACERO = 0x4a4f57;

function viga(largo, o) {
  return grupo(o,
    caja(largo, 0.05, 0.24, 0x6f767f, { borde: 0.015 }),
    caja(largo, 0.05, 0.24, 0x6f767f, { y: 0.25, borde: 0.015 }),
    caja(largo, 0.22, 0.05, 0x5f666f, { y: 0.04, borde: 0.015 })
  );
}

function yunque(o) {
  return grupo(o,
    cilindro(0.32, 0.55, 0x7a5236, { lados: 12 }),
    caja(0.4, 0.14, 0.3, 0x2f3238, { y: 0.55 }),
    caja(0.24, 0.16, 0.2, 0x2f3238, { y: 0.69 }),
    caja(0.62, 0.16, 0.26, 0x3a3e45, { y: 0.85, r: 0.03 }),
    cilindro(0.11, 0.34, 0x3a3e45, { arriba: 0.01, x: 0.3, y: 0.92, rz: -Math.PI / 2, lados: 10 })
  );
}

function martillo(o) {
  return grupo(o, caja(0.04, 0.04, 0.38, 0x8a5a3a, { borde: 0.01 }), caja(0.14, 0.07, 0.07, 0x3a3e45, { z: 0.18, borde: 0.01 }));
}

function dibujarPlano(ctx, w, h) {
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#2f5d8a";
  ctx.lineWidth = 4;
  ctx.strokeRect(w * 0.1, h * 0.15, w * 0.45, h * 0.6);
  ctx.beginPath();
  ctx.moveTo(w * 0.1, h * 0.45);
  ctx.lineTo(w * 0.55, h * 0.45);
  ctx.moveTo(w * 0.32, h * 0.15);
  ctx.lineTo(w * 0.32, h * 0.75);
  ctx.stroke();
  ctx.strokeRect(w * 0.65, h * 0.2, w * 0.25, h * 0.25);
  ctx.beginPath();
  ctx.arc(w * 0.77, h * 0.65, h * 0.12, 0, Math.PI * 2);
  ctx.stroke();
}

function dibujarHerramientas(ctx, w, h) {
  ctx.fillStyle = "#9a8f84";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#7d736a";
  for (let y = 10; y < h; y += 20) for (let x = 10; x < w; x += 20) ctx.fillRect(x, y, 4, 4);
  ctx.fillStyle = "#2f3238";
  for (let i = 0; i < 6; i += 1) {
    const x = 30 + i * (w - 60) / 5;
    ctx.fillRect(x - 5, 30, 10, h * 0.55);
    ctx.fillRect(x - 18, 22, 36, 18);
  }
}

function dibujarLetrero(ctx, w, h) {
  ctx.fillStyle = "#8a4b35";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1f3f8a";
  ctx.fillRect(w * 0.06, h * 0.34, w * 0.88, h * 0.56);
  ctx.strokeStyle = "#e9ecf2";
  ctx.lineWidth = 8;
  ctx.strokeRect(w * 0.08, h * 0.37, w * 0.84, h * 0.5);
  ctx.fillStyle = "#f1e6d6";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 58px 'Segoe UI', Arial, sans-serif";
  ctx.fillText("HERRERÍA", w / 2, h * 0.18);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 120px 'Arial Black', 'Segoe UI', Impact, sans-serif";
  ctx.fillText("LAFRA", w / 2, h * 0.63, w * 0.8);
}

// Las luces van en la escena desde el principio (apagadas): agregarlas después obligaría a recompilar
// todos los materiales del mapa. El resto del taller se arma cuando hace falta (ver mundo.js).
export function lucesLafra() {
  const brasa = new THREE.PointLight(0xff7a2a, 0, 9, 1.3);
  brasa.position.set(CENTRO.x - 3.0, PISO + 1.7, CENTRO.z - DZ + 1.8);
  const focos = [
    [2.5, 5.8, -2.2, 6], [1.2, 2.7, 2.0, 7]
  ].map(([x, y, z, distancia]) => {
    const luz = new THREE.PointLight(0xffc98a, 0, distancia, 1.2);
    luz.position.set(CENTRO.x + x, PISO + y, CENTRO.z + z);
    return luz;
  });
  return [brasa, ...focos];
}

export function interiorLafra(luces) {
  const g = grupo({ x: CENTRO.x, z: CENTRO.z, y: PISO });
  const aleatorio = azar(41);
  const base = 0.12;

  const concreto = matTextura(repetir(lienzo(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#7d7b7a";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i += 1) {
      ctx.fillStyle = aleatorio() < 0.5 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.05)";
      ctx.fillRect(aleatorio() * w, aleatorio() * h, 3, 3);
    }
    ctx.strokeStyle = "rgba(40, 40, 40, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);
  }), 1, 1));
  const piso = caja(MX * 2, 0.12, MZ * 2, null, { material: concreto, borde: 0.03, sombra: false });
  texturaMundo(piso, 2.5);
  g.add(piso);

  // Paredes del fondo (atrás y del lado de Nancy Couture), de ladrillo por fuera.
  const ladrillo = matTextura(texturaLadrillo());
  g.add(caja(MX * 2, ALTO, GRUESO, PARED, { z: -MZ + GRUESO / 2, y: base, r: 0.03 }));
  g.add(caja(GRUESO, ALTO, MZ * 2, PARED, { x: MX - GRUESO / 2, y: base, r: 0.03 }));
  g.add(caja(MX * 2 + 0.2, 0.3, GRUESO + 0.2, C.acero, { z: -MZ + GRUESO / 2, y: base + ALTO }));
  g.add(caja(GRUESO + 0.2, 0.3, MZ * 2 + 0.2, C.acero, { x: MX - GRUESO / 2, y: base + ALTO }));
  g.add(caja(GRUESO + 0.1, ALTO, 0.12, C.acero, { x: MX - GRUESO / 2, z: MZ - 0.06, y: base }));
  g.add(caja(0.12, ALTO, GRUESO + 0.1, C.acero, { z: -MZ + GRUESO / 2, x: -MX + 0.06, y: base }));
  g.add(caja(DX * 2, 0.25, 0.06, ACERO, { z: -DZ + 0.03, y: base, borde: 0.015 }));
  g.add(caja(0.06, 0.25, DZ * 2, ACERO, { x: DX - 0.03, y: base, borde: 0.015 }));

  // Muretes del frente: ladrillo con el hueco del portón y de la puerta.
  const murete = (largo, o) => grupo(o,
    caja(largo, 1.0, GRUESO, null, { material: ladrillo }),
    caja(largo + 0.08, 0.14, GRUESO + 0.1, C.acero, { y: 1.0 })
  );
  for (const [desde, hasta] of [[-MX, -3.7], [0.5, 2.2], [3.6, MX]]) {
    g.add(murete(hasta - desde, { x: (desde + hasta) / 2, z: MZ - GRUESO / 2, y: base }));
  }
  g.add(murete(MZ * 2 - GRUESO, { x: -MX + GRUESO / 2, z: -GRUESO / 2, ry: Math.PI / 2, y: base }));
  for (const [x, z] of [[-MX, MZ], [MX, MZ], [-MX, -MZ]]) g.add(caja(0.6, 1.3, 0.6, C.acero, { x, z, y: base }));
  g.add(caja(4.2, 0.08, 0.5, 0x5f5956, { x: -1.6, z: MZ - 0.25, y: base, borde: 0.02 }));

  // ---------- Taller ----------
  const fragua = grupo({ x: -3.0, z: -DZ + 0.85, y: base });
  fragua.add(caja(2.0, 1.05, 1.5, null, { material: ladrillo }));
  fragua.add(caja(2.1, 0.12, 1.6, 0x3a3e45, { y: 1.05 }));
  const fuego = caja(1.2, 0.08, 0.8, 0xff7a2a, { y: 1.12, m: { emisivo: 0xff6a1a, brillo: 1.4 }, borde: false });
  fragua.add(fuego);
  const boca = caja(0.8, 0.5, 0.05, 0xff8a3a, { y: 0.3, z: 0.76, m: { emisivo: 0xff6a1a, brillo: 1.2 }, borde: false });
  fragua.add(boca);
  fragua.add(cilindro(1.25, 1.3, 0x3a3e45, { arriba: 0.42, y: 2.0, lados: 4, ry: Math.PI / 4 }));
  fragua.add(caja(0.62, ALTO - 3.3, 0.62, 0x3a3e45, { y: 3.3, z: -0.25 }));
  for (let i = 0; i < 6; i += 1) fragua.add(esfera(0.09, 0x2b2b2b, { x: -0.4 + (i % 3) * 0.3, y: 1.15, z: -0.2 + Math.floor(i / 3) * 0.3, borde: false, lados: 6 }));
  g.add(fragua);
  g.add(cilindro(0.35, 0.7, 0x5a6470, { x: -1.55, z: -DZ + 0.6, y: base, lados: 14 }));
  g.add(cilindro(0.3, 0.04, 0x6a9ab8, { x: -1.55, z: -DZ + 0.6, y: base + 0.66, lados: 14, borde: false }));
  g.add(yunque({ x: -2.3, z: -0.5, y: base, ry: 0.3 }));
  g.add(martillo({ x: -2.15, z: -0.45, y: base + 1.02, ry: 1.1 }));

  const banco = grupo({ x: -DX + 0.55, z: 0.9, y: base, ry: Math.PI / 2 });
  banco.add(mesa(2.4, 0.9, 0.92, 0x5a5f66, { repisa: true, pata: 0x3a3e45 }));
  banco.add(caja(0.25, 0.2, 0.3, 0x3f6b9a, { x: 0.9, y: 0.92 }));
  banco.add(martillo({ x: -0.6, y: 0.95, ry: 0.4 }));
  banco.add(martillo({ x: -0.2, y: 0.95, ry: -0.3 }));
  for (let i = 0; i < 4; i += 1) banco.add(caja(0.6, 0.05, 0.05, 0x9aa0a8, { x: 0.1 + i * 0.05, y: 0.97, z: -0.2 + i * 0.1, ry: 0.2, borde: 0.01 }));
  g.add(banco);
  for (let i = 0; i < 4; i += 1) g.add(viga(3.0, { x: -2.9, z: 3.1 + (i % 2) * 0.32, y: base + Math.floor(i / 2) * 0.3 }));

  // ---------- Debajo del entrepiso ----------
  const rack = grupo({ x: 1.7, z: -DZ + 0.4, y: base });
  for (const x of [-1.2, 0, 1.2]) rack.add(caja(0.1, 2.4, 0.6, ACERO, { x }));
  for (let nivel = 0; nivel < 3; nivel += 1) {
    rack.add(caja(2.6, 0.08, 0.6, ACERO, { y: 0.5 + nivel * 0.75 }));
    for (let i = 0; i < 5; i += 1) rack.add(caja(2.8, 0.08, 0.08, nivel % 2 ? 0x8a9099 : 0x6f767f, { y: 0.6 + nivel * 0.75, z: -0.2 + i * 0.1, borde: 0.01 }));
  }
  g.add(rack);
  const reja = grupo({ x: 0.0, z: -2.0, y: base, ry: 0.5, rz: 0.08 });
  reja.add(caja(1.4, 0.06, 0.06, 0x2f3238, { y: 1.9 }));
  reja.add(caja(1.4, 0.06, 0.06, 0x2f3238, { y: 0.1 }));
  for (let i = 0; i < 7; i += 1) reja.add(caja(0.04, 1.8, 0.04, 0x2f3238, { x: -0.6 + i * 0.2, y: 0.1, borde: 0.01 }));
  for (let i = 0; i < 3; i += 1) reja.add(esfera(0.08, 0x2f3238, { x: -0.4 + i * 0.4, y: 1.4, escala: [1, 1, 0.4], lados: 8 }));
  g.add(reja);
  g.add(cuadro(1.8, 1.1, dibujarHerramientas, { x: DX - 0.02, z: -2.5, y: base + 1.1, ry: -Math.PI / 2, marco: 0x3a3e45 }));

  // ---------- Atención a clientes ----------
  const mostrador = grupo({ x: 2.3, z: 1.35, y: base });
  mostrador.add(caja(2.1, 1.0, 0.65, 0x8a5a3a, { r: 0.03 }));
  mostrador.add(caja(2.2, 0.08, 0.75, 0x4a4f57, { y: 1.0 }));
  for (const x of [-1.0, 1.0]) mostrador.add(caja(0.1, 1.0, 0.7, 0x4a4f57, { x }));
  for (let i = 0; i < 5; i += 1) mostrador.add(esfera(0.03, 0xb8bcc2, { x: -0.8 + i * 0.4, y: 0.85, z: 0.33, borde: false, lados: 6 }));
  mostrador.add(caja(0.3, 0.04, 0.22, 0xf4f6f8, { x: -0.4, y: 1.08, borde: 0.01 }));
  mostrador.add(caja(0.12, 0.3, 0.22, 0x3f6b9a, { x: 0.6, y: 1.08, borde: 0.01 }));
  mostrador.add(caja(0.12, 0.3, 0.22, 0x9a3f3f, { x: 0.76, y: 1.08, borde: 0.01 }));
  g.add(mostrador);
  g.add(sillaOficina(0x2f2f33, { x: 2.3, z: 0.55, y: base }));
  const juntas = grupo({ x: 0.0, z: 2.6, y: base });
  juntas.add(mesa(1.3, 0.9, 0.76, 0xb9b2a8, { pata: 0x4a4f57 }));
  juntas.add(caja(0.35, 0.04, 0.25, 0xf4f6f8, { y: 0.78, ry: 0.2, borde: 0.01 }));
  for (const [x, z, giro] of [[-0.42, -0.62, 0], [0.42, -0.62, 0], [-0.42, 0.62, Math.PI], [0.42, 0.62, Math.PI]]) {
    juntas.add(sillaSimple(0xa7adb5, { x, z, ry: giro }));
  }
  g.add(juntas);

  // ---------- Entrepiso de acero ----------
  const rejilla = matTextura(repetir(lienzo(64, 64, (ctx, w, h) => {
    ctx.fillStyle = "#6f767f";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#565c64";
    ctx.lineWidth = 3;
    for (let i = -w; i < w * 2; i += 12) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
  }), 1, 1));
  const ancho = DX - 0.3;
  const fondo = DZ - 0.9;
  const cx = 0.3 + ancho / 2;
  const cz = -DZ + fondo / 2;
  g.add(caja(ancho, 0.28, fondo, ACERO, { x: cx, z: cz, y: base + ENTREPISO - 0.28 }));
  const losa = caja(ancho - 0.05, 0.04, fondo - 0.05, null, { material: rejilla, x: cx, z: cz, y: base + ENTREPISO, borde: false, sombra: false });
  texturaMundo(losa, 1.2);
  g.add(losa);
  for (const x of [0.4, 2.5]) g.add(caja(0.2, ENTREPISO - 0.28, 0.2, ACERO, { x, z: -0.95, y: base }));
  g.add(barandalMetal(3.3, { x: 0.3 + 3.3 / 2, z: -0.95, y: base + ENTREPISO, color: 0x5f666f }));
  g.add(barandalMetal(fondo, { x: 0.35, z: cz, y: base + ENTREPISO, ry: Math.PI / 2, color: 0x5f666f }));
  g.add(escalera(1.0, 3.4, ENTREPISO, 0x6f767f, { x: DX - 0.55, z: 2.45, y: base, lateral: 0x4a4f57 }));
  g.add(placa(2.4, 0.95, lienzo(480, 190, dibujarLetrero), { x: 1.85, z: -0.88, y: base + ENTREPISO + 0.6, brilla: 0.4 }));

  const arriba = base + ENTREPISO + 0.04;
  const escritorio = grupo({ x: 2.6, z: -2.5, y: arriba });
  escritorio.add(mesa(1.8, 0.9, 0.78, 0xa06a42, { pata: 0x3a3e45 }));
  escritorio.add(placa(0.9, 0.6, lienzo(240, 160, dibujarPlano), { x: 0.2, y: 0.8, rx: -Math.PI / 2 }));
  escritorio.add(laptop({ x: -0.6, y: 0.8, z: 0.02, ry: Math.PI }));  // la silla está atrás (−z)
  escritorio.add(esfera(0.13, 0xf2c230, { x: 0.76, y: 0.82, z: -0.15, escala: [1, 0.7, 1.1], lados: 10 }));
  g.add(escritorio);
  g.add(sillaOficina(0x2f2f33, { x: 2.6, z: -3.3, y: arriba }));
  for (const [x, casco] of [[0.75, 0xf4f6f8], [1.3, 0xf2c230]]) {
    const archivero = grupo({ x, z: -DZ + 0.35, y: arriba });
    archivero.add(caja(0.5, 1.4, 0.6, 0x8a9099, { r: 0.03 }));
    for (let i = 0; i < 4; i += 1) archivero.add(caja(0.08, 0.03, 0.03, 0x3a3e45, { y: 0.25 + i * 0.32, z: 0.31, borde: false }));
    archivero.add(esfera(0.16, casco, { y: 1.45, escala: [1, 0.7, 1.1], lados: 10 }));
    g.add(archivero);
  }
  g.add(cuadro(1.6, 1.0, dibujarPlano, { x: 3.4, z: -DZ + 0.02, y: arriba + 1.5, marco: 0xe9ecf2 }));
  g.add(lampara(0x3a3e45, { x: 3.6, z: -1.6, y: arriba, alto: 1.6 }));

  g.userData.fijo = false;
  g.visible = false;
  fusionar(g);

  // ---------- Personas (las mismas cinco de la ilustración) ----------
  const dibujante = colocar(persona({ mujer: true, piel: PIEL[1], pelo: 0x8a5a32, peinado: "chongo", camisa: 0x9cc0e0, pantalon: 0x3a3f4a }),
    { x: 2.6, z: -3.27, y: arriba, accion: "dibujar" });
  const recepcionista = colocar(persona({ piel: PIEL[0], pelo: 0x2b1d16, camisa: 0xffffff, saco: 0x2b2b30, pantalon: 0x2b2b30 }),
    { x: 2.3, z: 0.58, y: base, accion: "atender", fase: 1 });
  const cliente = colocar(persona({ piel: PIEL[2], pelo: 0x2b1d16, camisa: 0xdfe6ee, saco: 0x6f747c, pantalon: 0x3a3f4a }),
    { x: 2.1, z: 2.2, y: base, ry: Math.PI, accion: "platicar", fase: 4 });
  cliente.mano[0].add(papeles());
  const herrero = colocar(persona({ piel: PIEL[1], pelo: 0x2b1d16, camisa: 0x9aa3ad, mangas: "cortas", pantalon: 0x3a3f4a, mandil: 0x8a5a3a, lentes: true }),
    { x: -2.1, z: -1.35, y: base, accion: "martillar" });
  herrero.mano[1].add(martilloEnMano());
  const soldador = colocar(persona({ piel: PIEL[2], pelo: 0x2b1d16, camisa: 0x6f7c8a, pantalon: 0x3a3f4a, mandil: 0x8a5a3a, careta: true }),
    { x: -3.25, z: 0.9, y: base, ry: -Math.PI / 2, accion: "soldar", fase: 2 });
  soldador.mano[1].add(soplete());
  const gente = [dibujante, recepcionista, cliente, herrero, soldador];
  for (const p of gente) g.add(p.raiz);

  // Chispas del yunque y de la soldadura, y el destello azul del soplete.
  const golpes = chispas(9, 0xffb347, 7);
  golpes.grupo.position.set(-2.3, base + 1.02, -0.5);
  const soldadura = chispas(10, 0xffe9a8, 3);
  const punto = { x: -3.9, y: base + 0.95, z: 0.95 };
  soldadura.grupo.position.set(punto.x, punto.y, punto.z);
  const destello = resplandor(0xbfe3ff, 0.55);
  destello.rotation.x = -Math.PI / 2;
  destello.position.set(punto.x, punto.y + 0.02, punto.z);
  const arco = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xeaf6ff }));
  arco.position.set(punto.x, punto.y + 0.03, punto.z);
  g.add(golpes.grupo, soldadura.grupo, destello, arco);

  const [brasa] = luces;

  const y = PISO;
  const zonas = [
    zona("lafra-estudio", CENTRO.x + cx, CENTRO.z + cz, ancho, ALTO - ENTREPISO, fondo, y + ENTREPISO),
    zona("lafra-taller", CENTRO.x + (-MX - 0.4) / 2, CENTRO.z, MX - 0.4, ENTREPISO, MZ * 2, y),
    zona("lafra-taller", CENTRO.x + cx - 0.35, CENTRO.z + cz, ancho + 0.7, ENTREPISO - 0.28, fondo, y),
    zona("lafra-crm", CENTRO.x + (MX - 0.4) / 2, CENTRO.z + (MZ - 0.95) / 2, MX + 0.4, ENTREPISO - 0.4, MZ + 0.95, y)
  ];

  return {
    grupo: g,
    luces,
    zonas,
    vista: {
      objetivo: new THREE.Vector3(CENTRO.x + 0.3, PISO + 2.7, CENTRO.z), alto: 13, azimut: -0.5, elevacion: 0.62,
      sol: new THREE.Vector3(-0.35, 1, 0.85), sombra: 12, centro: new THREE.Vector3(CENTRO.x, 0, CENTRO.z)
    },
    anclas: {
      "lafra-estudio": new THREE.Vector3(CENTRO.x + 2.4, PISO + ENTREPISO + 2.6, CENTRO.z - 2.4),
      "lafra-taller": new THREE.Vector3(CENTRO.x - 2.6, PISO + 0.4, CENTRO.z + 1.4),
      "lafra-crm": new THREE.Vector3(CENTRO.x + 1.4, PISO + 0.4, CENTRO.z + 3.2)
    },
    animar(t, noche) {
      const pulso = 0.85 + Math.sin(t * 8.3) * 0.09 + Math.sin(t * 13.9) * 0.05;
      fuego.material.emissiveIntensity = 1.4 * pulso;
      brasa.intensity = (noche ? 16 : 7) * pulso;
      for (const p of gente) animarPersona(p, t);
      golpes.animar((herrero.golpe ?? 0) * 1.1);
      // Suelda a ratos: 3 s soldando y 1.5 s revisando.
      const suelda = (t + soldador.fase) % 4.5 < 3;
      const chisporroteo = suelda ? 0.6 + Math.abs(Math.sin(t * 37)) * 0.4 + Math.sin(t * 91) * 0.15 : 0;
      destello.material.opacity = chisporroteo;
      destello.scale.setScalar(0.7 + chisporroteo * 0.5);
      arco.visible = suelda;
      soldadura.animar(suelda ? (t * 2.2) % 0.5 : 1);
    }
  };
}
