(() => {
  "use strict";

  // Acercamiento del mapa: ruedita del mouse, arrastre, pellizco en pantallas táctiles y botones.
  // Con la oficina en 3D (oficina-3d/inicio.js) lo hace la cámara y funciona también en los interiores.
  const minZoom = 1;
  const maxZoom = 2.5;
  const buttonStep = 1.4;
  const dragThreshold = 5;
  // Debe coincidir con transform-origin de .scene-exterior en board.css.
  const origin = { x: 0.5, y: 0.46 };

  const scene = document.getElementById("scene");
  const exterior = scene.querySelector(".scene-exterior");
  const controls = document.getElementById("map-zoom");
  const buttons = {
    in: controls.querySelector('[data-zoom="in"]'),
    out: controls.querySelector('[data-zoom="out"]'),
    reset: controls.querySelector('[data-zoom="reset"]')
  };

  // El desplazamiento se guarda como fracción del mapa para que resista cambios de tamaño de la ventana.
  let zoom = 1;
  const pan = { x: 0, y: 0 };
  const pointers = new Map();
  let gesture = null;
  let suppressClick = false;

  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const camera = () => (window.office3d?.activo ? window.office3d : null);

  function mark(name, value) {
    exterior.classList.toggle(name, value);
    scene.classList.toggle(name, value && Boolean(camera()));
  }

  function clampPan() {
    for (const axis of ["x", "y"]) {
      pan[axis] = clamp(pan[axis], (1 - zoom) * (1 - origin[axis]), (zoom - 1) * origin[axis]);
    }
  }

  function apply() {
    clampPan();
    const view = camera();
    if (view) {
      for (const name of ["--map-zoom", "--map-pan-x", "--map-pan-y"]) exterior.style.removeProperty(name);
      view.acercar(zoom, pan, origin);
    } else {
      exterior.style.setProperty("--map-zoom", zoom.toFixed(4));
      exterior.style.setProperty("--map-pan-x", `${(pan.x * 100).toFixed(3)}%`);
      exterior.style.setProperty("--map-pan-y", `${(pan.y * 100).toFixed(3)}%`);
    }
    mark("is-zoomed", zoom > minZoom);
    buttons.in.disabled = zoom >= maxZoom;
    buttons.out.disabled = zoom <= minZoom;
    buttons.reset.disabled = zoom <= minZoom;
  }

  function sceneFraction(clientX, clientY) {
    const box = scene.getBoundingClientRect();
    return { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height };
  }

  // Punto del mapa (sin acercar) que está bajo un punto de la pantalla.
  function mapPoint(screen) {
    return {
      x: origin.x + (screen.x - origin.x - pan.x) / zoom,
      y: origin.y + (screen.y - origin.y - pan.y) / zoom
    };
  }

  function placeMapPoint(point, screen, nextZoom) {
    zoom = clamp(nextZoom, minZoom, maxZoom);
    if (zoom < minZoom + 0.01) zoom = minZoom;
    pan.x = screen.x - origin.x - zoom * (point.x - origin.x);
    pan.y = screen.y - origin.y - zoom * (point.y - origin.y);
    apply();
  }

  function zoomAt(screen, nextZoom) {
    placeMapPoint(mapPoint(screen), screen, nextZoom);
  }

  function ease() {
    if (camera()) return;
    exterior.classList.add("is-easing");
    clearTimeout(ease.timer);
    ease.timer = setTimeout(() => exterior.classList.remove("is-easing"), 260);
  }

  function onMap() {
    return scene.dataset.view === "exterior" || Boolean(camera());
  }

  scene.addEventListener("wheel", (event) => {
    if (!onMap() || controls.contains(event.target)) return;
    event.preventDefault();
    const speed = event.deltaMode === 1 ? 0.05 : 0.0015;
    zoomAt(sceneFraction(event.clientX, event.clientY), zoom * Math.exp(-event.deltaY * speed));
  }, { passive: false });

  function startGesture() {
    const points = [...pointers.values()];
    if (points.length === 1) {
      gesture = { type: "pan", start: { ...points[0] }, pan: { ...pan }, moved: false };
    } else if (points.length === 2) {
      const middle = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      gesture = {
        type: "pinch",
        distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) || 1,
        zoom,
        point: mapPoint(sceneFraction(middle.x, middle.y)),
        moved: true
      };
    }
  }

  scene.addEventListener("pointerdown", (event) => {
    if (!onMap() || controls.contains(event.target) || (event.pointerType === "mouse" && event.button !== 0)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size > 2) return;
    if (pointers.size === 2) scene.setPointerCapture(event.pointerId);
    startGesture();
  });

  scene.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.values()];

    if (gesture.type === "pinch" && points.length >= 2) {
      const middle = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      placeMapPoint(gesture.point, sceneFraction(middle.x, middle.y), gesture.zoom * distance / gesture.distance);
      return;
    }

    if (gesture.type !== "pan" || zoom <= minZoom) return;
    const dx = event.clientX - gesture.start.x;
    const dy = event.clientY - gesture.start.y;
    if (!gesture.moved) {
      if (Math.hypot(dx, dy) < dragThreshold) return;
      gesture.moved = true;
      scene.setPointerCapture(event.pointerId);
      mark("is-dragging", true);
    }
    const box = scene.getBoundingClientRect();
    pan.x = gesture.pan.x + dx / box.width;
    pan.y = gesture.pan.y + dy / box.height;
    apply();
  });

  function endPointer(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (gesture?.moved) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
    }
    mark("is-dragging", false);
    gesture = null;
    if (pointers.size === 1) {
      startGesture();
      gesture.moved = true;
    }
  }

  scene.addEventListener("pointerup", endPointer);
  scene.addEventListener("pointercancel", endPointer);
  scene.addEventListener("lostpointercapture", endPointer);

  // Un arrastre no debe abrir el edificio donde se suelta el mouse.
  scene.addEventListener("click", (event) => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);

  controls.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-zoom]");
    if (!button) return;
    ease();
    const center = { x: 0.5, y: 0.5 };
    if (button.dataset.zoom === "in") zoomAt(center, zoom * buttonStep);
    else if (button.dataset.zoom === "out") zoomAt(center, zoom / buttonStep);
    else reset();
  });

  function reset() {
    zoom = minZoom;
    pan.x = 0;
    pan.y = 0;
    apply();
  }

  // En 3D cada vista tiene su propia cámara: al cambiar de vista se empieza sin acercamiento.
  new MutationObserver(() => {
    if (camera()) reset();
  }).observe(scene, { attributes: true, attributeFilter: ["data-view"] });
  document.addEventListener("office3d", reset);

  apply();
})();
