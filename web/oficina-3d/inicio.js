// Conecta la oficina en 3D con la página: reemplaza las ilustraciones cuando la computadora
// puede dibujar en 3D y, si no puede, deja todo como estaba.
import { crearMundo } from "./mundo.js";
import { crearVista } from "./motor.js";

const scene = document.getElementById("scene");
const capas = Object.fromEntries([...scene.querySelectorAll("[data-layer]")].map((capa) => [capa.dataset.layer, capa]));
const pocoMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)");
const CONTROLES = "button, a, input, select, textarea, label, dialog, .map-zoom";
// Cada cuánto se vuelve a dibujar: la gente camina y trabaja y los autos circulan
// (unas 25 veces por segundo). Con «reducir movimiento» todo se queda quieto.
const INTERVALOS = { lafra: 40, exterior: 40, interior: 40 };

function puedeDibujar3D() {
  try {
    const prueba = document.createElement("canvas");
    return Boolean(prueba.getContext("webgl2") || prueba.getContext("webgl"));
  } catch {
    return false;
  }
}

// Si Uriel subió su propia imagen para una vista, esa vista se queda con la imagen.
function usaImagenPropia(capa) {
  const imagen = capa.querySelector(".scene-image");
  return Boolean(imagen?.getAttribute("src")?.startsWith("/office-assets/"));
}

function iniciar() {
  const mundo = crearMundo();
  const vista = crearVista(scene, mundo);
  let pendiente = null;
  let ultimo = 0;
  let forzar = true;
  let enPantalla = true;

  function vista3D(nombre = scene.dataset.view) {
    return Boolean(capas[nombre]) && !usaImagenPropia(capas[nombre]);
  }

  function marcarCapas() {
    for (const capa of Object.values(capas)) capa.classList.toggle("usa-imagen", usaImagenPropia(capa));
    scene.classList.toggle("is-3d-imagen", !vista3D());
  }

  function colocarLetreros() {
    for (const [nombre, capa] of Object.entries(capas)) {
      if (!vista3D(nombre) || (nombre !== vista.vista && capa.hasAttribute("inert"))) continue;
      const anclas = vista.anclas(nombre);
      for (const pin of capa.querySelectorAll(".scene-pin[data-location]")) {
        const ancla = anclas[pin.dataset.location];
        if (!ancla) continue;
        const { x, y } = vista.proyectar(ancla);
        pin.style.setProperty("--x", (x * 100).toFixed(2) + "%");
        pin.style.setProperty("--y", (y * 100).toFixed(2) + "%");
      }
      const alerta = capa.querySelector(".scene-alert--roof");
      if (alerta && anclas.techo) {
        const { x, y } = vista.proyectar(anclas.techo);
        alerta.style.left = (x * 100).toFixed(2) + "%";
        alerta.style.top = (y * 100).toFixed(2) + "%";
      }
    }
  }

  function dibujar(ahora = performance.now()) {
    pendiente = null;
    if (!enPantalla || document.hidden) return;
    // Con una ventana que tapa todo (editar tarjeta, respaldos…) la escena se queda quieta: nadie la
    // está mirando. El panel de una estación no la tapa, así que la escena sigue moviéndose.
    const quieta = pocoMovimiento.matches || document.querySelector("dialog:modal");
    let intervalo = quieta ? Infinity : INTERVALOS[vista.vista] ?? Infinity;
    if (vista.viajando) intervalo = 0;
    if (forzar || ahora - ultimo >= intervalo) {
      forzar = false;
      ultimo = ahora;
      if (vista3D() || vista.viajando) {
        vista.dibujar(pocoMovimiento.matches ? 0 : ahora / 1000);
        colocarLetreros();
      }
    }
    if (Number.isFinite(intervalo)) pendiente = requestAnimationFrame(dibujar);
  }

  function pedirDibujo() {
    forzar = true;
    if (pendiente === null) pendiente = requestAnimationFrame(dibujar);
  }

  vista.ponerTema(document.documentElement.dataset.tema === "oscuro");
  vista.ponerVista(scene.dataset.view, false);
  marcarCapas();
  vista.dibujar(0);
  colocarLetreros();
  scene.classList.add("is-3d");

  window.office3d = {
    activo: true,
    acercar(zoom, pan, origen) {
      vista.acercar(zoom, pan, origen);
      pedirDibujo();
    }
  };
  document.dispatchEvent(new Event("office3d"));

  new MutationObserver(() => {
    vista.ponerVista(scene.dataset.view, !pocoMovimiento.matches);
    marcarCapas();
    scene.classList.remove("is-hover-3d");
    pedirDibujo();
  }).observe(scene, { attributes: true, attributeFilter: ["data-view"] });

  new MutationObserver(() => {
    vista.ponerTema(document.documentElement.dataset.tema === "oscuro");
    pedirDibujo();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });

  for (const imagen of scene.querySelectorAll(".scene-layer > .scene-image:first-child")) {
    new MutationObserver(() => {
      marcarCapas();
      pedirDibujo();
    }).observe(imagen, { attributes: true, attributeFilter: ["src"] });
  }
  // office.js vuelve a poner las posiciones guardadas de los letreros; en 3D mandan las del edificio.
  document.addEventListener("officechange", () => {
    marcarCapas();
    colocarLetreros();
  });

  new ResizeObserver(pedirDibujo).observe(scene);
  new IntersectionObserver(([entrada]) => {
    enPantalla = entrada.isIntersecting;
    if (enPantalla) pedirDibujo();
  }).observe(scene);
  document.addEventListener("visibilitychange", pedirDibujo);
  for (const panel of document.querySelectorAll("dialog")) {
    new MutationObserver(pedirDibujo).observe(panel, { attributes: true, attributeFilter: ["open"] });
  }
  pocoMovimiento.addEventListener("change", pedirDibujo);

  // Clic en un edificio o en una zona del cuarto: se comporta como el letrero correspondiente.
  scene.addEventListener("click", (event) => {
    if (!vista3D() || event.target.closest(CONTROLES)) return;
    const id = vista.elegir(event.clientX, event.clientY);
    const capa = capas[scene.dataset.view];
    const pin = id && capa?.querySelector(`button[data-location="${id}"]`);
    if (pin) pin.click();
  });

  let movimiento = null;
  scene.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const { clientX, clientY, target } = event;
    if (movimiento) cancelAnimationFrame(movimiento);
    movimiento = requestAnimationFrame(() => {
      movimiento = null;
      const id = vista3D() && !target.closest(CONTROLES) && !scene.classList.contains("is-dragging") ? vista.elegir(clientX, clientY) : null;
      scene.classList.toggle("is-hover-3d", Boolean(id));
      if (vista.resaltar(id)) pedirDibujo();
    });
  });
  scene.addEventListener("pointerleave", () => {
    scene.classList.remove("is-hover-3d");
    if (vista.resaltar(null)) pedirDibujo();
  });

  pedirDibujo();
}

// Quita la pantalla de carga de index.html cuando la oficina ya se ve (en 3D o con las ilustraciones).
function quitarCarga() {
  const carga = document.getElementById("carga-oficina");
  if (!carga) return;
  carga.classList.add("is-lista");
  setTimeout(() => carga.remove(), pocoMovimiento.matches ? 0 : 400);
}

if (puedeDibujar3D()) {
  try {
    iniciar();
  } catch (error) {
    scene.classList.remove("is-3d");
    scene.querySelector(".scene-3d")?.remove();
    console.info("La oficina se queda con las ilustraciones: no se pudo dibujar en 3D.", error);
  }
}
if (scene.classList.contains("is-3d")) {
  // Espera un cuadro para que el primer dibujo en 3D ya esté en pantalla al quitar la carga.
  requestAnimationFrame(quitarCarga);
} else {
  // Sin 3D se piden las ilustraciones y la carga se quita cuando la de esta vista ya se puede ver.
  scene.classList.add("is-plano");
  const imagen = capas[scene.dataset.view]?.querySelector(".scene-image");
  if (imagen) imagen.loading = "eager";
  Promise.resolve(imagen?.decode()).catch(() => {}).then(() => requestAnimationFrame(quitarCarga));
}
