const mountOfficeEditor = ({
  byId, scene, views, originalImages, width, height, originals,
  locationOf, imageUrl, loadOffice, selectOptions, parsePoints, formatPoints, facebookUrl, embedUrl,
  setSceneNotice, getRevision, saveOffice
}) => {
  const businesses = views.exterior;
  const editor = byId("office-editor");
  const form = byId("office-editor-form");
  const editView = byId("office-edit-view");
  const editLocation = byId("office-edit-location");
  const editorStatus = byId("office-editor-status");
  const editorControls = form.querySelectorAll("input, textarea, select, button[type=submit], #office-restore-image");
  const reload = byId("office-retry-load");
  const businessFields = byId("office-business-fields");
  const preview = byId("office-preview");
  const previewImage = byId("office-preview-image");
  const previewPin = byId("office-preview-pin");
  const previewPolygon = byId("office-preview-polygon");
  const upload = byId("office-scene-image");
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

  let draft = null;
  let pendingImages = {};
  let imageLoading = false;
  let saving = false;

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

  const drawings = new Map();
  const sceneOf = { exterior: "mapa", interior: "nancy", lafra: "lafra" };

  // Sin ilustración propia, la vista previa muestra el dibujo de escenas.js.
  function drawing(view) {
    if (!window.escenas) return originalImages[view];
    const key = view + "-" + window.escenas.temaActual();
    if (!drawings.has(key)) drawings.set(key, window.escenas.comoImagen(sceneOf[view], window.escenas.temaActual()));
    return drawings.get(key);
  }

  function showPreview() {
    const values = draft[editLocation.value];
    const view = editView.value;
    const pending = pendingImages[view];
    const saved = imageUrl(view);
    const nextImage = pending ? pending.url : pending === null || saved === originalImages[view] ? drawing(view) : saved;
    if (previewImage.getAttribute("src") !== nextImage) previewImage.src = nextImage;
    imageStatus.textContent = pending ? "Imagen seleccionada. Guarda para aplicarla." :
      pending === null ? "Se restaurará el dibujo original al guardar." : "";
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
      const payload = { revision: getRevision(), locations: normalized };
      if (Object.keys(pendingImages).length) {
        const images = await Promise.all(Object.entries(pendingImages).map(async ([view, image]) => {
          return [view, image ? await readBase64(image.file) : null];
        }));
        payload.images = Object.fromEntries(images);
      }
      await saveOffice(payload);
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
};
