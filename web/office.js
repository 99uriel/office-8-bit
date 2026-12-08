(() => {
  const byId = (id) => document.getElementById(id);
  const views = {
    exterior: ["nancy", "lafra", "lifiore"],
    interior: ["estudio", "recepcion", "taller"],
    lafra: ["lafra-estudio", "lafra-taller", "lafra-crm"]
  };
  const originalImages = {
    exterior: "mapa-lafra.jpg",
    interior: "showroom-estatico.png",
    lafra: "lafra-interior.jpg"
  };
  const width = 1376;
  const height = 768;
  const businesses = views.exterior;
  const scene = byId("scene");
  const editor = byId("office-editor");
  const form = byId("office-editor-form");
  const editView = byId("office-edit-view");
  const editLocation = byId("office-edit-location");
  const editorStatus = byId("office-editor-status");
  const editorControls = form.querySelectorAll("input, textarea, select, button[type=submit], #office-restore-image");
  const reload = byId("office-retry-load");
  const businessDialog = byId("office-business");
  const businessSelect = byId("office-business-select");
  const businessFields = byId("office-business-fields");
  const preview = byId("office-preview");
  const previewImage = byId("office-preview-image");
  const previewPin = byId("office-preview-pin");
  const previewPolygon = byId("office-preview-polygon");
  const upload = byId("office-scene-image");
  const mapsFrame = byId("office-maps-frame");
  const imageStatus = byId("office-image-status");
  const fields = {
    label: byId("office-pin-label"),
    detail: byId("office-pin-detail"),
    x: byId("office-pin-x"),
    y: byId("office-pin-y"),
    points: byId("office-pin-points"),
    address: byId("office-address"),
    facebookUrl: byId("office-facebook-url"),
    facebookPageId: byId("office-facebook-id"),
    googleEmbedUrl: byId("office-google-embed"),
    googleLocationId: byId("office-google-location-id")
  };

  const pins = [...scene.querySelectorAll("button[data-location]")];
  const locations = Object.fromEntries(pins.map((pin) => {
    const id = pin.dataset.location;
    const polygon = scene.querySelector(`polygon[data-location="${id}"]`);
    return [id, {
      pin,
      polygon,
      label: pin.querySelector(".pin-label"),
      detail: pin.querySelector(".pin-detail")
    }];
  }));
  const originals = Object.fromEntries(Object.entries(locations).map(([id, location]) => {
    return [id, {
      label: location.label.textContent,
      detail: location.detail.textContent,
      x: parseFloat(location.pin.style.getPropertyValue("--x")),
      y: parseFloat(location.pin.style.getPropertyValue("--y")),
      points: parsePoints(location.polygon.getAttribute("points")),
      address: "",
      facebookUrl: "",
      facebookPageId: "",
      googleEmbedUrl: "",
      googleLocationId: ""
    }];
  }));

  let officeState = { revision: null, locations: {}, assets: {} };
  let loadingOffice = null;
  let draft = null;
  let currentBusiness = "nancy";
  let pendingImages = {};
  let imageLoading = false;
  let saving = false;
  let selectionVersion = 0;

  window.office = {
    nameOf: (id, fallback) => officeState.locations[id]?.label ?? fallback ?? originals[id]?.label ?? id,
    detailOf: (id, fallback) => officeState.locations[id]?.detail ?? fallback ?? originals[id]?.detail ?? "",
    useBusiness: (id) => {
      if (businesses.includes(id)) currentBusiness = id;
    },
    openBusiness: (id) => {
      if (!businesses.includes(id) || businessDialog.open) return;
      currentBusiness = id;
      return openBusiness();
    },
    marketingSnapshot: (id) => ({
      facebook: {
        report: cachedFacebook.get(id),
        pending: pendingFacebook.has(id),
        configured: !!locationOf(id).facebookPageId
      },
      google: {
        report: cachedGooglePerformance.get(id),
        pending: pendingGooglePerformance.has(id),
        configured: !!locationOf(id).googleLocationId
      }
    }),
    refreshMarketing: async (id) => {
      if (!businesses.includes(id)) return;
      await loadOffice();
      await Promise.all([queryFacebook(id), queryGooglePerformance(id)]);
    }
  };

  function parsePoints(text) {
    const positions = text.trim().split(/\s+/).map((pair) => pair.split(","));
    if (positions.length < 3 || positions.length > 32) return null;
    const numbers = [];
    for (const pair of positions) {
      if (pair.length !== 2 || pair.some((coordinate) => coordinate.trim() === "")) return null;
      const [x, y] = pair.map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > width || y < 0 || y > height) return null;
      numbers.push([x, y]);
    }
    const areaTwice = numbers.reduce((area, [x, y], index) => {
      const [nextX, nextY] = numbers[(index + 1) % numbers.length];
      return area + x * nextY - nextX * y;
    }, 0);
    return Math.abs(areaTwice) >= 2 ? numbers : null;
  }

  function formatPoints(points) {
    return points.map((pair) => pair.join(",")).join(" ");
  }

  function publicUrl(value, allowed) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && !url.port && allowed(url) ? url.href : "";
    } catch {
      return "";
    }
  }

  function facebookUrl(value) {
    return publicUrl(value, (url) => /^(www\.|m\.)?facebook\.com$/.test(url.hostname));
  }

  function mapsUrl(value) {
    return publicUrl(value, (url) => /^(www\.)?google\.com$/.test(url.hostname) && /^\/maps(?:\/|$)/.test(url.pathname));
  }

  function embedUrl(value) {
    return publicUrl(value, (url) => /^(www\.)?google\.com$/.test(url.hostname) &&
      url.pathname === "/maps/embed" && /^\?pb=![a-zA-Z0-9!._~+%,-]+$/.test(url.search) && !url.hash);
  }

  function mapsEmbedResponse(value) {
    return embedUrl(value) || publicUrl(value, (url) => url.hostname === "www.google.com" &&
      url.pathname === "/maps/embed/v1/place" && url.searchParams.has("key") && url.searchParams.has("q"));
  }

  async function requestJson(url, payload) {
    const response = await fetch(url, payload === undefined ? { cache: "no-store" } : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) {
      const error = new Error(body?.error || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return body;
  }

  function imageUrl(view) {
    const hash = officeState.assets[view];
    return /^[a-f0-9]{64}$/.test(hash) ? `/office-assets/${hash}.png` : originalImages[view];
  }

  function locationOf(id) {
    const location = { ...originals[id], ...officeState.locations[id] };
    if (id === "lafra" && location.detail === "Próximamente") location.detail = originals.lafra.detail;
    return location;
  }

  function facebookConnectionKey(id) {
    const { facebookPageId, facebookUrl: pageUrl } = locationOf(id);
    return JSON.stringify([facebookPageId, pageUrl]);
  }

  function applyOffice(state) {
    const previousConnections = businesses.map((id) => ({
      id,
      facebook: facebookConnectionKey(id),
      google: locationOf(id).googleLocationId
    }));
    officeState = state;
    for (const { id, facebook, google } of previousConnections) {
      if (facebook !== facebookConnectionKey(id)) {
        stopMonitoring(id);
        cachedFacebook.delete(id);
      }
      if (google !== locationOf(id).googleLocationId) cachedGooglePerformance.delete(id);
    }
    for (const [id, elements] of Object.entries(locations)) {
      const location = locationOf(id);
      elements.label.textContent = location.label;
      elements.detail.textContent = location.detail;
      elements.detail.hidden = !location.detail;
      elements.pin.style.setProperty("--x", `${location.x}%`);
      elements.pin.style.setProperty("--y", `${location.y}%`);
      elements.polygon.setAttribute("points", formatPoints(location.points));
    }
    for (const view of Object.keys(views)) {
      const img = scene.querySelector(`[data-layer="${view}"] img`);
      const next = imageUrl(view);
      if (img.getAttribute("src") !== next) img.src = next;
    }
    document.dispatchEvent(new Event("officechange"));
  }

  function loadOffice() {
    if (!loadingOffice) {
      loadingOffice = requestJson("/api/office").then(applyOffice).finally(() => {
        loadingOffice = null;
      });
    }
    return loadingOffice;
  }

  function selectOptions(select, ids, activeId, texts) {
    const options = ids.map((id) => new Option(texts(id), id));
    select.replaceChildren(...options);
    if (ids.includes(activeId)) select.value = activeId;
  }

  function setEditorBusy(value) {
    for (const control of editorControls) control.disabled = value;
    byId("office-editor-close").disabled = saving;
  }

  function captureLocation() {
    if (!editLocation.value || !draft) return;
    const values = draft[editLocation.value];
    for (const [name, control] of Object.entries(fields)) {
      if (!businessFields.contains(control) || businesses.includes(editLocation.value)) values[name] = control.value;
    }
    editLocation.selectedOptions[0].textContent = values.label.trim() || originals[editLocation.value].label;
  }

  function selectLocation(id) {
    const values = draft[id];
    businessFields.hidden = !businesses.includes(id);
    businessFields.disabled = businessFields.hidden;
    for (const [name, control] of Object.entries(fields)) control.value = values[name];
    showPreview();
  }

  function selectView(view, activeId) {
    selectOptions(editLocation, views[view], activeId, (id) => draft[id].label.trim() || originals[id].label);
    upload.value = "";
    selectLocation(editLocation.value);
  }

  function showPreview() {
    const values = draft[editLocation.value];
    const view = editView.value;
    const pending = pendingImages[view];
    const nextImage = pending ? pending.url : pending === null ? originalImages[view] : imageUrl(view);
    if (previewImage.getAttribute("src") !== nextImage) previewImage.src = nextImage;
    imageStatus.textContent = pending ? "Imagen seleccionada. Guarda para aplicarla." :
      pending === null ? "Se restaurará la imagen original al guardar." : "";
    const points = parsePoints(values.points);
    previewPolygon.setAttribute("points", points ? formatPoints(points) : "");
    previewPin.textContent = values.label.trim() || originals[editLocation.value].label;
    previewPin.style.left = `${values.x === "" ? 50 : Number(values.x)}%`;
    previewPin.style.top = `${values.y === "" ? 50 : Number(values.y)}%`;
  }

  function releaseImage(view) {
    if (pendingImages[view]) URL.revokeObjectURL(pendingImages[view].url);
  }

  function resetDraft() {
    for (const view of Object.keys(views)) releaseImage(view);
    pendingImages = {};
    draft = Object.fromEntries(Object.keys(originals).map((id) => {
      const values = locationOf(id);
      return [id, { ...values, points: formatPoints(values.points) }];
    }));
  }

  async function refreshEditor() {
    editorStatus.textContent = "Cargando configuración local…";
    reload.hidden = true;
    setEditorBusy(true);
    try {
      await loadOffice();
      if (!editor.open) return;
      resetDraft();
      selectView(editView.value);
      editorStatus.textContent = "";
      setEditorBusy(false);
      editView.focus();
    } catch (error) {
      if (!editor.open) return;
      editorStatus.textContent = `No se pudo cargar la configuración. ${error.message}`;
      reload.hidden = false;
    }
  }

  byId("btn-edit-office").addEventListener("click", () => {
    editView.value = scene.dataset.view;
    editor.showModal();
    refreshEditor();
  });
  byId("office-editor-close").addEventListener("click", () => editor.close());
  reload.addEventListener("click", refreshEditor);
  editor.addEventListener("cancel", (event) => {
    if (saving) event.preventDefault();
  });
  editor.addEventListener("close", () => {
    for (const view of Object.keys(views)) releaseImage(view);
    pendingImages = {};
    draft = null;
    previewImage.removeAttribute("src");
  });

  editView.addEventListener("change", () => {
    selectView(editView.value);
  });
  editLocation.addEventListener("change", () => {
    selectLocation(editLocation.value);
  });
  for (const control of Object.values(fields)) {
    control.addEventListener("input", () => {
      captureLocation();
      showPreview();
    });
  }
  preview.addEventListener("click", (event) => {
    if (!draft || saving || editView.disabled) return;
    const rect = preview.getBoundingClientRect();
    const percentage = (point, start, size) => Math.round(Math.min(1, Math.max(0, (point - start) / size)) * 1000) / 10;
    fields.x.value = percentage(event.clientX, rect.left, rect.width);
    fields.y.value = percentage(event.clientY, rect.top, rect.height);
    captureLocation();
    showPreview();
  });

  upload.addEventListener("change", async () => {
    const file = upload.files[0];
    if (!file || !draft) return;
    const session = draft;
    const view = editView.value;
    const url = URL.createObjectURL(file);
    imageLoading = true;
    byId("office-save").disabled = true;
    upload.disabled = true;
    byId("office-restore-image").disabled = true;
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error("La imagen supera 8 MiB.");
      const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const signature = [137, 80, 78, 71, 13, 10, 26, 10];
      if (!signature.every((byte, index) => byte === header[index])) throw new Error("Selecciona una imagen PNG.");
      const image = new Image();
      image.src = url;
      await image.decode();
      if (image.naturalWidth !== width || image.naturalHeight !== height) {
        throw new Error("La imagen debe medir 1376 × 768 píxeles.");
      }
      if (draft !== session) return;
      releaseImage(view);
      pendingImages[view] = { file, url };
      editorStatus.textContent = "";
      showPreview();
    } catch (error) {
      if (draft === session) editorStatus.textContent = error.message;
    } finally {
      if (pendingImages[view]?.url !== url) URL.revokeObjectURL(url);
      imageLoading = false;
      if (draft === session) {
        byId("office-save").disabled = false;
        upload.disabled = false;
        byId("office-restore-image").disabled = false;
        upload.value = "";
      }
    }
  });
  byId("office-restore-image").addEventListener("click", () => {
    const view = editView.value;
    releaseImage(view);
    pendingImages[view] = null;
    upload.value = "";
    showPreview();
  });

  function normalizedLocations() {
    const output = {};
    for (const [id, values] of Object.entries(draft)) {
      const location = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value).trim()]));
      let message = "";
      if (!location.label || location.label.length > 70) message = "Escribe un nombre de hasta 70 caracteres.";
      if (location.detail.length > 120) message = "El texto secundario admite hasta 120 caracteres.";
      if (!location.x || !location.y || [location.x, location.y].some((value) => !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100)) {
        message = "X e Y deben estar entre 0 y 100.";
      }
      location.points = parsePoints(location.points);
      if (!location.points) message = "El contorno debe tener de 3 a 32 pares x,y válidos.";
      if (location.address.length > 300) message = "La dirección admite hasta 300 caracteres.";
      if (location.facebookUrl && (!facebookUrl(location.facebookUrl) || location.facebookUrl.length > 512)) {
        message = "Introduce una URL HTTPS de una página pública de Facebook.";
      }
      if (location.facebookPageId && !/^[0-9]{1,30}$/.test(location.facebookPageId)) {
        message = "El ID de página de Meta debe tener de 1 a 30 dígitos.";
      }
      if (location.googleLocationId && !/^[0-9]{1,40}$/.test(location.googleLocationId)) {
        message = "El ID de ubicación de Google debe tener de 1 a 40 dígitos.";
      }
      if (location.googleEmbedUrl && (!embedUrl(location.googleEmbedUrl) || location.googleEmbedUrl.length > 4096)) {
        message = "Introduce la URL del mapa insertado que Google Maps genera al compartir.";
      }
      if (message) {
        editView.value = Object.keys(views).find((view) => views[view].includes(id));
        selectView(editView.value, id);
        throw new Error(`${location.label || originals[id].label}. ${message}`);
      }
      location.x = Number(location.x);
      location.y = Number(location.y);
      const changed = Object.fromEntries(Object.entries(location).filter(([name, value]) => {
        return JSON.stringify(value) !== JSON.stringify(originals[id][name]);
      }));
      if (Object.keys(changed).length) output[id] = changed;
    }
    return output;
  }

  function readBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(new Error("No se pudo leer el archivo PNG."));
      reader.readAsDataURL(file);
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving || !draft || imageLoading) return;
    let normalized;
    try {
      captureLocation();
      normalized = normalizedLocations();
    } catch (error) {
      editorStatus.textContent = error.message;
      return;
    }
    saving = true;
    setEditorBusy(true);
    editorStatus.textContent = "Guardando cambios…";
    try {
      const payload = { revision: officeState.revision, locations: normalized };
      if (Object.keys(pendingImages).length) {
        const images = await Promise.all(Object.entries(pendingImages).map(async ([view, image]) => {
          return [view, image ? await readBase64(image.file) : null];
        }));
        payload.images = Object.fromEntries(images);
      }
      applyOffice(await requestJson("/api/office", payload));
      editor.close();
      setSceneNotice("Configuración de la oficina guardada.", true);
    } catch (error) {
      editorStatus.textContent = error.status === 409
        ? "Otra ventana guardó cambios. Recarga la configuración antes de volver a editar."
        : `No se pudo guardar. ${error.message}`;
      reload.hidden = error.status !== 409;
    } finally {
      saving = false;
      setEditorBusy(false);
      if (!reload.hidden) byId("office-save").disabled = true;
    }
  });

  function setLink(id, url) {
    const anchor = byId(id);
    anchor.hidden = !url;
    if (url) anchor.href = url;
    else anchor.removeAttribute("href");
  }

  function renderBusiness() {
    selectionVersion += 1;
    const business = locationOf(businessSelect.value);
    const facebook = facebookUrl(business.facebookUrl);
    setLink("office-facebook-link", facebook);
    byId("office-facebook-message").textContent = facebook ? "Página pública configurada." :
      "Puedes agregar la página desde Editar oficina.";
    renderFacebook(businessSelect.value);
    renderGooglePerformance(businessSelect.value);
    setLink("office-maps-link", "");
    byId("office-maps-connect").disabled = false;
    byId("office-maps-message").textContent = business.address || (business.googleEmbedUrl
      ? "Mapa configurado." : "Puedes agregar la ubicación desde Editar oficina.");
    mapsFrame.replaceChildren();
  }

  async function openBusiness() {
    selectOptions(businessSelect, businesses, currentBusiness, window.office.nameOf);
    renderBusiness();
    businessDialog.showModal();
    if (officeState.revision === null) {
      try {
        await loadOffice();
        if (!businessDialog.open) return;
        selectOptions(businessSelect, businesses, businessSelect.value, window.office.nameOf);
        renderBusiness();
      } catch {
        byId("office-facebook-message").textContent = "No se pudo cargar la configuración local.";
      }
    }
  }
  byId("btn-business-info").addEventListener("click", openBusiness);
  byId("office-business-close").addEventListener("click", () => businessDialog.close());
  businessDialog.addEventListener("close", () => {
    selectionVersion += 1;
    mapsFrame.replaceChildren();
  });
  businessSelect.addEventListener("change", () => {
    currentBusiness = businessSelect.value;
    renderBusiness();
  });

  byId("office-maps-connect").addEventListener("click", async (event) => {
    const trigger = event.currentTarget;
    const version = selectionVersion;
    trigger.disabled = true;
    try {
      const data = await requestJson("/api/office/connections", { business: businessSelect.value, provider: "google" });
      if (version !== selectionVersion) return;
      const link = mapsUrl(data.link);
      const embed = mapsEmbedResponse(data.embed);
      setLink("office-maps-link", link);
      mapsFrame.replaceChildren();
      if (embed) {
        const iframe = document.createElement("iframe");
        iframe.title = `Ubicación de ${window.office.nameOf(businessSelect.value)} en Google Maps`;
        iframe.referrerPolicy = embedUrl(embed) ? "no-referrer" : "strict-origin-when-cross-origin";
        iframe.src = embed;
        mapsFrame.appendChild(iframe);
      }
      const message = byId("office-maps-message");
      if (!link && !embed) message.textContent = "Agrega una dirección o un mapa insertado en Editar oficina.";
      else if (!link) message.textContent = "Puedes explorar el mapa insertado.";
      else if (!embed) message.textContent = "Abre el enlace para ver la ubicación en Google Maps.";
    } catch (error) {
      if (version === selectionVersion) byId("office-maps-message").textContent = error.message;
    } finally {
      if (version === selectionVersion) trigger.disabled = false;
    }
  });

  const cachedFacebook = new Map();
  const cachedGooglePerformance = new Map();
  const pendingFacebook = new Set();
  const pendingGooglePerformance = new Set();
  const monitoredBusinesses = new Set();
  const notifications = new Map();
  const formatNumber = new Intl.NumberFormat("es-MX");

  function renderMetrics(id, entries) {
    const blocks = entries.map(([label, value]) => {
      const block = document.createElement("div");
      const term = document.createElement("dt");
      const count = document.createElement("dd");
      term.textContent = label;
      count.textContent = Number.isFinite(value) ? formatNumber.format(value) : "No disponible";
      count.classList.toggle("metric-unavailable", !Number.isFinite(value));
      block.append(term, count);
      return block;
    });
    byId(id).replaceChildren(...blocks);
  }

  function setActivityBadge() {
    let total = 0;
    for (const notice of notifications.values()) {
      total += (notice.unread ?? 0) + (notice.comments ?? 0) + Math.max(notice.reactions ?? 0, notice.likes ?? 0);
    }
    const badge = byId("office-activity-badge");
    badge.hidden = !total;
    badge.textContent = total ? formatNumber.format(total) : "";
    if (total) badge.setAttribute("aria-label", `${total} avisos de Facebook`);
    else badge.removeAttribute("aria-label");
  }

  function renderNotification(id) {
    const enabled = monitoredBusinesses.has(id);
    const notice = notifications.get(id);
    byId("office-facebook-watch").checked = enabled;
    byId("office-facebook-clear").hidden = !notice || !(notice.comments || notice.reactions || notice.likes);
    const message = byId("office-facebook-notifications");
    if (!enabled) {
      message.textContent = "";
      return;
    }
    if (!notice) {
      message.textContent = "Consultando la actividad de esta página…";
      return;
    }
    const describe = (value, label, missing) => Number.isFinite(value) ? `${formatNumber.format(value)} ${label}` : missing;
    const activity = [
      describe(notice.unread, "mensajes sin leer", "Sin datos de mensajes sin leer"),
      describe(notice.comments, "comentarios nuevos", "Sin datos de comentarios"),
      describe(notice.reactions, "reacciones nuevas", "Sin datos de reacciones"),
      describe(notice.likes, "Me gusta nuevos", "Sin datos de Me gusta")
    ];
    message.textContent = activity.join(" · ");
  }

  function renderFacebook(id) {
    const data = cachedFacebook.get(id);
    const button = byId("office-facebook-connect");
    const message = byId("office-facebook-message");
    const report = byId("office-facebook-report");
    button.disabled = pendingFacebook.has(id);
    report.hidden = data?.status !== "connected";
    renderNotification(id);
    if (!data) {
      if (button.disabled) message.textContent = "Consultando Meta…";
      return;
    }
    if (data.error) {
      message.textContent = data.error;
      return;
    }
    if (data.status === "unconfigured") {
      message.textContent = "Configura el ID de la página y el acceso local a Meta para consultar su actividad.";
      return;
    }
    message.textContent = data.name || window.office.nameOf(id);
    const link = facebookUrl(data.link);
    if (link) setLink("office-facebook-link", link);

    const { metrics = {}, activity = {}, audience = {} } = data;
    const period = [`Últimos ${metrics.period_days ?? 28} días`];
    if (metrics.measured_at) {
      const measured = new Date(metrics.measured_at);
      if (Number.isFinite(measured.getTime())) period.push(`Datos hasta ${measured.toLocaleDateString("es-MX", {timeZone: "UTC"})}`);
    }
    byId("office-facebook-period").textContent = period.join(" · ");
    renderMetrics("office-facebook-metrics", [
      ["Visualizaciones", metrics.views],
      ["Alcance", metrics.reach],
      ["Seguidores actuales", data.followers],
      ["Vistas de seguidores", audience.follower_views],
      ["Vistas de no seguidores", audience.non_follower_views]
    ]);

    const audienceMessage = byId("office-facebook-audience-message");
    const countries = Array.isArray(audience.countries) ? audience.countries : null;
    audienceMessage.textContent = countries ? (countries.length ? "Países con más seguidores" : "Sin datos de países para mostrar.") :
      "Distribución geográfica no disponible.";
    const audienceEntries = (countries || []).slice(0, 5).map(({ label, count }) => {
      const entry = document.createElement("li");
      entry.textContent = `${label} · ${formatNumber.format(count)}`;
      return entry;
    });
    byId("office-facebook-audience").replaceChildren(...audienceEntries);

    const postScope = Number.isFinite(activity.recent_post_count)
      ? `${formatNumber.format(activity.recent_post_count)} publicaciones recientes` : "Publicaciones recientes";
    byId("office-facebook-activity-scope").textContent =
      `${postScope} y hasta ${activity.conversation_limit ?? 25} conversaciones. Las métricas dependen del acceso concedido a Meta.`;
    renderMetrics("office-facebook-activity", [
      ["Mensajes sin leer", activity.unread_messages],
      ["Comentarios", activity.comments],
      ["Reacciones", activity.reactions],
      ["Me gusta", activity.likes]
    ]);
  }

  function updateNotifications(id, activity, previous) {
    if (!monitoredBusinesses.has(id)) return;
    const old = notifications.get(id);
    const accumulated = (current, prior, known) => {
      if (!Number.isFinite(current)) return known || null;
      const newCount = Number.isFinite(prior) ? Math.max(0, current - prior) : 0;
      return (known ?? 0) + newCount;
    };
    notifications.set(id, {
      unread: Number.isFinite(activity.unread_messages) ? activity.unread_messages : null,
      comments: accumulated(activity.comments, previous?.comments, old?.comments),
      reactions: accumulated(activity.reactions, previous?.reactions, old?.reactions),
      likes: accumulated(activity.likes, previous?.likes, old?.likes)
    });
    setActivityBadge();
  }

  function stopMonitoring(id) {
    monitoredBusinesses.delete(id);
    notifications.delete(id);
    setActivityBadge();
  }

  function selectedBusiness(id) {
    return businessDialog.open && businessSelect.value === id;
  }

  async function queryFacebook(id) {
    if (pendingFacebook.has(id)) return;
    const previousActivity = cachedFacebook.get(id)?.activity;
    const connection = facebookConnectionKey(id);
    pendingFacebook.add(id);
    if (selectedBusiness(id)) renderFacebook(id);
    reportChanged();
    try {
      const data = await requestJson("/api/office/connections", { business: id, provider: "facebook" });
      if (connection !== facebookConnectionKey(id)) return;
      cachedFacebook.set(id, data);
      if (data.status === "connected") updateNotifications(id, data.activity || {}, previousActivity);
      if (data.status === "unconfigured") stopMonitoring(id);
    } catch (error) {
      if (connection !== facebookConnectionKey(id)) return;
      if (error.status === 401 || error.status === 403) stopMonitoring(id);
      cachedFacebook.set(id, { error: error.message, activity: previousActivity });
    } finally {
      pendingFacebook.delete(id);
      if (selectedBusiness(id)) renderFacebook(id);
      reportChanged();
    }
  }

  byId("office-facebook-connect").addEventListener("click", () => queryFacebook(businessSelect.value));
  byId("office-facebook-watch").addEventListener("change", (event) => {
    const id = businessSelect.value;
    if (event.target.checked) {
      monitoredBusinesses.add(id);
      queryFacebook(id);
    } else {
      stopMonitoring(id);
    }
    renderNotification(id);
  });
  byId("office-facebook-clear").addEventListener("click", () => {
    const id = businessSelect.value;
    const notice = notifications.get(id);
    if (notice) {
      for (const metric of ["comments", "reactions", "likes"]) {
        if (Number.isFinite(notice[metric])) notice[metric] = 0;
      }
      setActivityBadge();
      renderNotification(id);
    }
  });
  window.setInterval(() => {
    for (const id of monitoredBusinesses) queryFacebook(id);
  }, 90000);

  function renderGooglePerformance(id) {
    const data = cachedGooglePerformance.get(id);
    const button = byId("office-google-performance");
    const message = byId("office-google-performance-message");
    button.disabled = pendingGooglePerformance.has(id);
    if (button.disabled) message.textContent = "Consultando rendimiento…";
    else if (!data) message.textContent = "Consulta la actividad del perfil comercial conectado.";
    else if (data.error) message.textContent = data.error;
    else if (data.status === "connected") message.textContent = `Últimos ${data.periodDays ?? 28} días`;
    else if (data.status === "unavailable") message.textContent = "El rendimiento no está disponible con el acceso actual.";
    else message.textContent = "Configura el ID de ubicación y el acceso de Google para consultar rendimiento.";
    const metrics = data?.metrics || {};
    renderMetrics("office-google-metrics", data?.status === "connected" ? [
      ["Vistas en Búsqueda", metrics.searchImpressions],
      ["Vistas en Maps", metrics.mapsImpressions],
      ["Clics en sitio web", metrics.websiteClicks],
      ["Clics para llamar", metrics.callClicks],
      ["Solicitudes de cómo llegar", metrics.directionRequests]
    ] : []);
  }

  async function queryGooglePerformance(id) {
    if (pendingGooglePerformance.has(id)) return;
    const locationId = locationOf(id).googleLocationId;
    pendingGooglePerformance.add(id);
    if (selectedBusiness(id)) renderGooglePerformance(id);
    reportChanged();
    try {
      const result = await requestJson("/api/office/connections", { business: id, provider: "google-performance" });
      if (locationId === locationOf(id).googleLocationId) cachedGooglePerformance.set(id, result.performance ?? result);
    } catch (error) {
      if (locationId === locationOf(id).googleLocationId) cachedGooglePerformance.set(id, { error: error.message });
    } finally {
      pendingGooglePerformance.delete(id);
      if (selectedBusiness(id)) renderGooglePerformance(id);
      reportChanged();
    }
  }

  function reportChanged() {
    document.dispatchEvent(new Event("officereportchange"));
  }

  byId("office-google-performance").addEventListener("click", () => queryGooglePerformance(businessSelect.value));

  loadOffice().catch(() => {});
})();
