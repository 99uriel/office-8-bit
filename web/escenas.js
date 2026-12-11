(() => {
  "use strict";

  // Escenas dibujadas con código: el mapa y los interiores de Nancy Couture y LAFRA.
  // Las tres usan el mismo pincel (proyección isométrica 2:1, la misma tinta,
  // la misma luz desde arriba a la izquierda y las mismas sombras de dos tonos)
  // para que se vean como partes de un mismo lugar. Aún no llevan personas ni autos.

  const NS = "http://www.w3.org/2000/svg";
  const ANCHO = 1376;
  const ALTO = 768;

  // ---------- Colores ----------

  function rgb(color) {
    const n = parseInt(color.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }

  function mezcla(a, b, t) {
    const x = rgb(a);
    const y = rgb(b);
    return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }

  // Tinta y sombra compartidas por todas las escenas.
  const TEMAS = {
    claro: { tinta: "#3B2C29", sombra: "#4A3B45", noche: "#1C2645", fondo: "#3B2C29" },
    oscuro: { tinta: "#0E1222", sombra: "#151B36", noche: "#1C2645", fondo: "#0E1222" }
  };

  // Materiales de la ciudad, iguales en el mapa y en los interiores.
  const C = {
    asfalto: "#8F8B95",
    rayas: "#F3EDE2",
    banqueta: "#DCD3C4",
    pasto: "#A4C07A",
    pastoOscuro: "#8DAD66",
    copa: "#7FA75B",
    copaLuz: "#A6C873",
    tronco: "#7B5B45",
    vidrio: "#A7C4D3",
    vidrioBrillo: "#E3EEF2",
    luzVentana: "#FFD98A",
    marco: "#F4EEE3",
    techo: "#BDB3A6",
    tierra: "#CDA772",
    madera: "#C79C6B",
    maderaOscura: "#8E6447",
    flor: "#E9A3B2",
    flor2: "#F2C46B",
    fuego: "#F08A2C",
    muros: ["#E7D7BD", "#D7A386", "#C9876A", "#B8C3AE", "#A3B5C4", "#E3C999", "#CBB6A6", "#D9B9A9"]
  };

  // Marca de cada negocio.
  const NC = { crema: "#F7F3EB", cafe: "#392B24", oro: "#C5AC81", rosa: "#E9C6BF", salvia: "#8E9B78", nogal: "#4A3328", madera: "#E2C29C" };
  const LF = { marino: "#0E1A30", acero: "#7D8794", aceroClaro: "#CBD1D8", azul: "#1546A0", oro: "#D9A02E", concreto: "#B9BEC4" };

  function azar(semilla) {
    let s = semilla >>> 0;
    return () => {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function envolvente(puntos) {
    const p = [...puntos].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const abajo = [];
    for (const q of p) {
      while (abajo.length >= 2 && cruz(abajo[abajo.length - 2], abajo[abajo.length - 1], q) <= 0) abajo.pop();
      abajo.push(q);
    }
    const arriba = [];
    for (const q of p.slice().reverse()) {
      while (arriba.length >= 2 && cruz(arriba[arriba.length - 2], arriba[arriba.length - 1], q) <= 0) arriba.pop();
      arriba.push(q);
    }
    return abajo.slice(0, -1).concat(arriba.slice(0, -1));
  }

  // ---------- Pincel ----------

  function crearPincel(raiz, { A, ox, oy, tema, noche }) {
    const T = TEMAS[tema];
    const defs = document.createElementNS(NS, "defs");
    raiz.append(defs);
    const gradientes = new Map();
    const L = { A, T, noche, capa: raiz };

    L.p = (x, y, z = 0) => [ox + (x - y) * A, oy + (x + y) * A / 2 - z * A];
    // De noche todo baja hacia el azul; las luces no.
    L.c = (color) => noche ? mezcla(color, T.noche, 0.5 * noche) : color;
    L.cara = (color, lado) => {
      const base = L.c(color);
      if (lado === "izq") return mezcla(base, T.sombra, 0.13);
      if (lado === "der") return mezcla(base, T.sombra, 0.26);
      return base;
    };

    L.el = (tag, attrs, padre = L.capa) => {
      const e = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, v);
      padre.append(e);
      return e;
    };
    L.grupo = (attrs = {}) => {
      const g = L.el("g", attrs);
      const anterior = L.capa;
      L.capa = g;
      return () => { L.capa = anterior; };
    };

    const linea = (o) => o.linea === false ? "none" : (o.trazo || T.tinta);
    const fmt = (pares) => pares.map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1)).join(" ");

    L.poli2 = (pares, color, o = {}) => L.el("polygon", {
      points: fmt(pares),
      fill: color === "none" ? "none" : o.luz ? color : L.cara(color, o.lado),
      stroke: linea(o),
      "stroke-width": o.grosor ?? 1.25,
      "stroke-linejoin": "round",
      opacity: o.opacidad,
      "fill-opacity": o.relleno
    }, o.padre);
    L.poli = (lista, color, o = {}) => L.poli2(lista.map((q) => L.p(...q)), color, o);
    L.linea = (a, b, o = {}) => {
      const [x1, y1] = L.p(...a);
      const [x2, y2] = L.p(...b);
      return L.el("line", {
        x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1),
        stroke: o.color ? (o.luz ? o.color : L.c(o.color)) : T.tinta,
        "stroke-width": o.grosor ?? 1.2, "stroke-linecap": "round", opacity: o.opacidad,
        "stroke-dasharray": o.guiones
      });
    };

    L.caja = (x, y, z, w, d, h, color, o = {}) => {
      const x1 = x + w;
      const y1 = y + d;
      const z1 = z + h;
      if (!o.sinIzq) L.poli([[x, y1, z], [x1, y1, z], [x1, y1, z1], [x, y1, z1]], o.izq || color, { ...o, lado: "izq" });
      if (!o.sinDer) L.poli([[x1, y, z], [x1, y1, z], [x1, y1, z1], [x1, y, z1]], o.der || color, { ...o, lado: "der" });
      if (!o.sinArriba) L.poli([[x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1]], o.arriba || color, { ...o, lado: "arriba" });
    };

    // Caras: { eje: "y", en: Y } es la cara izquierda (plano y = Y, u sobre x);
    // { eje: "x", en: X } es la cara derecha (plano x = X, u sobre y).
    L.enCara = (cara, u, z) => cara.eje === "y" ? [u, cara.en, z] : [cara.en, u, z];
    L.ladoDe = (cara) => cara.eje === "y" ? "izq" : "der";
    L.rect = (cara, u0, z0, u1, z1, color, o = {}) => L.poli(
      [L.enCara(cara, u0, z0), L.enCara(cara, u1, z0), L.enCara(cara, u1, z1), L.enCara(cara, u0, z1)],
      color, { lado: L.ladoDe(cara), ...o }
    );
    L.forma = (cara, pares, color, o = {}) => L.poli(pares.map(([u, z]) => L.enCara(cara, u, z)), color, { lado: L.ladoDe(cara), ...o });

    L.texto = (cara, u, z, texto, o = {}) => {
      const [sx, sy] = L.p(...L.enCara(cara, u, z));
      const m = cara.eje === "y" ? "1 0.5 0 1" : "1 -0.5 0 1";
      const t = L.el("text", {
        transform: `matrix(${m} ${sx.toFixed(1)} ${sy.toFixed(1)})`,
        "text-anchor": o.ancla || "middle",
        "dominant-baseline": "central",
        "font-family": o.fuente || "'Segoe UI', system-ui, sans-serif",
        "font-size": o.tam || 16,
        "font-weight": o.peso || 800,
        "font-style": o.estilo,
        "letter-spacing": o.espaciado,
        fill: o.luz ? o.color : L.c(o.color || "#FFFFFF")
      });
      t.textContent = texto;
      return t;
    };

    L.circulo = (x, y, z, r, color, o = {}) => {
      const [cx, cy] = L.p(x, y, z);
      return L.el("circle", {
        cx: (cx + (o.dx || 0)).toFixed(1), cy: (cy + (o.dy || 0)).toFixed(1), r: (r * (o.px ? 1 : A)).toFixed(1),
        fill: o.luz ? color : L.cara(color, o.lado), stroke: linea(o), "stroke-width": o.grosor ?? 1.25, opacity: o.opacidad
      });
    };

    L.cilindro = (base, eje, r, largo, color, o = {}) => {
      const anillo = (t) => Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        const c = Math.cos(a) * r;
        const s = Math.sin(a) * r;
        const [x, y, z] = base;
        if (eje === "z") return L.p(x + c, y + s, z + t);
        if (eje === "x") return L.p(x + t, y + c, z + s);
        return L.p(x + c, y + t, z + s);
      });
      const inicio = anillo(0);
      const fin = anillo(largo);
      L.poli2(envolvente([...inicio, ...fin]), color, { ...o, lado: eje === "x" ? "izq" : eje === "y" ? "der" : "izq" });
      L.poli2(fin, o.tapa || color, { ...o, lado: eje === "z" ? "arriba" : eje === "x" ? "der" : "izq" });
    };

    L.brillo = (x, y, z, r, color, opacidad = 0.6) => {
      if (!gradientes.has(color)) {
        const id = "brillo-" + raiz.dataset.escena + "-" + gradientes.size;
        const g = L.el("radialGradient", { id }, defs);
        L.el("stop", { offset: "0%", "stop-color": color, "stop-opacity": 1 }, g);
        L.el("stop", { offset: "45%", "stop-color": color, "stop-opacity": 0.45 }, g);
        L.el("stop", { offset: "100%", "stop-color": color, "stop-opacity": 0 }, g);
        gradientes.set(color, id);
      }
      const [cx, cy] = L.p(x, y, z);
      return L.el("circle", {
        cx: cx.toFixed(1), cy: cy.toFixed(1), r: (r * A).toFixed(1),
        fill: `url(#${gradientes.get(color)})`, opacity: opacidad, style: "mix-blend-mode: screen", "pointer-events": "none"
      });
    };

    L.chispa = (x, y, z, r, color) => {
      const [cx, cy] = L.p(x, y, z);
      const pares = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const rr = (i % 2 ? 0.32 : i % 4 ? 0.7 : 1) * r * A;
        return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
      });
      L.brillo(x, y, z, r * 3.2, color, 0.75);
      L.poli2(pares, color, { luz: true, grosor: 1 });
      L.el("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: (r * A * 0.22).toFixed(1), fill: "#FFF6D8" });
    };

    L.sombraSuelo = (x, y, z, w, d, o = {}) => L.poli(
      [[x + 0.15, y + 0.2, z], [x + w + 0.35, y + 0.2, z], [x + w + 0.35, y + d + 0.1, z], [x + 0.15, y + d + 0.1, z]],
      T.sombra, { luz: true, linea: false, opacidad: o.opacidad ?? 0.16 }
    );

    return L;
  }

  // ---------- Orden de dibujo ----------

  function crearEscena(L) {
    const fondo = [];
    const objetos = [];
    const puntosZona = {};
    let zona = null;
    const E = {
      zona(nombre) { zona = nombre; },
      fondo(fn) { fondo.push(fn); },
      puntos(nombre, lista) { (puntosZona[nombre] ||= []).push(...lista.map((q) => L.p(...q))); },
      objeto(x, y, z, w, d, h, fn) { objetos.push({ x, y, z, w, d, h, fn, zona, i: objetos.length }); },
      caja(x, y, z, w, d, h, color, o) { E.objeto(x, y, z, w, d, h, () => L.caja(x, y, z, w, d, h, color, o)); },
      pintar() {
        for (const fn of fondo) fn();
        for (const ob of objetos) {
          const esquinas = [];
          for (const x of [ob.x, ob.x + ob.w]) for (const y of [ob.y, ob.y + ob.d]) for (const z of [ob.z, ob.z + ob.h]) esquinas.push(L.p(x, y, z));
          ob.esquinas = esquinas;
          ob.caja2 = [Math.min(...esquinas.map((q) => q[0])), Math.min(...esquinas.map((q) => q[1])), Math.max(...esquinas.map((q) => q[0])), Math.max(...esquinas.map((q) => q[1]))];
          ob.prof = ob.x + ob.w / 2 + ob.y + ob.d / 2 + ob.z * 0.5;
          if (ob.zona) (puntosZona[ob.zona] ||= []).push(...esquinas);
        }
        const e = 0.001;
        const antes = (a, b) => {
          if (a.x + a.w <= b.x + e) return true;
          if (b.x + b.w <= a.x + e) return false;
          if (a.y + a.d <= b.y + e) return true;
          if (b.y + b.d <= a.y + e) return false;
          if (a.z + a.h <= b.z + e) return true;
          if (b.z + b.h <= a.z + e) return false;
          return a.prof < b.prof;
        };
        const n = objetos.length;
        const despues = objetos.map(() => []);
        const grado = new Array(n).fill(0);
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            const a = objetos[i].caja2;
            const b = objetos[j].caja2;
            if (a[2] <= b[0] + 0.5 || b[2] <= a[0] + 0.5 || a[3] <= b[1] + 0.5 || b[3] <= a[1] + 0.5) continue;
            if (antes(objetos[i], objetos[j])) { despues[i].push(j); grado[j]++; } else { despues[j].push(i); grado[i]++; }
          }
        }
        const listos = [];
        for (let i = 0; i < n; i++) if (!grado[i]) listos.push(i);
        const hecho = new Array(n).fill(false);
        let pintados = 0;
        while (pintados < n) {
          let k;
          if (listos.length) {
            listos.sort((a, b) => objetos[a].prof - objetos[b].prof || a - b);
            k = listos.shift();
          } else {
            k = objetos.findIndex((_, i) => !hecho[i]);
          }
          if (hecho[k]) continue;
          hecho[k] = true;
          pintados++;
          objetos[k].fn();
          for (const j of despues[k]) if (--grado[j] === 0 && !hecho[j]) listos.push(j);
        }
        const zonas = {};
        for (const [nombre, puntos] of Object.entries(puntosZona)) {
          zonas[nombre] = envolvente(puntos).map(([x, y]) => [
            Math.round(Math.min(ANCHO, Math.max(0, x))),
            Math.round(Math.min(ALTO, Math.max(0, y)))
          ]);
        }
        return zonas;
      }
    };
    return E;
  }

  // ---------- Piezas compartidas ----------

  function arbol(L, E, x, y, o = {}) {
    const alto = o.alto ?? 1.9;
    const r = o.r ?? 0.62;
    E.objeto(x - 0.3, y - 0.3, 0.1, 0.6, 0.6, alto, () => {
      L.sombraSuelo(x - 0.35, y - 0.25, 0.1, 0.7, 0.45, { opacidad: 0.2 });
      L.caja(x - 0.06, y - 0.06, 0.1, 0.12, 0.12, alto * 0.45, C.tronco);
      const bolas = [[0, 0, 1], [-0.45, 0.18, 0.72], [0.45, 0.2, 0.74], [0.05, -0.42, 0.8]];
      const z = 0.1 + alto * 0.68;
      const [cx, cy] = L.p(x, y, z);
      const R = r * L.A;
      for (const [dx, dy, k] of bolas) L.el("circle", { cx: cx + dx * R, cy: cy + dy * R, r: R * k, fill: "none", stroke: L.T.tinta, "stroke-width": 2.6 });
      for (const [dx, dy, k] of bolas) L.el("circle", { cx: cx + dx * R, cy: cy + dy * R, r: R * k, fill: L.cara(o.color || C.copa, "der") });
      L.el("circle", { cx: cx - R * 0.22, cy: cy - R * 0.28, r: R * 0.68, fill: L.c(o.color ? mezcla(o.color, "#FFFFFF", 0.25) : C.copaLuz) });
      L.el("circle", { cx: cx - R * 0.42, cy: cy - R * 0.45, r: R * 0.22, fill: L.c("#FFFFFF"), opacity: 0.18 });
    });
  }

  function planta(L, E, x, y, z, o = {}) {
    const r = o.r ?? 0.32;
    const maceta = o.maceta || "#D9CBB8";
    E.objeto(x - r, y - r, z, r * 2, r * 2, (o.alto ?? 0.9) + r, () => {
      L.cilindro([x, y, z], "z", r * 0.55, 0.36, maceta, { tapa: mezcla(maceta, "#000000", 0.2) });
      const [cx, cy] = L.p(x, y, z + 0.36 + (o.alto ?? 0.9) * 0.45);
      const R = r * L.A;
      const hojas = [[0, 0, 0.8], [-0.6, 0.25, 0.55], [0.6, 0.25, 0.55], [0, -0.6, 0.6], [-0.35, -0.3, 0.5], [0.4, -0.35, 0.5]];
      for (const [dx, dy, k] of hojas) L.el("ellipse", { cx: cx + dx * R, cy: cy + dy * R, rx: R * k, ry: R * k * 0.8, fill: "none", stroke: L.T.tinta, "stroke-width": 2.4 });
      for (const [dx, dy, k] of hojas) L.el("ellipse", { cx: cx + dx * R, cy: cy + dy * R, rx: R * k, ry: R * k * 0.8, fill: L.cara(o.color || "#6E9A55", "der") });
      L.el("ellipse", { cx: cx - R * 0.2, cy: cy - R * 0.3, rx: R * 0.5, ry: R * 0.4, fill: L.c("#93BA6B") });
      if (o.flores) {
        for (const [dx, dy] of [[-0.4, -0.2], [0.3, -0.5], [0.5, 0.1], [-0.1, 0.25], [0.05, -0.7]]) {
          L.el("circle", { cx: cx + dx * R, cy: cy + dy * R, r: R * 0.2, fill: L.c(o.flores), stroke: L.T.tinta, "stroke-width": 0.8 });
        }
      }
    });
  }

  function farol(L, E, x, y, o = {}) {
    const alto = o.alto ?? 1.5;
    E.objeto(x - 0.08, y - 0.08, 0.1, 0.16, 0.16, alto + 0.2, () => {
      L.caja(x - 0.03, y - 0.03, 0.1, 0.06, 0.06, alto, "#4D4A52");
      L.caja(x - 0.08, y - 0.08, 0.1 + alto, 0.16, 0.16, 0.14, "#4D4A52", { arriba: C.luzVentana });
      if (L.noche) L.brillo(x, y, alto, 1.3, "#FFD98A", 0.75);
    });
  }

  function banca(L, E, x, y, eje) {
    const w = eje === "x" ? 0.8 : 0.24;
    const d = eje === "x" ? 0.24 : 0.8;
    E.objeto(x, y, 0.1, w, d, 0.45, () => {
      L.caja(x, y, 0.1, w, d, 0.22, "#4D4A52", { sinArriba: true });
      L.caja(x, y, 0.32, w, d, 0.06, C.madera);
      if (eje === "x") L.caja(x, y, 0.38, w, 0.05, 0.18, C.madera);
      else L.caja(x, y, 0.38, 0.05, d, 0.18, C.madera);
    });
  }

  function ventana(L, cara, u0, z0, u1, z1, o = {}) {
    const marco = o.marco || C.marco;
    L.rect(cara, u0 - 0.05, z0 - 0.05, u1 + 0.05, z1 + 0.05, marco, { grosor: 1 });
    const encendida = L.noche && o.encendida;
    L.rect(cara, u0, z0, u1, z1, encendida ? C.luzVentana : o.vidrio || C.vidrio, { luz: encendida, grosor: 0.8 });
    if (!encendida) {
      const du = (u1 - u0);
      L.forma(cara, [[u0 + du * 0.15, z0], [u0 + du * 0.45, z0], [u0 + du * 0.85, z1], [u0 + du * 0.55, z1]], C.vidrioBrillo, { linea: false, opacidad: 0.55 });
    } else {
      const [mu, mz] = [(u0 + u1) / 2, (z0 + z1) / 2];
      L.brillo(...L.enCara(cara, mu, mz), 0.7, "#FFC870", 0.35);
    }
    if (o.cruz) {
      const um = (u0 + u1) / 2;
      L.linea(L.enCara(cara, um, z0), L.enCara(cara, um, z1), { color: marco, grosor: 1.6 });
    }
  }

  function toldo(L, cara, u0, u1, z, vuelo, colores) {
    const n = Math.max(2, Math.round((u1 - u0) / 0.16));
    const paso = (u1 - u0) / n;
    const fuera = cara.eje === "y" ? { eje: "y", en: cara.en + vuelo } : { eje: "x", en: cara.en + vuelo };
    for (let i = 0; i < n; i++) {
      const a = u0 + i * paso;
      const b = a + paso;
      const color = colores[i % colores.length];
      L.poli([L.enCara(cara, a, z), L.enCara(cara, b, z), L.enCara(fuera, b, z - vuelo * 0.85), L.enCara(fuera, a, z - vuelo * 0.85)], color, { lado: "arriba", grosor: 0.9 });
    }
    L.rect(fuera, u0, z - vuelo * 0.85 - 0.14, u1, z - vuelo * 0.85, colores[0], { grosor: 1 });
  }

  function vestido(L, cara, u, z0, alto, color, o = {}) {
    L.linea(L.enCara(cara, u, z0 - 0.12), L.enCara(cara, u, z0), { color: "#6B5A4E", grosor: 1.4 });
    L.forma(cara, [
      [u - 0.05, z0 + alto], [u + 0.05, z0 + alto], [u + 0.07, z0 + alto * 0.82], [u + 0.045, z0 + alto * 0.6],
      [u + (o.vuelo ?? 0.2), z0], [u - (o.vuelo ?? 0.2), z0], [u - 0.045, z0 + alto * 0.6], [u - 0.07, z0 + alto * 0.82]
    ], color, { grosor: 1, luz: o.luz });
  }

  function cartel(L, cara, u, z, texto, o) {
    L.texto(cara, u, z, texto, o);
  }

  // ---------- Mapa ----------

  function mapa(L, E) {
    const PASO = 5;
    const MEDIA = 1.8;
    const visibles = [];
    for (let i = -5; i <= 5; i++) {
      for (let j = -5; j <= 5; j++) {
        if (i + j < -4 || i + j > 4 || Math.abs(i - j) > 4) continue;
        visibles.push([i, j]);
      }
    }
    const centro = (k) => 20 + PASO * k;
    const parques = new Set(["1,0", "0,1", "1,1", "-1,2", "2,-1"]);

    E.fondo(() => {
      L.el("rect", { x: 0, y: 0, width: ANCHO, height: ALTO, fill: L.c(C.asfalto) });
      // Rayas de las calles.
      for (let k = -6; k <= 5; k++) {
        const r = centro(k) + PASO / 2;
        for (let t = -12; t < 52; t += 1.1) {
          const enCruce = ((t - 20 + 100 * PASO) % PASO + PASO) % PASO;
          if (enCruce > PASO - 2.4 + 0.6 && enCruce < PASO - 0.6) continue;
          L.poli([[t, r - 0.04, 0], [t + 0.5, r - 0.04, 0], [t + 0.5, r + 0.04, 0], [t, r + 0.04, 0]], C.rayas, { linea: false, opacidad: 0.85 });
          L.poli([[r - 0.04, t, 0], [r + 0.04, t, 0], [r + 0.04, t + 0.5, 0], [r - 0.04, t + 0.5, 0]], C.rayas, { linea: false, opacidad: 0.85 });
        }
      }
      // Pasos peatonales alrededor de los tres negocios.
      const cebra = (x0, y0, eje) => {
        for (let s = 0; s < 1.4; s += 0.24) {
          if (eje === "x") L.poli([[x0, y0 + s, 0], [x0 + 0.55, y0 + s, 0], [x0 + 0.55, y0 + s + 0.12, 0], [x0, y0 + s + 0.12, 0]], C.rayas, { linea: false });
          else L.poli([[x0 + s, y0, 0], [x0 + s + 0.12, y0, 0], [x0 + s + 0.12, y0 + 0.55, 0], [x0 + s, y0 + 0.55, 0]], C.rayas, { linea: false });
        }
      };
      for (const [i, j] of [[0, 0], [-1, 1], [1, -1], [0, 1], [1, 0]]) {
        const cx = centro(i);
        const cy = centro(j);
        cebra(cx + MEDIA - 0.75, cy + MEDIA + 0.03, "x");
        cebra(cx + MEDIA + 0.03, cy + MEDIA - 0.75, "y");
      }
      // Banquetas.
      for (const [i, j] of visibles) {
        const cx = centro(i);
        const cy = centro(j);
        L.caja(cx - MEDIA, cy - MEDIA, 0, MEDIA * 2, MEDIA * 2, 0.1, C.banqueta, { grosor: 1.1 });
        for (let s = -MEDIA + 0.6; s < MEDIA; s += 0.6) {
          L.linea([cx + s, cy + MEDIA - 0.3, 0.1], [cx + s, cy + MEDIA, 0.1], { color: "#BEB3A2", grosor: 0.7 });
          L.linea([cx + MEDIA - 0.3, cy + s, 0.1], [cx + MEDIA, cy + s, 0.1], { color: "#BEB3A2", grosor: 0.7 });
        }
      }
    });

    for (const [i, j] of visibles) {
      const cx = centro(i);
      const cy = centro(j);
      const clave = i + "," + j;
      const r = azar((i + 11) * 97 + (j + 13) * 7919);
      if (i === 0 && j === 0) nancyExterior(L, E, cx, cy);
      else if (i === -1 && j === 1) lafraExterior(L, E, cx, cy);
      else if (i === 1 && j === -1) lifioreExterior(L, E, cx, cy);
      else if (parques.has(clave)) parque(L, E, cx, cy, i, j, r);
      else manzana(L, E, cx, cy, i + j, r);
    }

    // Árboles y faroles de banqueta junto a los negocios.
    E.zona(null);
    for (const [i, j] of [[0, 0], [-1, 1], [1, -1]]) {
      const cx = centro(i);
      const cy = centro(j);
      farol(L, E, cx + MEDIA - 0.15, cy + MEDIA - 0.15);
      arbol(L, E, cx - MEDIA + 0.15, cy + MEDIA - 0.12, { alto: 1.6, r: 0.46 });
      arbol(L, E, cx + MEDIA - 0.12, cy - MEDIA + 0.15, { alto: 1.6, r: 0.46 });
    }
  }

  function manzana(L, E, cx, cy, frente, r) {
    E.zona(null);
    const pisosMax = frente <= -2 ? 5 : frente === -1 ? 3 : frente === 0 ? 3 : 2;
    const pisosMin = frente <= -2 ? 3 : frente === -1 ? 2 : frente === 0 ? 2 : 1;
    const lote = 1.5;
    const partir = r() < 0.6;
    const piezas = partir
      ? (r() < 0.5
        ? [[cx - lote, cy - lote, lote * 2, lote - 0.05], [cx - lote, cy + 0.05, lote * 2, lote - 0.05]]
        : [[cx - lote, cy - lote, lote - 0.05, lote * 2], [cx + 0.05, cy - lote, lote - 0.05, lote * 2]])
      : [[cx - lote, cy - lote, lote * 2, lote * 2]];
    for (const [x, y, w, d] of piezas) {
      const pisos = pisosMin + Math.floor(r() * (pisosMax - pisosMin + 1));
      const color = C.muros[Math.floor(r() * C.muros.length)];
      edificio(L, E, x, y, w, d, pisos, color, r);
    }
  }

  function edificio(L, E, x, y, w, d, pisos, color, r) {
    const alto = pisos * 0.82 + 0.25;
    const z = 0.1;
    const tienda = r() < 0.7;
    const toldoColor = ["#B5524A", "#4F7A6A", "#C98F3E", "#55627E"][Math.floor(r() * 4)];
    const luces = Array.from({ length: 80 }, () => r() < 0.45);
    E.objeto(x, y, z, w, d, alto + 0.3, () => {
      L.sombraSuelo(x, y, z, w, d);
      L.caja(x, y, z, w, d, alto, color);
      // Remate del techo.
      L.caja(x, y, z + alto, w, d, 0.12, mezcla(color, "#FFFFFF", 0.2), { arriba: C.techo });
      L.poli([[x + 0.15, y + 0.15, z + alto + 0.12], [x + w - 0.15, y + 0.15, z + alto + 0.12], [x + w - 0.15, y + d - 0.15, z + alto + 0.12], [x + 0.15, y + d - 0.15, z + alto + 0.12]], mezcla(C.techo, "#000000", 0.12), { grosor: 0.8 });
      if (r() < 0.6) L.caja(x + w * 0.55, y + d * 0.3, z + alto + 0.12, 0.4, 0.4, 0.28, "#D7D3CC");
      let n = 0;
      for (const cara of [{ eje: "y", en: y + d, desde: x, hasta: x + w }, { eje: "x", en: x + w, desde: y, hasta: y + d }]) {
        const largo = cara.hasta - cara.desde;
        const columnas = Math.max(1, Math.floor(largo / 0.62));
        const paso = largo / columnas;
        for (let p = 0; p < pisos; p++) {
          const z0 = z + 0.3 + p * 0.82;
          if (p === 0 && tienda) continue;
          for (let k = 0; k < columnas; k++) {
            const u = cara.desde + k * paso + paso * 0.28;
            ventana(L, cara, u, z0, u + paso * 0.44, z0 + 0.46, { encendida: luces[n++ % luces.length] });
          }
        }
        if (tienda) {
          L.rect(cara, cara.desde + 0.15, z + 0.05, cara.hasta - 0.15, z + 0.72, L.noche ? C.luzVentana : "#7E95A3", { luz: Boolean(L.noche), grosor: 1 });
          if (L.noche) L.brillo(...L.enCara(cara, (cara.desde + cara.hasta) / 2, z + 0.4), 1.2, "#FFC870", 0.4);
          toldo(L, cara, cara.desde + 0.12, cara.hasta - 0.12, z + 0.9, 0.3, [toldoColor, "#F3EDE2"]);
        }
      }
    });
  }

  function parque(L, E, cx, cy, i, j, r) {
    E.zona(null);
    E.fondo(() => {
      L.caja(cx - 1.5, cy - 1.5, 0.1, 3, 3, 0.05, C.pasto, { grosor: 1 });
      L.poli([[cx - 0.18, cy - 1.5, 0.15], [cx + 0.18, cy - 1.5, 0.15], [cx + 0.18, cy + 1.5, 0.15], [cx - 0.18, cy + 1.5, 0.15]], "#E4D7BE", { linea: false });
      L.poli([[cx - 1.5, cy - 0.18, 0.15], [cx + 1.5, cy - 0.18, 0.15], [cx + 1.5, cy + 0.18, 0.15], [cx - 1.5, cy + 0.18, 0.15]], "#E4D7BE", { linea: false });
    });
    if (i === 1 && j === 1) {
      E.objeto(cx - 0.6, cy - 0.6, 0.15, 1.2, 1.2, 0.6, () => {
        L.cilindro([cx, cy, 0.15], "z", 0.55, 0.25, "#D8CFC0", { tapa: "#8CC3D6" });
        L.cilindro([cx, cy, 0.4], "z", 0.12, 0.3, "#D8CFC0");
      });
    }
    // Árboles lejos de la esquina de atrás para no tapar a los negocios.
    const lugares = [[1.05, 1.05], [-1.05, 1.05], [1.05, -1.05]];
    for (const [dx, dy] of lugares) {
      if (i === 1 && j === 1 && dx > 0 && dy > 0) continue;
      arbol(L, E, cx + dx, cy + dy, { alto: 1.5 + r() * 0.5, r: 0.5 + r() * 0.12 });
    }
    banca(L, E, cx + 0.3, cy - 0.7, "y");
    banca(L, E, cx - 0.95, cy + 0.3, "x");
    farol(L, E, cx + 0.3, cy + 0.3, { alto: 1.2 });
  }

  function nancyExterior(L, E, cx, cy) {
    E.zona("nancy");
    const x = cx - 1.5;
    const y = cy - 1.5;
    const w = 3;
    const d = 3;
    const z = 0.1;
    const alto = 4.1;
    E.objeto(x, y, z, w, d, alto + 0.55, () => {
      L.sombraSuelo(x, y, z, w, d, { opacidad: 0.22 });
      L.caja(x, y, z, w, d, alto, NC.crema);
      const caras = [{ eje: "y", en: y + d, desde: x, hasta: x + w }, { eje: "x", en: x + w, desde: y, hasta: y + d }];
      for (const cara of caras) {
        const { desde, hasta } = cara;
        // Planta baja: aparadores con zócalo café.
        L.rect(cara, desde, z, hasta, z + 0.18, NC.cafe);
        for (let k = 0; k < 3; k++) {
          const u0 = desde + 0.18 + k * 0.94;
          L.rect(cara, u0, z + 0.18, u0 + 0.76, z + 1.05, NC.cafe, { grosor: 1 });
          L.rect(cara, u0 + 0.06, z + 0.22, u0 + 0.7, z + 1.0, L.noche ? "#FFD28A" : "#6F6058", { luz: Boolean(L.noche), grosor: 0.8 });
          if (L.noche) L.brillo(...L.enCara(cara, u0 + 0.38, z + 0.6), 0.9, "#FFC870", 0.5);
          if (k === 1) {
            L.rect(cara, u0 + 0.22, z + 0.22, u0 + 0.54, z + 0.95, NC.cafe, { grosor: 1 });
            L.rect(cara, u0 + 0.26, z + 0.26, u0 + 0.5, z + 0.9, L.noche ? "#FFE3AA" : "#8D7C70", { luz: Boolean(L.noche), grosor: 0.6 });
          } else {
            vestido(L, cara, u0 + 0.38, z + 0.32, 0.55, NC.crema, { vuelo: 0.18 });
          }
          toldo(L, cara, u0 - 0.02, u0 + 0.78, z + 1.28, 0.28, [NC.cafe, NC.crema]);
        }
        // Cornisas.
        L.rect(cara, desde, z + 1.38, hasta, z + 1.5, NC.cafe);
        L.rect(cara, desde, z + 2.72, hasta, z + 2.82, NC.cafe);
        // Primer piso: vitrinas con vestidos.
        for (let k = 0; k < 2; k++) {
          const u0 = desde + 0.25 + k * 1.3;
          L.rect(cara, u0 - 0.06, z + 1.62, u0 + 1.16, z + 2.6, NC.oro, { grosor: 1 });
          L.rect(cara, u0, z + 1.68, u0 + 1.1, z + 2.54, L.noche ? "#FFE1A6" : "#EFE4D6", { luz: Boolean(L.noche), grosor: 0.8 });
          if (L.noche) L.brillo(...L.enCara(cara, u0 + 0.55, z + 2.1), 1, "#FFC870", 0.45);
          vestido(L, cara, u0 + 0.3, z + 1.78, 0.62, "#FFFFFF", { vuelo: 0.17 });
          vestido(L, cara, u0 + 0.8, z + 1.78, 0.62, k ? NC.rosa : "#F4EBDD", { vuelo: 0.17 });
        }
        // Segundo piso: ventanas de arco.
        for (let k = 0; k < 3; k++) {
          const u0 = desde + 0.32 + k * 0.92;
          const arco = (du) => Array.from({ length: 9 }, (_, a) => {
            const t = Math.PI - (a / 8) * Math.PI;
            return [u0 + 0.22 + Math.cos(t) * (0.22 + du), z + 3.5 + Math.sin(t) * (0.22 + du)];
          });
          L.forma(cara, [[u0 - 0.06, z + 2.96], [u0 + 0.5, z + 2.96], ...arco(0.06).reverse()], NC.oro, { grosor: 1 });
          L.forma(cara, [[u0, z + 3.02], [u0 + 0.44, z + 3.02], ...arco(0).reverse()], L.noche && k !== 1 ? C.luzVentana : C.vidrio, { grosor: 0.8, luz: L.noche && k !== 1 });
        }
      }
      // Remate y letrero.
      L.caja(x - 0.08, y - 0.08, z + alto, w + 0.16, d + 0.16, 0.5, NC.cafe);
      L.rect({ eje: "y", en: y + d + 0.08 }, x + 0.05, z + alto + 0.06, x + w + 0.03, z + alto + 0.09, NC.oro, { linea: false });
      L.rect({ eje: "x", en: x + w + 0.08 }, y + 0.05, z + alto + 0.06, y + d + 0.03, z + alto + 0.09, NC.oro, { linea: false });
      L.texto({ eje: "y", en: y + d + 0.08 }, x + w / 2 + 0.04, z + alto + 0.27, "Nancy Couture", { fuente: "Georgia, serif", estilo: "italic", tam: 21, peso: 700, color: NC.oro, luz: true });
      L.texto({ eje: "x", en: x + w + 0.08 }, y + d / 2, z + alto + 0.27, "NC", { fuente: "Georgia, serif", tam: 21, peso: 700, color: NC.oro, luz: true });
      L.poli([[x + 0.12, y + 0.12, z + alto + 0.5], [x + w - 0.04, y + 0.12, z + alto + 0.5], [x + w - 0.04, y + d - 0.04, z + alto + 0.5], [x + 0.12, y + d - 0.04, z + alto + 0.5]], "#CFC5B5", { grosor: 0.9 });
      L.caja(x + 2.0, y + 0.5, z + alto + 0.5, 0.55, 0.45, 0.32, "#E4E0DA");
      L.cilindro([x + 2.27, y + 0.95, z + alto + 0.5], "y", 0.12, 0.02, "#9A958F");
    });
  }

  function lafraExterior(L, E, cx, cy) {
    E.zona("lafra");
    const x = cx - 1.5;
    const y = cy - 1.2;
    const w = 3;
    const d = 2.7;
    const z = 0.1;
    const alto = 2.3;
    // Patio con perfiles de acero.
    E.objeto(x + 0.3, cy - 1.5, z, 1.6, 0.28, 0.35, () => {
      for (let k = 0; k < 4; k++) L.caja(x + 0.3, cy - 1.5 + k * 0.07, z + (k % 2) * 0.08, 1.6, 0.06, 0.07, LF.acero, { grosor: 0.8 });
    });
    E.objeto(x, y, z, w, d, alto + 0.95, () => {
      L.sombraSuelo(x, y, z, w, d, { opacidad: 0.22 });
      L.caja(x, y, z, w, d, alto, LF.aceroClaro);
      const izq = { eje: "y", en: y + d };
      const der = { eje: "x", en: x + w };
      // Lámina acanalada.
      for (let u = x + 0.12; u < x + w; u += 0.12) L.linea([u, y + d, z + 0.15], [u, y + d, z + alto - 0.05], { color: "#9AA3AE", grosor: 0.7 });
      for (let u = y + 0.12; u < y + d; u += 0.12) L.linea([x + w, u, z + 0.15], [x + w, u, z + alto - 0.05], { color: "#9AA3AE", grosor: 0.7 });
      // Estructura marino.
      L.rect(izq, x, z, x + w, z + 0.15, LF.marino);
      L.rect(der, y, z, y + d, z + 0.15, LF.marino);
      L.rect(izq, x, z + alto - 0.12, x + w, z + alto, LF.marino);
      L.rect(der, y, z + alto - 0.12, y + d, z + alto, LF.marino);
      for (const u of [x, x + 1.55, x + w - 0.1]) L.rect(izq, u, z, u + 0.1, z + alto, LF.marino);
      for (const u of [y, y + 1.3, y + d - 0.1]) L.rect(der, u, z, u + 0.1, z + alto, LF.marino);
      // Cortina abierta con la fragua adentro.
      const u0 = x + 0.18;
      const u1 = x + 1.42;
      L.rect(izq, u0, z + 0.15, u1, z + 1.6, "#1B2033", { luz: true });
      L.forma(izq, [[u0, z + 0.15], [u1, z + 0.15], [u1, z + 0.5], [u0 + 0.5, z + 0.9], [u0, z + 0.7]], "#3A2A2A", { linea: false, luz: true });
      L.brillo(u0 + 0.35, y + d, z + 0.55, 0.9, C.fuego, 0.85);
      L.forma(izq, [[u0 + 0.12, z + 0.15], [u0 + 0.6, z + 0.15], [u0 + 0.55, z + 0.42], [u0 + 0.17, z + 0.42]], "#5B5F6A", { grosor: 0.8 });
      L.forma(izq, [[u0 + 0.22, z + 0.42], [u0 + 0.5, z + 0.42], [u0 + 0.44, z + 0.62], [u0 + 0.28, z + 0.62]], C.fuego, { luz: true, grosor: 0.8 });
      L.chispa(u0 + 0.95, y + d, z + 0.75, 0.09, LF.oro);
      L.rect(izq, u0 - 0.04, z + 1.6, u1 + 0.04, z + 1.82, LF.acero, { grosor: 1 });
      for (let k = 1; k < 4; k++) L.linea([u0, y + d, z + 1.6 + k * 0.055], [u1, y + d, z + 1.6 + k * 0.055], { color: "#5E6773", grosor: 0.7 });
      // Puerta de oficina y ventanas altas.
      L.rect(izq, x + 1.75, z + 0.15, x + 2.3, z + 1.25, LF.azul, { grosor: 1 });
      L.rect(izq, x + 1.83, z + 0.7, x + 2.22, z + 1.15, L.noche ? C.luzVentana : C.vidrio, { luz: Boolean(L.noche), grosor: 0.7 });
      ventana(L, izq, x + 2.45, z + 0.7, x + 2.82, z + 1.25, { marco: LF.marino, encendida: true });
      for (let k = 0; k < 3; k++) ventana(L, der, y + 0.25 + k * 0.82, z + 1.45, y + 0.8 + k * 0.82, z + 1.95, { marco: LF.marino, encendida: k !== 1, cruz: true });
      for (let k = 0; k < 3; k++) ventana(L, der, y + 0.25 + k * 0.82, z + 0.45, y + 0.8 + k * 0.82, z + 1.0, { marco: LF.marino, encendida: k === 0 });
      // Techo de dientes de sierra con tragaluces.
      L.poli([[x, y, z + alto], [x + w, y, z + alto], [x + w, y + d, z + alto], [x, y + d, z + alto]], "#8C96A3", { grosor: 1 });
      for (let k = 0; k < 3; k++) {
        const y0 = y + 0.15 + k * 0.85;
        L.poli([[x + 0.12, y0, z + alto], [x + w - 0.12, y0, z + alto], [x + w - 0.12, y0, z + alto + 0.45], [x + 0.12, y0, z + alto + 0.45]], L.noche ? "#FFD28A" : C.vidrio, { lado: "izq", luz: Boolean(L.noche), grosor: 0.9 });
        L.poli([[x + 0.12, y0, z + alto + 0.45], [x + w - 0.12, y0, z + alto + 0.45], [x + w - 0.12, y0 + 0.75, z + alto], [x + 0.12, y0 + 0.75, z + alto]], LF.acero, { lado: "arriba", grosor: 1 });
        L.poli([[x + w - 0.12, y0, z + alto], [x + w - 0.12, y0 + 0.75, z + alto], [x + w - 0.12, y0, z + alto + 0.45]], LF.acero, { lado: "der", grosor: 1 });
      }
      // Letrero azul.
      L.caja(x + 0.45, y + d - 0.12, z + alto + 0.15, 2.1, 0.1, 0.7, LF.azul, { arriba: LF.marino, der: LF.marino });
      for (const u of [x + 0.7, x + 2.3]) L.caja(u, y + d - 0.1, z + alto, 0.06, 0.06, 0.18, LF.marino);
      L.texto({ eje: "y", en: y + d - 0.02 }, x + 1.5, z + alto + 0.5, "LAFRA", { tam: 25, peso: 900, color: "#FFFFFF", luz: true, espaciado: 2 });
      L.linea([x + 0.55, y + d - 0.02, z + alto + 0.24], [x + 2.45, y + d - 0.02, z + alto + 0.24], { color: LF.oro, grosor: 2, luz: true });
    });
  }

  function lifioreExterior(L, E, cx, cy) {
    E.zona("lifiore");
    const x0 = cx - 1.5;
    const y0 = cy - 1.5;
    const s = 3;
    E.fondo(() => {
      L.caja(x0, y0, 0.1, s, s, 0.04, C.tierra, { grosor: 1 });
      for (const [a, b] of [[0.6, 0.8], [1.9, 1.7], [1.2, 2.4], [2.4, 0.5]]) {
        L.poli([[x0 + a, y0 + b, 0.15], [x0 + a + 0.25, y0 + b, 0.15], [x0 + a + 0.25, y0 + b + 0.12, 0.15], [x0 + a, y0 + b + 0.12, 0.15]], "#B68F5C", { linea: false });
      }
    });
    const barda = (x, y, w, d) => E.objeto(x, y, 0.1, w, d, 0.75, () => {
      L.caja(x, y, 0.1, w, d, 0.75, C.madera, { arriba: "#D8B58A" });
      const cara = w > d ? { eje: "y", en: y + d } : { eje: "x", en: x + w };
      const [a, b] = w > d ? [x, x + w] : [y, y + d];
      for (let u = a + 0.22; u < b; u += 0.22) L.linea(L.enCara(cara, u, 0.12), L.enCara(cara, u, 0.83), { color: C.maderaOscura, grosor: 0.7 });
    });
    barda(x0, y0, s, 0.08);
    barda(x0, y0 + 0.08, 0.08, s - 0.08);
    barda(x0 + 0.08, y0 + s - 0.08, s - 0.08, 0.08);
    barda(x0 + s - 0.08, y0 + 0.08, 0.08, 1.15);
    barda(x0 + s - 0.08, y0 + 1.95, 0.08, s - 2.03);
    // Materiales.
    E.objeto(x0 + 0.5, y0 + 0.4, 0.14, 0.7, 0.5, 0.4, () => {
      for (let k = 0; k < 3; k++) L.caja(x0 + 0.5, y0 + 0.4, 0.14 + k * 0.13, 0.7, 0.5, 0.13, "#C47A5A", { grosor: 0.9 });
    });
    E.objeto(x0 + 1.5, y0 + 0.4, 0.14, 1.0, 0.3, 0.2, () => {
      for (let k = 0; k < 3; k++) L.cilindro([x0 + 1.5, y0 + 0.47 + k * 0.09, 0.2], "x", 0.05, 1.0, "#9AA0A8", { tapa: "#6E737A" });
    });
    // Macetas de flores: LIFIORE será florería.
    for (const [a, b, f] of [[2.6, 2.6, C.flor], [2.25, 2.6, C.flor2], [2.6, 2.25, "#C58FD1"]]) planta(L, E, x0 + a, y0 + b, 0.14, { r: 0.17, alto: 0.35, flores: f, maceta: "#C98A6A" });
    // Espectacular.
    const bx = x0 + 1.3;
    E.objeto(bx, y0 + 0.6, 0.14, 0.12, 2.0, 2.4, () => {
      for (const v of [y0 + 0.9, y0 + 2.2]) L.caja(bx + 0.02, v, 0.14, 0.08, 0.08, 1.2, "#5C5A63");
      L.caja(bx, y0 + 0.6, 1.25, 0.1, 2.0, 1.25, "#FFFFFF", { arriba: "#D9D4CB", izq: "#E8E3DA" });
      const cara = { eje: "x", en: bx + 0.1 };
      L.rect(cara, y0 + 0.68, 1.32, y0 + 2.52, 2.43, "#FBF6EE", { grosor: 0.8 });
      L.texto(cara, y0 + 1.6, 2.15, "PRÓXIMAMENTE", { tam: 8, peso: 800, color: "#5C5A63", espaciado: 0.5 });
      L.texto(cara, y0 + 1.6, 1.72, "LIFIORE", { tam: 22, peso: 900, color: "#8A4F7D" });
    });
  }

  // ---------- Interiores ----------

  const CUARTO = { W: 13, D: 10, H: 5.2 };

  function cuarto(L, E, o) {
    const { W, D, H } = CUARTO;
    E.fondo(() => {
      // Sombra del cuarto sobre el fondo.
      const huella = [[-0.3, D, -0.45], [W, D, -0.45], [W, -0.3, -0.45], [W, -0.3, 0]].map((q) => L.p(...q));
      L.poli2([L.p(-0.3, D, -0.45), ...huella].map(([x, y]) => [x + 16, y + 12]), L.T.tinta, { luz: true, linea: false, opacidad: 0.16 });
      L.caja(-0.3, -0.3, -0.45, W + 0.3, D + 0.3, 0.45, o.piso, { izq: o.losa, der: o.losa });
      o.dibujarPiso();
      // Muro del fondo a la derecha (plano y = 0) y muro de la izquierda (plano x = 0).
      L.caja(-0.3, -0.3, 0, W + 0.3, 0.3, H, o.muro, { izq: o.muroDer || o.muro, arriba: o.remate });
      L.caja(-0.3, 0, 0, 0.3, D, H, o.muro, { der: o.muroIzq || o.muro, arriba: o.remate });
      L.rect({ eje: "y", en: 0 }, 0, 0, W, 0.16, o.zocalo, { grosor: 1 });
      L.rect({ eje: "x", en: 0 }, 0, 0, D, 0.16, o.zocalo, { grosor: 1 });
      o.dibujarMuros();
    });
  }

  function entrepiso(L, E, o) {
    const { x0, x1, y1, z } = o;
    E.objeto(x0, 0, z, x1 - x0, y1, 0.25, () => {
      L.caja(x0, 0, z, x1 - x0, y1, 0.25, o.estructura, { arriba: o.piso });
      for (let k = 1; k < 8; k++) {
        const v = (y1 / 8) * k;
        L.linea([x0, v, z + 0.25], [x1, v, z + 0.25], { color: mezcla(o.piso, "#000000", 0.14), grosor: 0.7 });
      }
    });
    for (const [px, py] of [[x0, y1 - 0.16], [x1 - 0.16, y1 - 0.16], [x1 - 0.16, 1.2]]) E.caja(px, py, 0, 0.16, 0.16, z, o.estructura);
    const altoBarandal = 0.62;
    const barandal = (x, y, w, d) => E.objeto(x, y, z + 0.25, w, d, altoBarandal, () => {
      const cara = w > d ? { eje: "y", en: y + d } : { eje: "x", en: x + w };
      const [a, b] = w > d ? [x, x + w] : [y, y + d];
      if (o.vidrio) {
        L.rect(cara, a, z + 0.25, b, z + 0.25 + altoBarandal, "#CFE6EA", { relleno: 0.45, grosor: 1 });
        L.forma(cara, [[a + 0.3, z + 0.3], [a + 0.9, z + 0.3], [a + 1.3, z + 0.82], [a + 0.7, z + 0.82]], "#FFFFFF", { linea: false, opacidad: 0.35 });
      } else {
        for (let u = a + 0.4; u < b; u += 0.4) L.linea(L.enCara(cara, u, z + 0.25), L.enCara(cara, u, z + 0.25 + altoBarandal), { color: o.estructura, grosor: 1.6 });
        L.linea(L.enCara(cara, a, z + 0.55), L.enCara(cara, b, z + 0.55), { color: o.estructura, grosor: 1.3 });
      }
      L.caja(x, y, z + 0.25 + altoBarandal, w, d, 0.07, o.pasamanos);
    });
    barandal(x0, y1 - 0.06, x1 - x0, 0.06);
    barandal(x1 - 0.06, 1.2, 0.06, y1 - 1.2);
    // Escalera junto al muro del fondo.
    const n = 8;
    const paso = 0.3;
    E.objeto(x1, 0, 0, n * paso, 1.0, z + 0.25, () => {
      for (let k = 0; k < n; k++) {
        const alto = (z + 0.25) * (1 - k / n);
        L.caja(x1 + k * paso, 0, 0, paso, 1.0, alto, o.escalon, { arriba: o.huella, izq: o.estructura });
      }
    });
  }

  function mesa(L, E, x, y, w, d, h, cubierta, patas, encima) {
    E.objeto(x, y, 0, w, d, h + 0.05, () => {
      L.sombraSuelo(x, y, 0, w, d, { opacidad: 0.12 });
      const g = 0.08;
      for (const [px, py] of [[x + 0.05, y + 0.05], [x + w - g - 0.05, y + 0.05], [x + 0.05, y + d - g - 0.05], [x + w - g - 0.05, y + d - g - 0.05]]) L.caja(px, py, 0, g, g, h - 0.08, patas);
      L.caja(x, y, h - 0.08, w, d, 0.08, cubierta);
      if (encima) encima(h);
    });
  }

  function silla(L, E, x, y, z, color, respaldo) {
    E.objeto(x, y, z, 0.45, 0.45, 0.95, () => {
      L.caja(x + 0.18, y + 0.18, z, 0.08, 0.08, 0.4, "#4D4A52");
      L.caja(x, y, z + 0.38, 0.45, 0.45, 0.1, color);
      if (respaldo === "x") L.caja(x, y, z + 0.48, 0.09, 0.45, 0.45, color);
      else L.caja(x, y, z + 0.48, 0.45, 0.09, 0.45, color);
    });
  }

  function perchero(L, E, x, y, largo, colores, o = {}) {
    const alto = o.alto ?? 1.6;
    E.objeto(x, y - 0.22, 0, largo, 0.44, alto + 0.05, () => {
      for (const px of [x, x + largo - 0.06]) {
        L.caja(px - 0.12, y - 0.2, 0, 0.3, 0.06, 0.05, o.metal || "#8A8C93");
        L.caja(px, y - 0.03, 0, 0.06, 0.06, alto, o.metal || "#8A8C93");
      }
      L.caja(x, y - 0.03, alto - 0.04, largo, 0.06, 0.05, o.metal || "#8A8C93");
      let k = 0;
      for (let u = x + 0.15; u < x + largo - 0.15; u += 0.15) {
        const color = colores[k++ % colores.length];
        const largoPrenda = 0.75 + ((k * 37) % 5) * 0.06;
        L.caja(u, y - 0.18, alto - 0.12 - largoPrenda, 0.1, 0.36, largoPrenda, color, { grosor: 0.9 });
      }
    });
  }

  function maniqui(L, E, x, y, z, color, o = {}) {
    E.objeto(x - 0.2, y - 0.2, z, 0.4, 0.4, 1.7, () => {
      L.cilindro([x, y, z], "z", 0.16, 0.04, "#6B5A4E");
      L.caja(x - 0.02, y - 0.02, z, 0.04, 0.04, 0.85, "#6B5A4E");
      const [cx, cy] = L.p(x, y, z + 1.25);
      const s = L.A;
      const cuerpo = `M ${cx - 0.12 * s} ${cy - 0.32 * s} Q ${cx} ${cy - 0.42 * s} ${cx + 0.12 * s} ${cy - 0.32 * s}
        Q ${cx + 0.2 * s} ${cy - 0.16 * s} ${cx + 0.11 * s} ${cy + 0.02 * s} Q ${cx + 0.2 * s} ${cy + 0.22 * s} ${cx + 0.15 * s} ${cy + 0.38 * s}
        L ${cx - 0.15 * s} ${cy + 0.38 * s} Q ${cx - 0.2 * s} ${cy + 0.22 * s} ${cx - 0.11 * s} ${cy + 0.02 * s}
        Q ${cx - 0.2 * s} ${cy - 0.16 * s} ${cx - 0.12 * s} ${cy - 0.32 * s} Z`;
      L.el("path", { d: cuerpo, fill: L.cara(color, "izq"), stroke: L.T.tinta, "stroke-width": 1.2 });
      L.el("path", { d: `M ${cx - 0.04 * s} ${cy - 0.3 * s} Q ${cx - 0.1 * s} ${cy} ${cx - 0.07 * s} ${cy + 0.34 * s}`, fill: "none", stroke: L.c("#FFFFFF"), "stroke-width": 2, opacity: 0.5 });
      if (o.falda) {
        L.el("path", {
          d: `M ${cx - 0.13 * s} ${cy + 0.34 * s} L ${cx + 0.13 * s} ${cy + 0.34 * s} L ${cx + 0.3 * s} ${cy + 0.95 * s} Q ${cx} ${cy + 1.05 * s} ${cx - 0.3 * s} ${cy + 0.95 * s} Z`,
          fill: L.cara(o.falda, "izq"), stroke: L.T.tinta, "stroke-width": 1.2
        });
      }
    });
  }

  function cuadro(L, cara, u0, z0, u1, z1, marco, fondo, dibujo) {
    L.rect(cara, u0 - 0.06, z0 - 0.06, u1 + 0.06, z1 + 0.06, marco, { grosor: 1 });
    L.rect(cara, u0, z0, u1, z1, fondo, { grosor: 0.7 });
    if (dibujo) dibujo();
  }

  function lampara(L, cara, u, z) {
    L.forma(cara, [[u - 0.05, z - 0.3], [u + 0.05, z - 0.3], [u + 0.05, z], [u - 0.05, z]], NC.oro, { grosor: 0.8 });
    L.forma(cara, [[u - 0.16, z - 0.5], [u + 0.16, z - 0.5], [u + 0.08, z - 0.28], [u - 0.08, z - 0.28]], NC.oro, { grosor: 0.9 });
    L.brillo(...L.enCara(cara, u, z - 0.65), 0.7, "#FFD98A", L.noche ? 0.7 : 0.3);
  }

  function nancyInterior(L, E) {
    const { W, D, H } = CUARTO;
    cuarto(L, E, {
      piso: NC.madera, losa: "#B8916B", muro: "#F3E9DA", muroIzq: "#EDE1CF", remate: "#E9DCC6", zocalo: "#D9C3A5",
      dibujarPiso() {
        for (let v = 0.55; v < D; v += 0.55) L.linea([0, v, 0], [W, v, 0], { color: "#CDA97F", grosor: 0.8 });
        const r = azar(7);
        for (let v = 0; v < D; v += 0.55) for (let u = r() * 2; u < W; u += 2 + r() * 1.5) L.linea([u, v, 0], [u, v + 0.55, 0], { color: "#CDA97F", grosor: 0.8 });
        // Tapetes.
        L.poli([[4.4, 6.3, 0], [9.0, 6.3, 0], [9.0, 9.5, 0], [4.4, 9.5, 0]], "#E8D8BD", { grosor: 1 });
        L.poli([[4.6, 6.5, 0.001], [8.8, 6.5, 0.001], [8.8, 9.3, 0.001], [4.6, 9.3, 0.001]], "none", { trazo: L.c("#C9A97E"), grosor: 1.2 });
        L.poli([[1.4, 7.2, 0], [2.9, 7.2, 0], [2.9, 9.4, 0], [1.4, 9.4, 0]], "#D9B98A", { grosor: 1 });
      },
      dibujarMuros() {
        const fondo = { eje: "y", en: 0 };
        const izq = { eje: "x", en: 0 };
        // Tablero de inspiración arriba del entrepiso.
        cuadro(L, fondo, 4.2, 3.55, 7.6, 4.85, NC.nogal, "#D9B48A", () => {
          const r = azar(3);
          for (let k = 0; k < 9; k++) {
            const u = 4.35 + (k % 5) * 0.64;
            const z = 4.15 - Math.floor(k / 5) * 0.55 + r() * 0.08;
            L.rect(fondo, u, z, u + 0.42, z + 0.48, [NC.rosa, "#FFFFFF", NC.salvia, "#E8B4A0", NC.crema][k % 5], { grosor: 0.7 });
          }
        });
        L.rect(fondo, 2.0, 3.9, 3.7, 4.0, "#8A8C93", { grosor: 0.8 });
        for (let k = 0; k < 3; k++) {
          cuadro(L, fondo, 2.05 + k * 0.55, 3.15, 2.5 + k * 0.55, 3.8, "#FFFFFF", "#FFFDF8", () => vestido(L, fondo, 2.28 + k * 0.55, 3.25, 0.45, "none", { vuelo: 0.12 }));
        }
        // Bocetos con lámparas doradas sobre la escalera.
        for (let k = 0; k < 3; k++) {
          const u = 9.9 + k * 1.0;
          cuadro(L, fondo, u, 2.7, u + 0.62, 3.7, NC.nogal, "#FFFDF8", () => vestido(L, fondo, u + 0.31, 2.85, 0.65, NC.rosa, { vuelo: 0.16 }));
          lampara(L, fondo, u + 0.31, 4.35);
        }
        // Muestrario de telas colgadas.
        for (let k = 0; k < 4; k++) {
          const u = 12.0 + (k % 2) * 0.45;
          const z = 1.7 - Math.floor(k / 2) * 0.55;
          L.rect(fondo, u, z, u + 0.34, z + 0.42, [NC.rosa, "#C98F8F", NC.salvia, "#E8D3B3"][k], { grosor: 0.7 });
        }
        // Cuadro en el muro de la izquierda.
        cuadro(L, izq, 1.3, 3.2, 2.4, 4.4, NC.nogal, NC.crema, () => vestido(L, izq, 1.85, 3.35, 0.9, "#C98F8F", { vuelo: 0.25 }));
        // Cortina del probador bajo el entrepiso.
        E.puntos("estudio", [[4.2, 0, 3.55], [7.6, 0, 4.85]]);
      }
    });

    // --- Estudio: entrepiso con escritorio y cámara.
    E.zona("estudio");
    const z = 2.5;
    entrepiso(L, E, { x0: 3.2, x1: 9.2, y1: 3.8, z, piso: "#E6C9A3", estructura: "#C9A67E", pasamanos: "#B58A5E", vidrio: true, escalon: "#D8B48A", huella: "#E6C9A3" });
    const zp = z + 0.25;
    silla(L, E, 5.0, 0.45, zp, "#2F2A2C", "y");
    silla(L, E, 6.3, 0.45, zp, "#2F2A2C", "y");
    E.objeto(4.4, 1.05, zp, 3.0, 1.15, 0.85, () => {
      L.caja(4.4, 1.05, zp, 0.12, 1.15, 0.72, "#B58A5E");
      L.caja(7.28, 1.05, zp, 0.12, 1.15, 0.72, "#B58A5E");
      L.caja(4.4, 1.05, zp + 0.72, 3.0, 1.15, 0.1, "#C99766");
      const t = zp + 0.82;
      L.poli([[4.8, 1.3, t], [5.4, 1.3, t], [5.4, 1.75, t], [4.8, 1.75, t]], "#D5D8DD", { grosor: 0.9 });
      L.poli([[4.8, 1.3, t], [5.4, 1.3, t], [5.4, 1.3, t + 0.38], [4.8, 1.3, t + 0.38]], "#B9BEC5", { lado: "izq", grosor: 0.9 });
      L.poli([[6.0, 1.3, t], [6.9, 1.3, t], [6.9, 1.9, t], [6.0, 1.9, t]], "#FFFFFF", { grosor: 0.8 });
      for (let k = 0; k < 4; k++) L.poli([[5.6 + k * 0.1, 1.7, t], [5.68 + k * 0.1, 1.7, t], [5.68 + k * 0.1, 2.05, t], [5.6 + k * 0.1, 2.05, t]], [NC.rosa, NC.salvia, NC.oro, "#C98F8F"][k], { grosor: 0.6 });
    });
    planta(L, E, 7.05, 1.4, zp + 0.82, { r: 0.16, alto: 0.3, flores: C.flor, maceta: "#FFFFFF" });
    E.objeto(7.9, 2.2, zp, 0.5, 0.5, 1.55, () => {
      for (const [dx, dy] of [[-0.2, 0.2], [0.2, 0.2], [0, -0.2]]) L.linea([8.15 + dx, 2.45 + dy, zp], [8.15, 2.45, zp + 1.15], { grosor: 1.6 });
      L.caja(8.0, 2.35, zp + 1.15, 0.3, 0.2, 0.22, "#2F2A2C");
      L.cilindro([8.15, 2.55, zp + 1.26], "y", 0.07, 0.12, "#2F2A2C", { tapa: "#7FA3B8" });
    });
    planta(L, E, 3.6, 3.2, zp, { r: 0.32, alto: 0.7 });

    // --- Bajo el entrepiso: probador y sala.
    E.zona("recepcion");
    E.objeto(3.4, 3.6, 0, 2.0, 0.12, 2.4, () => {
      const cara = { eje: "y", en: 3.72 };
      L.rect(cara, 3.4, 2.32, 5.4, 2.4, "#B58A5E", { grosor: 0.8 });
      const pliegues = 9;
      for (let k = 0; k < pliegues; k++) {
        const u = 3.45 + k * (1.9 / pliegues);
        L.rect(cara, u, 0.05, u + 1.9 / pliegues, 2.32, k % 2 ? "#F4EBDD" : "#EADFCF", { grosor: 0.7 });
      }
    });
    E.objeto(6.2, 1.8, 0, 1.0, 0.9, 0.9, () => {
      L.caja(6.2, 1.8, 0, 1.0, 0.9, 0.45, NC.salvia);
      L.caja(6.2, 1.8, 0.45, 1.0, 0.22, 0.45, NC.salvia);
      L.caja(6.2, 1.8, 0.45, 0.18, 0.9, 0.25, NC.salvia);
      L.caja(7.02, 1.8, 0.45, 0.18, 0.9, 0.25, NC.salvia);
      L.caja(6.55, 2.05, 0.45, 0.35, 0.18, 0.3, NC.rosa);
    });
    planta(L, E, 5.8, 1.5, 0, { r: 0.28, alto: 0.6 });

    // --- Recepción: boutique, mostrador y mesitas.
    E.objeto(0, 4.0, 0, 0.75, 4.4, 3.8, () => {
      L.caja(0, 4.0, 0, 0.75, 4.4, 3.8, NC.nogal);
      const cara = { eje: "x", en: 0.75 };
      L.rect(cara, 4.3, 0.9, 5.9, 3.4, "#2E201A", { grosor: 1 });
      L.rect(cara, 4.42, 1.0, 5.78, 3.3, NC.oro, { linea: false, opacidad: 0.25 });
      L.brillo(0.75, 5.1, 3.0, 1.1, "#FFD98A", L.noche ? 0.8 : 0.45);
      vestido(L, cara, 5.1, 1.15, 1.6, "#FFFFFF", { vuelo: 0.42 });
      lampara(L, cara, 5.1, 3.65);
      for (let k = 0; k < 3; k++) {
        const z = 1.1 + k * 0.85;
        L.rect(cara, 6.2, z, 8.1, z + 0.07, NC.oro, { grosor: 0.8 });
        for (let m = 0; m < 3; m++) {
          const u = 6.45 + m * 0.6;
          if ((k + m) % 2) L.forma(cara, [[u, z + 0.07], [u + 0.32, z + 0.07], [u + 0.28, z + 0.36], [u + 0.04, z + 0.36]], [NC.crema, NC.rosa, "#C98F8F"][m], { grosor: 0.8 });
          else L.forma(cara, [[u + 0.12, z + 0.07], [u + 0.2, z + 0.07], [u + 0.2, z + 0.42], [u + 0.12, z + 0.42]], NC.oro, { grosor: 0.8 });
        }
      }
      L.rect(cara, 4.0, 0, 8.4, 0.75, "#3A2820", { grosor: 1 });
      for (const u of [5.1, 7.2]) L.rect(cara, u, 0.3, u + 0.5, 0.38, NC.oro, { linea: false });
    });
    E.objeto(2.3, 5.3, 0, 0.9, 2.9, 1.2, () => {
      L.caja(2.3, 5.3, 0, 0.9, 2.9, 1.05, NC.nogal);
      const izq = { eje: "y", en: 8.2 };
      const der = { eje: "x", en: 3.2 };
      L.rect(der, 5.45, 0.15, 8.05, 0.9, "#3A2820", { grosor: 0.9 });
      L.rect(der, 5.45, 0.48, 8.05, 0.53, NC.oro, { linea: false });
      L.rect(izq, 2.4, 0.15, 3.1, 0.9, "#3A2820", { grosor: 0.9 });
      L.caja(2.25, 5.25, 1.05, 1.0, 3.0, 0.08, "#2E201A");
      L.poli([[2.55, 6.6, 1.13], [2.95, 6.6, 1.13], [2.95, 7.1, 1.13], [2.55, 7.1, 1.13]], "#FFFFFF", { grosor: 0.7 });
      L.caja(2.6, 5.6, 1.13, 0.2, 0.2, 0.05, NC.oro);
      L.caja(2.67, 5.67, 1.18, 0.06, 0.06, 0.4, NC.oro);
      L.caja(2.5, 5.5, 1.55, 0.4, 0.4, 0.18, NC.oro, { arriba: "#F5DDA0" });
      L.brillo(2.7, 5.7, 1.55, 0.6, "#FFD98A", L.noche ? 0.8 : 0.35);
    });
    for (const [mx, my, encima] of [[1.1, 9.0, "bolsa"], [2.15, 9.45, "zapatos"]]) {
      E.objeto(mx - 0.38, my - 0.38, 0, 0.76, 0.76, 0.9, () => {
        L.cilindro([mx, my, 0], "z", 0.06, 0.62, NC.oro);
        L.cilindro([mx, my, 0], "z", 0.25, 0.04, NC.oro);
        L.cilindro([mx, my, 0.62], "z", 0.36, 0.06, "#FFFFFF", { tapa: "#F4EFE8" });
        if (encima === "bolsa") L.caja(mx - 0.15, my - 0.1, 0.68, 0.3, 0.16, 0.24, NC.rosa);
        else for (const dx of [-0.12, 0.08]) L.caja(mx + dx, my - 0.12, 0.68, 0.08, 0.26, 0.1, NC.oro);
      });
    }
    planta(L, E, 0.7, 9.4, 0, { r: 0.34, alto: 1.5 });
    planta(L, E, 1.1, 8.95, 0.68, { r: 0.15, alto: 0.25, flores: C.flor, maceta: "#FFFFFF" });

    // --- Mesa de juntas al frente (parte de la recepción).
    mesa(L, E, 5.3, 7.3, 2.7, 1.3, 0.78, "#A8784F", "#7A5638", (h) => {
      L.poli([[5.6, 7.55, h], [6.2, 7.55, h], [6.2, 7.95, h], [5.6, 7.95, h]], "#FFFFFF", { grosor: 0.7 });
      L.poli([[6.5, 7.9, h], [7.1, 7.9, h], [7.1, 8.35, h], [6.5, 8.35, h]], "#FFFFFF", { grosor: 0.7 });
      L.poli([[7.3, 7.5, h], [7.7, 7.5, h], [7.7, 7.8, h], [7.3, 7.8, h]], NC.rosa, { grosor: 0.7 });
    });
    planta(L, E, 6.6, 7.6, 0.78, { r: 0.15, alto: 0.25, flores: C.flor, maceta: "#FFFFFF" });
    silla(L, E, 5.5, 6.75, 0, NC.salvia, "y");
    silla(L, E, 7.0, 6.75, 0, NC.salvia, "y");
    silla(L, E, 4.75, 7.7, 0, NC.salvia, "x");
    E.objeto(5.6, 8.75, 0, 0.45, 0.45, 0.9, () => {
      L.caja(5.78, 8.93, 0, 0.08, 0.08, 0.4, "#4D4A52");
      L.caja(5.6, 8.75, 0.38, 0.45, 0.45, 0.1, NC.salvia);
    });

    // --- Taller: costura, percheros y telas.
    E.zona("taller");
    for (let k = 0; k < 6; k++) {
      const color = [NC.rosa, "#F1E6D3", NC.salvia, "#E8B4A0", "#FFFFFF", "#C98F8F"][k];
      const x = 11.7 + (k % 3) * 0.38;
      const y = 0.35 + Math.floor(k / 3) * 0.38;
      E.objeto(x - 0.14, y - 0.14, 0, 0.28, 0.28, 1.4 + (k % 3) * 0.15, () => L.cilindro([x, y, 0], "z", 0.13, 1.4 + (k % 3) * 0.15, color));
    }
    mesa(L, E, 9.9, 3.5, 2.1, 0.95, 0.85, "#DCDDE0", "#8A8C93", (h) => {
      L.caja(10.6, 3.7, h, 0.75, 0.3, 0.32, "#F4F1EC");
      L.caja(10.6, 3.7, h + 0.32, 0.75, 0.3, 0.12, "#F4F1EC");
      L.caja(10.6, 3.75, h + 0.05, 0.12, 0.2, 0.3, "#F4F1EC");
      L.poli([[11.2, 3.6, h], [11.9, 3.6, h], [11.9, 4.35, h], [11.2, 4.35, h]], NC.rosa, { grosor: 0.7 });
    });
    E.objeto(10.7, 2.6, 0, 0.5, 0.5, 0.95, () => {
      L.caja(10.9, 2.8, 0, 0.08, 0.08, 0.45, "#4D4A52");
      L.caja(10.7, 2.6, 0.45, 0.5, 0.5, 0.1, "#2F2A2C");
      L.caja(10.7, 2.6, 0.55, 0.5, 0.1, 0.4, "#2F2A2C");
    });
    perchero(L, E, 8.6, 5.3, 2.1, [NC.crema, "#E8D3B3", NC.rosa, "#FFFFFF", "#D8C2A8"]);
    perchero(L, E, 10.7, 6.7, 1.9, ["#F1E6D3", "#C98F8F", NC.crema, "#E8B4A0"]);
    E.objeto(10.4, 8.8, 0, 2.4, 0.9, 0.6, () => {
      for (let k = 0; k < 3; k++) L.cilindro([10.4, 8.95 + k * 0.25, 0.12 + (k === 1 ? 0.2 : 0)], "x", 0.12, 2.3 - k * 0.25, [NC.rosa, "#F1E6D3", "#E8B4A0"][k], { tapa: "#FFFFFF" });
    });
    maniqui(L, E, 9.2, 7.4, 0, NC.crema, { falda: "#FFFFFF" });
    maniqui(L, E, 12.4, 5.2, 0, NC.crema);
    maniqui(L, E, 9.6, 9.2, 0, "#E8D3B3", { falda: NC.rosa });
  }

  function lafraInterior(L, E) {
    const { W, D } = CUARTO;
    cuarto(L, E, {
      piso: LF.concreto, losa: "#7D8794", muro: "#D5DAE0", muroIzq: "#CBD1D8", remate: "#E2E6EB", zocalo: LF.marino,
      dibujarPiso() {
        for (let v = 2; v < D; v += 2) L.linea([0, v, 0], [W, v, 0], { color: "#A5ABB3", grosor: 0.8 });
        for (let u = 2; u < W; u += 2) L.linea([u, 0, 0], [u, D, 0], { color: "#A5ABB3", grosor: 0.8 });
        L.poli([[2.6, 6.4, 0], [3.6, 6.2, 0], [3.9, 6.9, 0], [3.0, 7.2, 0]], "#AAB0B8", { linea: false, opacidad: 0.6 });
        // Franja de seguridad del taller.
        L.poli([[0, 9.2, 0], [4.8, 9.2, 0], [4.8, 9.4, 0], [0, 9.4, 0]], LF.oro, { linea: false });
        for (let u = 0.2; u < 4.8; u += 0.4) L.poli([[u, 9.2, 0.001], [u + 0.18, 9.2, 0.001], [u + 0.1, 9.4, 0.001], [u - 0.08, 9.4, 0.001]], LF.marino, { linea: false });
      },
      dibujarMuros() {
        const fondo = { eje: "y", en: 0 };
        const izq = { eje: "x", en: 0 };
        // Columnas y viga de acero en los muros.
        for (const u of [3.1, 9.1]) L.rect(fondo, u, 0, u + 0.22, CUARTO.H, LF.marino, { grosor: 1 });
        for (const u of [3.4, 7.6]) L.rect(izq, u, 0, u + 0.22, CUARTO.H, LF.marino, { grosor: 1 });
        L.rect(fondo, 0, CUARTO.H - 0.3, W, CUARTO.H - 0.12, LF.marino, { grosor: 1 });
        L.rect(izq, 0, CUARTO.H - 0.3, D, CUARTO.H - 0.12, LF.marino, { grosor: 1 });
        // Letrero LAFRA.
        L.rect(izq, 0.9, 3.35, 3.1, 4.25, LF.azul, { grosor: 1.2 });
        L.texto(izq, 2.0, 3.84, "LAFRA", { tam: 30, peso: 900, color: "#FFFFFF", luz: true, espaciado: 2 });
        L.rect(izq, 1.15, 3.5, 2.85, 3.54, LF.oro, { linea: false, luz: true });
        // Muestrario de materiales arriba del entrepiso.
        cuadro(L, fondo, 6.6, 3.5, 8.6, 4.6, LF.marino, "#EEF0F3", () => {
          const tonos = ["#8E6447", "#C79C6B", "#7D8794", "#3E4652", "#B4471F", "#CBD1D8"];
          for (let k = 0; k < 6; k++) {
            const u = 6.75 + (k % 3) * 0.6;
            const z = 4.05 - Math.floor(k / 3) * 0.48;
            L.rect(fondo, u, z, u + 0.45, z + 0.38, tonos[k], { grosor: 0.7 });
          }
        });
        // Planos en el muro.
        cuadro(L, fondo, 3.9, 3.45, 5.7, 4.55, LF.marino, "#2B5AAE", () => {
          L.rect(fondo, 4.1, 3.6, 5.5, 4.4, "none", { trazo: "#DCE6F6", grosor: 0.8 });
          L.linea([4.1, 0, 3.6], [5.5, 0, 4.4], { color: "#DCE6F6", grosor: 0.8, luz: true });
          L.linea([4.8, 0, 3.6], [4.8, 0, 4.4], { color: "#DCE6F6", grosor: 0.8, luz: true });
        });
        // Tablero de herramientas.
        L.rect(izq, 6.2, 1.2, 8.9, 2.75, "#E6D3B6", { grosor: 1 });
        for (let u = 6.35; u < 8.9; u += 0.2) for (let zz = 1.35; zz < 2.7; zz += 0.2) L.circulo(0, u, zz, 0.015, "#8E7A60", { linea: false });
        const herramientas = [[6.5, 1.5, 0.9], [7.0, 1.6, 0.8], [7.5, 1.45, 1.0], [8.0, 1.55, 0.85], [8.5, 1.5, 0.9]];
        for (const [u, zz, l] of herramientas) {
          L.forma(izq, [[u - 0.04, zz], [u + 0.04, zz], [u + 0.04, zz + l * 0.8], [u - 0.04, zz + l * 0.8]], LF.marino, { grosor: 0.7 });
          L.forma(izq, [[u - 0.14, zz + l * 0.8], [u + 0.14, zz + l * 0.8], [u + 0.14, zz + l], [u - 0.14, zz + l]], u > 7.9 ? LF.oro : LF.acero, { grosor: 0.7 });
        }
      }
    });

    // --- Estudio: entrepiso de acero con escritorio.
    E.zona("lafra-estudio");
    const z = 2.5;
    entrepiso(L, E, { x0: 3.2, x1: 9.2, y1: 3.8, z, piso: "#C9A27A", estructura: LF.marino, pasamanos: LF.marino, vidrio: false, escalon: LF.acero, huella: "#9AA3AE" });
    const zp = z + 0.25;
    silla(L, E, 5.6, 0.45, zp, "#2F2A2C", "y");
    E.objeto(4.6, 1.05, zp, 2.6, 1.1, 1.3, () => {
      L.caja(4.6, 1.05, zp, 0.1, 1.1, 0.72, LF.marino);
      L.caja(7.1, 1.05, zp, 0.1, 1.1, 0.72, LF.marino);
      L.linea([4.7, 2.15, zp], [7.1, 2.15, zp + 0.7], { color: LF.marino, grosor: 1.6 });
      L.linea([4.7, 2.15, zp + 0.7], [7.1, 2.15, zp], { color: LF.marino, grosor: 1.6 });
      L.caja(4.6, 1.05, zp + 0.72, 2.6, 1.1, 0.1, "#B98D5F");
      const t = zp + 0.82;
      L.caja(5.4, 1.25, t, 0.1, 0.1, 0.25, "#2F2A2C");
      L.poli([[5.0, 1.3, t + 0.2], [6.0, 1.3, t + 0.2], [6.0, 1.3, t + 0.75], [5.0, 1.3, t + 0.75]], "#2F2A2C", { lado: "izq", grosor: 1 });
      L.poli([[5.05, 1.3, t + 0.25], [5.95, 1.3, t + 0.25], [5.95, 1.3, t + 0.7], [5.05, 1.3, t + 0.7]], L.noche ? "#6E9BEA" : "#9DB8E0", { luz: true, linea: false });
      L.poli([[6.2, 1.5, t], [6.9, 1.5, t], [6.9, 1.95, t], [6.2, 1.95, t]], "#FFFFFF", { grosor: 0.7 });
      L.caja(4.75, 1.6, t, 0.3, 0.3, 0.12, "#2F2A2C");
    });
    E.objeto(3.4, 0.3, zp, 0.9, 0.5, 1.6, () => {
      L.caja(3.4, 0.3, zp, 0.9, 0.5, 1.6, "#5C6470");
      for (let k = 0; k < 4; k++) L.rect({ eje: "y", en: 0.8 }, 3.5, zp + 0.1 + k * 0.38, 4.2, zp + 0.4 + k * 0.38, "#6E7783", { grosor: 0.7 });
    });
    E.objeto(7.8, 0.4, zp, 1.1, 0.45, 1.2, () => {
      const colores = ["#8E6447", "#C79C6B", "#7D8794", "#3E4652"];
      for (let k = 0; k < 4; k++) L.caja(7.8 + k * 0.26, 0.4 + k * 0.03, zp, 0.08, 0.42, 0.9 + (k % 2) * 0.25, colores[k]);
    });

    // --- Taller: fragua, yunque y soldadura.
    E.zona("lafra-taller");
    E.objeto(0, 4.3, 0, 1.5, 1.9, CUARTO.H, () => {
      L.caja(0, 4.3, 0, 1.5, 1.9, 1.05, "#9C5B44");
      const caraD = { eje: "x", en: 1.5 };
      for (let zz = 0.2; zz < 1.05; zz += 0.2) L.linea([1.5, 4.3, zz], [1.5, 6.2, zz], { color: "#6E3B2C", grosor: 0.7 });
      L.rect(caraD, 4.75, 0.18, 5.75, 0.55, "#3A2020", { grosor: 1 });
      for (const [u, zz] of [[4.95, 0.26], [5.2, 0.24], [5.45, 0.27]]) L.rect(caraD, u, zz, u + 0.16, zz + 0.1, "#7B5B45", { grosor: 0.6 });
      L.caja(0, 4.3, 1.05, 1.5, 1.9, 0.12, "#5C5F66");
      // Fuego.
      L.brillo(0.9, 5.25, 1.3, 1.6, C.fuego, L.noche ? 0.95 : 0.75);
      L.forma(caraD, [[4.8, 1.17], [5.0, 1.55], [5.15, 1.3], [5.3, 1.75], [5.45, 1.35], [5.6, 1.6], [5.7, 1.17]], C.fuego, { luz: true, grosor: 0.9 });
      L.forma(caraD, [[5.05, 1.17], [5.2, 1.4], [5.3, 1.25], [5.45, 1.17]], "#FFD15C", { luz: true, linea: false });
      // Campana y chimenea.
      L.poli([[0, 4.25, 2.0], [1.55, 4.25, 2.0], [1.55, 6.25, 2.0], [0, 6.25, 2.0]], "#3E4652", { lado: "arriba", grosor: 1 });
      L.poli([[0, 6.25, 2.0], [1.55, 6.25, 2.0], [0.9, 5.7, 2.9], [0, 5.7, 2.9]], "#3E4652", { lado: "izq", grosor: 1 });
      L.poli([[1.55, 4.25, 2.0], [1.55, 6.25, 2.0], [0.9, 5.7, 2.9], [0.9, 4.75, 2.9]], "#3E4652", { lado: "der", grosor: 1 });
      L.caja(0, 4.75, 2.9, 0.9, 0.95, CUARTO.H - 2.9, "#4B5360");
    });
    E.objeto(1.6, 6.1, 0, 0.6, 0.6, 0.7, () => L.cilindro([1.9, 6.4, 0], "z", 0.28, 0.65, "#5C6470", { tapa: "#4A6B87" }));
    E.objeto(2.3, 6.5, 0, 0.8, 0.5, 0.95, () => {
      L.caja(2.45, 6.55, 0, 0.5, 0.4, 0.55, "#7B5B45");
      L.caja(2.55, 6.62, 0.55, 0.3, 0.26, 0.15, "#3E4652");
      L.poli([[2.3, 6.62, 0.7], [3.1, 6.62, 0.7], [3.1, 6.88, 0.7], [2.3, 6.88, 0.7]], "#3E4652", { grosor: 1 });
      L.poli([[2.3, 6.88, 0.7], [3.1, 6.88, 0.7], [3.1, 6.88, 0.9], [2.45, 6.88, 0.9]], "#3E4652", { lado: "izq", grosor: 1 });
      L.poli([[2.45, 6.62, 0.9], [3.1, 6.62, 0.9], [3.1, 6.88, 0.9], [2.45, 6.88, 0.9]], "#5C6470", { grosor: 1 });
      L.poli([[2.6, 6.7, 0.91], [3.0, 6.7, 0.91], [3.0, 6.8, 0.91], [2.6, 6.8, 0.91]], C.fuego, { luz: true, linea: false });
    });
    mesa(L, E, 2.6, 4.2, 2.0, 0.9, 0.85, "#5C6470", LF.marino, (h) => {
      const cara = { eje: "y", en: 4.65 };
      L.rect(cara, 2.8, h, 4.4, h + 0.08, "#2F343C", { grosor: 0.8 });
      L.rect(cara, 2.8, h + 0.9, 4.4, h + 0.98, "#2F343C", { grosor: 0.8 });
      for (let u = 2.95; u < 4.4; u += 0.2) L.linea([u, 4.65, h + 0.08], [u, 4.65, h + 0.9], { color: "#2F343C", grosor: 1.6 });
      for (const u of [3.2, 3.8]) {
        const [cx, cy] = L.p(u, 4.65, h + 0.72);
        L.el("circle", { cx, cy, r: 0.12 * L.A, fill: "none", stroke: L.c("#2F343C"), "stroke-width": 1.6 });
      }
      L.chispa(4.25, 4.65, h + 0.5, 0.11, LF.oro);
    });
    E.objeto(3.4, 5.4, 0, 0.6, 0.5, 0.75, () => {
      L.caja(3.4, 5.4, 0, 0.6, 0.5, 0.55, LF.azul);
      L.caja(3.5, 5.48, 0.55, 0.4, 0.3, 0.06, "#2F343C");
      const cara = { eje: "x", en: 4.0 };
      L.circulo(4.0, 5.55, 0.35, 0.06, "#FFFFFF");
      L.circulo(4.0, 5.75, 0.35, 0.06, LF.oro);
      L.rect(cara, 5.45, 0.1, 5.85, 0.2, "#2F343C", { grosor: 0.6 });
    });
    for (const [gx, gy] of [[5.0, 4.45], [5.4, 4.45]]) {
      E.objeto(gx - 0.18, gy - 0.18, 0, 0.36, 0.36, 1.5, () => {
        L.cilindro([gx, gy, 0], "z", 0.16, 1.25, gx < 1.2 ? "#3E7A5A" : LF.azul);
        L.cilindro([gx, gy, 1.25], "z", 0.07, 0.18, "#8A8C93");
      });
    }
    E.objeto(0.3, 2.0, 0, 0.5, 1.8, 1.9, () => {
      L.caja(0.3, 2.0, 0, 0.5, 1.8, 1.9, "#5C6470", { sinArriba: false });
      const cara = { eje: "x", en: 0.8 };
      for (let k = 0; k < 4; k++) L.rect(cara, 2.1, 0.1 + k * 0.45, 3.7, 0.12 + k * 0.45, LF.marino, { grosor: 0.6 });
      L.rect(cara, 2.3, 0.6, 2.9, 0.88, LF.oro, { grosor: 0.7 });
      L.rect(cara, 3.0, 0.6, 3.5, 0.85, "#B4471F", { grosor: 0.7 });
      L.rect(cara, 2.3, 1.05, 3.4, 1.3, LF.azul, { grosor: 0.7 });
    });

    // --- Mesa de planos al frente.
    E.zona("lafra-crm");
    mesa(L, E, 5.8, 6.5, 2.9, 1.5, 0.9, "#DCE1E7", LF.marino, (h) => {
      L.poli([[6.0, 6.7, h], [7.4, 6.7, h], [7.4, 7.6, h], [6.0, 7.6, h]], "#2B5AAE", { grosor: 0.8 });
      L.poli([[6.1, 6.8, h + 0.002], [7.3, 6.8, h + 0.002], [7.3, 7.5, h + 0.002], [6.1, 7.5, h + 0.002]], "none", { trazo: L.c("#DCE6F6"), grosor: 0.8 });
      L.linea([6.1, 7.15, h], [7.3, 7.15, h], { color: "#DCE6F6", grosor: 0.8 });
      L.linea([6.7, 6.8, h], [6.7, 7.5, h], { color: "#DCE6F6", grosor: 0.8 });
      L.poli([[7.6, 6.75, h], [8.4, 6.75, h], [8.4, 7.4, h], [7.6, 7.4, h]], "#FFFFFF", { grosor: 0.7 });
      L.poli([[6.2, 7.75, h], [7.9, 7.75, h], [7.9, 7.85, h], [6.2, 7.85, h]], LF.oro, { grosor: 0.6 });
      L.poli([[7.7, 7.5, h], [8.3, 7.5, h], [7.7, 7.95, h]], "none", { trazo: L.c(LF.azul), grosor: 1.4 });
      for (let k = 0; k < 3; k++) L.caja(8.0 + k * 0.17, 7.55, h, 0.12, 0.45, 0.1, LF.acero);
    });
    E.objeto(6.6, 8.2, 0, 0.45, 0.45, 0.75, () => {
      L.cilindro([6.82, 8.42, 0], "z", 0.04, 0.6, LF.marino);
      L.cilindro([6.82, 8.42, 0.6], "z", 0.2, 0.08, LF.azul);
    });
    planta(L, E, 9.0, 8.9, 0, { r: 0.3, alto: 1.0, maceta: "#5C6470" });

    // --- Racks de perfiles.
    E.zona(null);
    E.objeto(10.1, 2.4, 0, 2.6, 1.1, 2.4, () => {
      for (const px of [10.1, 12.6]) for (const py of [2.4, 3.4]) L.caja(px, py, 0, 0.1, 0.1, 2.4, LF.marino);
      for (let k = 0; k < 4; k++) {
        const zz = 0.4 + k * 0.55;
        L.caja(10.1, 2.4, zz, 2.6, 1.1, 0.05, LF.marino, { relleno: 0 });
        for (let m = 0; m < 4; m++) L.cilindro([10.05, 2.55 + m * 0.26, zz + 0.12], "x", 0.07, 2.75, m % 2 ? "#9AA3AE" : "#B4BCC6", { tapa: "#6E7783" });
      }
    });
    E.objeto(11.4, 5.0, 0, 1.4, 2.6, 2.9, () => {
      L.caja(11.4, 5.0, 0, 1.4, 2.6, 0.12, LF.marino);
      for (const py of [5.0, 7.48]) L.caja(11.4, py, 0.12, 0.12, 0.12, 2.6, LF.marino);
      L.caja(11.4, 5.0, 1.6, 0.12, 2.6, 0.1, LF.marino);
      for (let m = 0; m < 9; m++) {
        const y = 5.15 + m * 0.27;
        L.caja(11.55 + (m % 3) * 0.1, y, 0.12, 0.1, 0.1, 2.0 + (m % 4) * 0.2, m % 2 ? "#8A939E" : "#B4BCC6", { grosor: 0.9 });
      }
      L.caja(12.65, 5.0, 0.12, 0.12, 2.6, 0.5, LF.marino);
    });
    E.objeto(9.6, 8.4, 0, 1.8, 0.9, 0.5, () => {
      for (let k = 0; k < 3; k++) L.caja(9.6, 8.45 + k * 0.28, 0.02 + (k % 2) * 0.05, 1.8, 0.2, 0.2 + k * 0.05, k === 1 ? LF.azul : "#9AA3AE", { grosor: 0.9 });
    });
  }

  // ---------- Montaje ----------

  const ESCENAS = {
    mapa: { A: 46, centro: [20, 20], dibujar: mapa, noche: 1 },
    nancy: { A: 43, dibujar: nancyInterior, noche: 0.28 },
    lafra: { A: 43, dibujar: lafraInterior, noche: 0.28 }
  };

  function encuadre(datos) {
    if (datos.centro) {
      const [cx, cy] = datos.centro;
      return { ox: ANCHO / 2 - (cx - cy) * datos.A, oy: ALTO / 2 - (cx + cy) * datos.A / 2 };
    }
    const { W, D, H } = CUARTO;
    const A = datos.A;
    const izquierda = -D * A;
    const derecha = W * A;
    const arriba = -H * A;
    const abajo = (W + D) * A / 2 + 0.45 * A;
    return { ox: ANCHO / 2 - (izquierda + derecha) / 2, oy: ALTO / 2 - (arriba + abajo) / 2 };
  }

  const zonas = {};

  function pintar(svgRaiz, nombre, tema) {
    const datos = ESCENAS[nombre];
    svgRaiz.replaceChildren();
    svgRaiz.dataset.escena = nombre;
    const { ox, oy } = encuadre(datos);
    const L = crearPincel(svgRaiz, { A: datos.A, ox, oy, tema: TEMAS[tema] ? tema : "claro", noche: tema === "oscuro" ? datos.noche : 0 });
    const E = crearEscena(L);
    datos.dibujar(L, E);
    zonas[nombre] = E.pintar();
    return zonas[nombre];
  }

  function comoImagen(nombre, tema) {
    const raiz = document.createElementNS(NS, "svg");
    raiz.setAttribute("xmlns", NS);
    raiz.setAttribute("viewBox", `0 0 ${ANCHO} ${ALTO}`);
    raiz.setAttribute("width", ANCHO);
    raiz.setAttribute("height", ALTO);
    pintar(raiz, nombre, tema);
    if (nombre !== "mapa") {
      const fondo = document.createElementNS(NS, "rect");
      fondo.setAttribute("width", ANCHO);
      fondo.setAttribute("height", ALTO);
      fondo.setAttribute("fill", getComputedStyle(document.documentElement).getPropertyValue("--secondary-background").trim() || "#F7F3EB");
      raiz.prepend(fondo);
    }
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(raiz));
  }

  function temaActual() {
    return document.documentElement.dataset.tema === "claro" ? "claro" : "oscuro";
  }

  function pintarTodas() {
    const tema = temaActual();
    for (const raiz of document.querySelectorAll("svg.scene-art[data-escena]")) {
      if (raiz.dataset.tema === tema) continue;
      pintar(raiz, raiz.dataset.escena, tema);
      raiz.dataset.tema = tema;
    }
  }

  // En celular la escena se desliza de lado: se abre centrada.
  function centrar() {
    const escenario = document.getElementById("office-stage");
    if (!escenario) return;
    const sobra = escenario.scrollWidth - escenario.clientWidth;
    if (sobra > 1) escenario.scrollLeft = sobra / 2;
  }

  window.escenas = { pintar, comoImagen, zonas, temaActual };
  pintarTodas();
  new MutationObserver(pintarTodas).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
  const escena = document.getElementById("scene");
  if (escena) new MutationObserver(centrar).observe(escena, { attributes: true, attributeFilter: ["data-view"] });
  let espera = null;
  addEventListener("resize", () => {
    clearTimeout(espera);
    espera = setTimeout(centrar, 150);
  });
  if (document.readyState === "complete") centrar();
  else addEventListener("load", centrar);
})();
