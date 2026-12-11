(() => {
  "use strict";

  // Personas animadas de los interiores: el cuarto vacío más un recorte por persona.
  // Si falta algo, o se subió otra ilustración con el editor, se queda la ilustración completa.
  const artworkWidth = 1376;
  const artworkHeight = 768;
  const svgNS = "http://www.w3.org/2000/svg";
  const pieces = [
    "nc-administradora", "nc-recepcionista", "nc-clienta",
    "nc-costurera-telas", "nc-costurera-centro", "nc-costurera-derecha",
    "lafra-dibujante", "lafra-recepcionista", "lafra-cliente", "lafra-herrero", "lafra-soldador",
  ];
  const rooms = [
    { view: "interior", prefix: "nc-", full: "interior-nc.png", empty: "interior-nc-limpio.png" },
    { view: "lafra", prefix: "lafra-", full: "interior-lafra.png", empty: "interior-lafra-limpio.png" },
  ];
  const scene = document.getElementById("scene");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let positions = null;

  async function loadImage(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }

  function loadPositions() {
    positions ??= fetch("interior-sprites/personas.json").then((response) => {
      if (!response.ok) throw new Error("Faltan las posiciones de las personas.");
      return response.json();
    }).then((data) => data.posiciones);
    return positions;
  }

  function svg(tag, attrs) {
    const element = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    return element;
  }

  function animate(room) {
    const layer = scene.querySelector(`[data-layer="${room.view}"]`);
    const fullImage = layer.querySelector(".scene-image");
    const motionLayer = layer.querySelector(".interior-motion-layer");
    let ready = false;
    let mounting = null;

    async function mount() {
      const [emptyRoom, table] = await Promise.all([loadImage(room.empty), loadPositions()]);
      if (emptyRoom.naturalWidth !== artworkWidth || emptyRoom.naturalHeight !== artworkHeight) return;
      const names = pieces.filter((name) => name.startsWith(room.prefix));
      const sprites = await Promise.all(names.map(async (name) => {
        const [x, y, width, height] = table[name];
        const image = await loadImage("interior-sprites/" + name + ".png");
        if (image.naturalWidth !== width || image.naturalHeight !== height) throw new Error(name);
        return svg("image", { href: image.src, x, y, width, height, class: "interior-piece " + name });
      }));
      emptyRoom.className = "scene-image interior-clean-image";
      emptyRoom.alt = "";
      emptyRoom.draggable = false;
      fullImage.after(emptyRoom);
      motionLayer.append(...sprites);
      ready = true;
      update();
    }

    function update() {
      const original = fullImage.getAttribute("src") === room.full;
      const visible = scene.dataset.view === room.view && !document.hidden;
      // En 3D el cuarto se dibuja con la cámara: no hacen falta los recortes.
      const flat = !scene.classList.contains("is-3d");
      // Los recortes se descargan la primera vez que se entra al cuarto.
      if (original && visible && flat && !reduceMotion.matches && !mounting) {
        mounting = mount().catch(() => console.info("El interior usa su ilustración completa."));
      }
      const active = ready && original && !reduceMotion.matches;
      layer.classList.toggle("interior-ready", active);
      layer.classList.toggle("interior-paused", !active || !visible);
    }

    const observer = new MutationObserver(update);
    observer.observe(scene, { attributes: true, attributeFilter: ["data-view", "class"] });
    observer.observe(fullImage, { attributes: true, attributeFilter: ["src"] });
    document.addEventListener("visibilitychange", update);
    reduceMotion.addEventListener("change", update);
    update();
  }

  rooms.forEach(animate);
})();
