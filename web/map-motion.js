(() => {
  "use strict";

  const svgNamespace = "http://www.w3.org/2000/svg";

  // Recorte, ruta, velocidad, espera inicial y pausa entre recorridos.
  const routes = [
    ["car-burgundy", [[191, 210], [114, 254]], 53, 0.6, 2.5],
    ["car-green-lafra", [[610, 663], [16, 320]], 55, 1.1, 2],
    ["car-red", [[610, 663], [16, 320]], 55, 6.7, 2],
    ["car-green", [[90, 437], [655, 762]], 56, 0.3, 1.8],
    ["car-black", [[1350, 321], [745, 671]], 57, 0, 2],
    ["ped-pink-left", [[60, 252], [155, 197]], 19, 0.2, 1.1],
    ["ped-pink-pair", [[311, 98], [439, 24]], 19, 0.1, 1.3],
    ["ped-blue-pair", [[452, 32], [330, 102]], 18, 1, 1.4],
    ["ped-man-backpack", [[170, 348], [443, 506]], 24, 0.4, 1.7],
    ["ped-man-green", [[215, 565], [326, 628]], 21, 0.1, 1.5],
    ["ped-red-park", [[338, 632], [248, 580]], 19, 0.7, 1.5],
    ["ped-orange-crosswalk", [[440, 705], [494, 736]], 19, 0.6, 1],
    ["ped-woman-gold", [[535, 564], [686, 651], [790, 591]], 22, 0.1, 2.2],
    ["ped-man-blue", [[1053, 435], [1220, 339]], 23, 0, 1.4],
    ["ped-green-north", [[1030, 80], [1130, 137]], 19, 0.3, 1.2],
    ["ped-pale-north", [[1178, 164], [1290, 229]], 20, 1.1, 1.5],
    ["ped-brown-east", [[1250, 598], [1338, 547]], 19, 0.5, 1.2]
  ];
  const nightLights = [
    [563, 385, 51, 0.33], [627, 421, 48, 0.33], [772, 402, 48, 0.33], [838, 366, 51, 0.33],
    [687, 584, 57, 0.4], [690, 95, 48, 0.28], [162, 355, 34, 0.25], [1228, 335, 34, 0.25]
  ];

  const scene = document.getElementById("scene");
  const exterior = scene.querySelector(".scene-exterior");
  const image = exterior.querySelector(".scene-image");
  const facade = exterior.querySelector(".scene-motion-facade");
  const cleanMap = new Image();
  cleanMap.className = "scene-image scene-motion-background";
  cleanMap.alt = "";
  cleanMap.draggable = false;
  const actorsLayer = document.getElementById("motion-actors");
  const lightsLayer = document.getElementById("motion-night-lights");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function svg(tag, attributes) {
    const element = document.createElementNS(svgNamespace, tag);
    for (const [key, value] of Object.entries(attributes)) {
      element.setAttribute(key, value);
    }
    return element;
  }

  async function createActor([name, points, speed, startDelay, repeatDelay]) {
    const artwork = new Image();
    artwork.src = "sprites/" + name + ".png";
    await artwork.decode();
    const car = name.startsWith("car-");
    const { naturalWidth: width, naturalHeight: height } = artwork;
    const root = svg("g", { opacity: 0 });
    root.append(
      svg("ellipse", { cx: 0, cy: car ? 8 : 0, rx: car ? width * 0.32 : width * 0.28, ry: car ? 8 : 2.6, opacity: car ? 0.22 : 0.28 }),
      svg("image", {
        class: car ? "car-sprite" : "pedestrian-sprite",
        href: artwork.src,
        x: -width / 2,
        y: car ? -height * 0.57 : 1 - height,
        width,
        height
      })
    );

    let length = 0;
    const segments = points.slice(1).map(([endX, endY], index) => {
      const [x, y] = points[index];
      const dx = endX - x;
      const dy = endY - y;
      const size = Math.hypot(dx, dy);
      const segment = { x, y, dx, dy, size, start: length, end: length + size };
      length += size;
      return segment;
    });
    return { root, car, speed, startDelay, repeatDelay, segments, length, y: points[0][1] };
  }

  let actors = [];
  const defs = svg("defs", {});
  const glow = svg("radialGradient", { id: "map-motion-glow" });
  glow.append(
    svg("stop", { offset: "0%", "stop-color": "#FFE29A" }),
    svg("stop", { offset: "100%", "stop-color": "#FFE29A", "stop-opacity": 0 })
  );
  defs.append(glow);
  lightsLayer.append(defs);
  for (const [cx, cy, r, opacity] of nightLights) {
    lightsLayer.append(svg("circle", { cx, cy, r, opacity, fill: "url(#map-motion-glow)" }));
  }

  function updateDayNight() {
    // El tema de la oficina (office-theme.js) decide: claro es de día y oscuro es de noche.
    const period = document.documentElement.dataset.tema === "claro" ? "day" : "night";
    if (scene.dataset.timePeriod !== period) scene.dataset.timePeriod = period;
  }

  function drawActor(actor, time) {
    const activeTime = time - actor.startDelay;
    const travelTime = actor.length / actor.speed;
    const phase = activeTime % (travelTime + actor.repeatDelay);
    if (activeTime < 0 || phase >= travelTime) {
      if (actor.root.getAttribute("opacity") !== "0") actor.root.setAttribute("opacity", 0);
      return;
    }

    const distance = phase * actor.speed;
    const segment = actor.segments.find(({ end }) => distance <= end);
    const progress = (distance - segment.start) / segment.size;
    const x = segment.x + segment.dx * progress;
    const y = segment.y + segment.dy * progress;
    const direction = !actor.car && segment.dx < 0 ? " scale(-1 1)" : "";
    const fadeDistance = actor.car ? 43 : 14;

    actor.y = y;
    actor.root.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})${direction}`);
    actor.root.setAttribute("opacity", Math.min(1, distance / fadeDistance, (actor.length - distance) / fadeDistance).toFixed(2));
  }

  let elapsed = 0;
  let previousTimestamp = null;
  let frame = null;

  function tick(timestamp) {
    if (previousTimestamp !== null) elapsed += Math.min((timestamp - previousTimestamp) / 1000, 0.1);
    previousTimestamp = timestamp;
    for (const actor of actors) drawActor(actor, elapsed);
    actors.sort((a, b) => a.y - b.y);
    let next = actorsLayer.firstElementChild;
    for (const { root } of actors) {
      if (root !== next) actorsLayer.insertBefore(root, next);
      next = root.nextElementSibling;
    }
    frame = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    // El mapa dibujado (escenas.js) aún no lleva gente ni autos: la animación
    // solo corre sobre la ilustración en imagen.
    const rendered = exterior.classList.contains("scene-rendered");
    const usesOriginalMap = !rendered && image.getAttribute("src") === facade.getAttribute("src");
    if (usesOriginalMap) loadActors();
    const showActors = usesOriginalMap && actors.length > 0 && !reducedMotion.matches;
    const shouldRun = showActors && scene.dataset.view === "exterior" && !document.hidden;
    exterior.classList.toggle("motion-inactive", !usesOriginalMap);
    exterior.classList.toggle("motion-ready", showActors);
    exterior.classList.toggle("motion-paused", !shouldRun);

    if (shouldRun && frame === null) {
      frame = requestAnimationFrame(tick);
    } else if (!shouldRun && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
      previousTimestamp = null;
    }
  }

  const observer = new MutationObserver(updatePlayback);
  observer.observe(scene, { attributes: true, attributeFilter: ["data-view"] });
  observer.observe(image, { attributes: true, attributeFilter: ["src"] });
  observer.observe(exterior, { attributes: true, attributeFilter: ["class"] });
  reducedMotion.addEventListener("change", updatePlayback);
  document.addEventListener("visibilitychange", () => {
    updateDayNight();
    updatePlayback();
  });
  new MutationObserver(updateDayNight).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
  let loading = null;

  function loadActors() {
    if (loading) return;
    cleanMap.src = "mapa-limpio.png";
    loading = Promise.all([cleanMap.decode(), facade.decode(), ...routes.map(createActor)]).then(([, , ...loadedActors]) => {
      // Keep the illustrated original visible unless the entire animated scene is ready.
      if (cleanMap.naturalWidth !== 1376 || cleanMap.naturalHeight !== 768) return;
      actors = loadedActors;
      image.after(cleanMap);
      actorsLayer.append(...actors.map(({ root }) => root));
      updatePlayback();
    }).catch((error) => console.warn("El mapa animado no se pudo cargar. Se conserva la ilustración original.", error));
  }

  updateDayNight();
  updatePlayback();
})();
