(() => {
  "use strict";

  const original = "showroom-estatico.png";
  const artworkWidth = 1376;
  const artworkHeight = 768;
  const svgNS = "http://www.w3.org/2000/svg";
  const scene = document.getElementById("scene");
  const interior = scene.querySelector(".scene-interior");
  const staticImage = interior.querySelector(".scene-image");
  const layer = interior.querySelector(".interior-motion-layer");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const pieces = [
    "rec-recepcionista-torso", "rec-recepcionista-brazo", "rec-clienta-1", "rec-clienta-2",
    "mesa-hombre-torso", "mesa-hombre-tableta", "mesa-mujer-torso", "mesa-mujer-tela",
    "taller-costurera-cuerpo", "taller-costurera-manos", "taller-maquina-aguja",
  ];
  let ready = false;
  let mounting = null;

  function updatePlayback() {
    // El showroom dibujado (escenas.js) aún no lleva personas: las capas animadas
    // solo se usan sobre la ilustración en imagen.
    const rendered = interior.classList.contains("scene-rendered");
    if (!rendered && staticImage.getAttribute("src") === original && !mounting) {
      mounting = mount().catch(() => console.info("El showroom usa su ilustración estática."));
    }
    const useLayers = ready && !rendered && !reduceMotion.matches && staticImage.getAttribute("src") === original;
    interior.classList.toggle("interior-ready", useLayers);
    interior.classList.toggle("interior-paused", !useLayers || scene.dataset.view !== "interior" || document.hidden);
  }

  const observer = new MutationObserver(updatePlayback);
  observer.observe(scene, { attributes: true, attributeFilter: ["data-view"] });
  observer.observe(staticImage, { attributes: true, attributeFilter: ["src"] });
  observer.observe(interior, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", updatePlayback);
  reduceMotion.addEventListener("change", updatePlayback);
  updatePlayback();

  async function loadImage(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }

  function svg(tag, attrs) {
    const element = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    return element;
  }

  async function mount() {
    const [cleanMap, manifestResponse] = await Promise.all([
      loadImage("showroom-limpio.png"),
      fetch("interior-sprites/posiciones.json"),
    ]);
    if (!manifestResponse.ok || cleanMap.naturalWidth !== artworkWidth || cleanMap.naturalHeight !== artworkHeight) return;
    const { positions, laptop } = await manifestResponse.json();
    const sprites = await Promise.all(pieces.map(async (name) => {
      const [x, y, width, height] = positions[name];
      const image = await loadImage("interior-sprites/" + name + ".png");
      if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error(name);
      const props = { href: image.src, x, y, width, height };
      if (name !== "taller-maquina-aguja") return svg("image", { ...props, class: "interior-piece " + name });
      const needle = svg("g", {});
      needle.append(
        svg("image", { ...props, class: "interior-piece aguja-activa" }),
        svg("image", { ...props, class: "interior-piece aguja-en-pausa" })
      );
      return needle;
    }));
    cleanMap.className = "scene-image interior-clean-image";
    cleanMap.alt = "";
    cleanMap.draggable = false;
    staticImage.after(cleanMap);
    layer.append(...sprites, svg("polygon", { points: laptop, class: "interior-piece estudio-laptop-pantalla" }));
    ready = true;
    updatePlayback();
  }
  updatePlayback();
})();
