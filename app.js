const INFRASTRUCTURE_LANE = "Infraestructura Actual";
const PENDING_LANES = new Set(["Proyectos Pendientes", "Cosas por Modificar"]);
const STATIONS = {
  recepcion: {
    title: "Recepción",
    summary: "Ventas · CRM",
    departments: ["Ventas"]
  },
  taller: {
    title: "Operativo",
    summary: "Infraestructura Actual · Producción",
    departments: ["Ventas", "Marketing", "Propuestas"],
    swimlane: INFRASTRUCTURE_LANE
  },
  estudio: {
    title: "Administración",
    summary: "Marketing y Propuestas",
    departments: ["Marketing", "Propuestas"]
  }
};

let projectState = null;
let currentStation = STATIONS.recepcion;
let currentDept = currentStation.departments[0];
let stationTrigger = null;
let refreshing = false;
let draggedCard = null;
let editingCard = null;
let busy = true;

const sceneEl = document.getElementById("scene");
const sceneTitleEl = document.getElementById("scene-title");
const sceneNoticeEl = document.getElementById("scene-notice");
const officeMenu = document.getElementById("office-menu");
const backToMapButton = document.getElementById("btn-back-to-map");
const backToRoomButton = document.getElementById("btn-back-to-room");
const businessRoute = document.getElementById("scene-route-business");
const stationRoute = document.getElementById("scene-route-station");
const stationRouteLabel = document.getElementById("scene-route-station-label");
const officeStage = document.getElementById("office-stage");
const expandStationButton = document.getElementById("btn-expand-station");
const sceneLayers = sceneEl.querySelectorAll("[data-layer]");
const sceneAlerts = sceneEl.querySelectorAll("[data-alert]");
const stationDrawer = document.getElementById("station-drawer");
const stationTitleEl = document.getElementById("station-title");
const stationSummaryEl = document.getElementById("station-summary");
const drawerStatusEl = document.getElementById("drawer-status");
const boardEl = document.getElementById("board");
const statusBarEl = document.getElementById("status-bar");
const deptTabsEl = document.getElementById("dept-tabs");
const newCardButton = document.getElementById("btn-new-card");
const modalEl = document.getElementById("card-modal");
const cardFormEl = document.getElementById("card-form");
const modalTitleEl = document.getElementById("modal-title");
const cardTitleInput = document.getElementById("card-title-input");
const cardSwimlaneSelect = document.getElementById("card-swimlane-select");
const formErrorEl = document.getElementById("form-error");

function setBusy(value) {
  busy = value;
  const blocked = busy || !projectState;
  boardEl.inert = blocked;
  deptTabsEl.inert = blocked;
  newCardButton.disabled = blocked;
  for (const control of cardFormEl.elements) control.disabled = busy;
}

async function readResponse(response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || `HTTP ${response.status}`);
  }
  return data;
}

async function requestState() {
  const response = await fetch("/api/state", { cache: "no-store" });
  return readResponse(response);
}

function updateState(state) {
  const previousCards = projectState?.departments[currentDept].cards;
  projectState = state;
  renderAlerts();
  window.marketing?.updateWork(state);

  if (stationDrawer.open && JSON.stringify(previousCards) !== JSON.stringify(state.departments[currentDept].cards)) {
    renderBoard();
  }
}

function renderAlerts() {
  const pendingByDept = (name) => projectState.departments[name].cards
    .filter((card) => PENDING_LANES.has(card.swimlane)).length;
  const pendingFor = (departments) => departments.reduce((total, name) => total + pendingByDept(name), 0);
  const counts = {
    nancy: pendingFor(Object.keys(projectState.departments)),
    recepcion: pendingFor(STATIONS.recepcion.departments),
    estudio: pendingFor(STATIONS.estudio.departments)
  };

  for (const alert of sceneAlerts) {
    const count = counts[alert.dataset.alert];
    alert.classList.toggle("has-pending", count > 0);
    alert.hidden = count === 0;
    alert.textContent = count || "";
    if (count > 0) {
      const description = document.createElement("span");
      description.className = "visually-hidden";
      description.textContent = count === 1 ? " tarjeta por atender" : " tarjetas por atender";
      alert.appendChild(description);
    }
  }
}

async function refreshState() {
  if (busy || refreshing || document.hidden || draggedCard || modalEl.open) return;
  const previousState = projectState;
  refreshing = true;

  try {
    const state = await requestState();
    if (busy || draggedCard || modalEl.open || projectState !== previousState) return;
    if (JSON.stringify(state) === JSON.stringify(previousState)) return;
    updateState(state);
    setBusy(false);
    setStatus("Sincronizado con project_state.json");
  } catch {
    // La siguiente consulta reintenta sin descartar el último estado válido.
  } finally {
    refreshing = false;
  }
}

function renderSceneLocation() {
  const isInterior = sceneEl.dataset.view === "interior";
  const businessName = window.office?.nameOf("nancy") || "Nancy Couture";
  const activeStation = isInterior && stationDrawer.open ? stationTrigger : null;
  sceneTitleEl.textContent = isInterior ? "Interior de " + businessName : "Mapa de negocios";
  businessRoute.hidden = !isInterior;
  backToRoomButton.textContent = businessName;
  stationRoute.hidden = !activeStation;
  backToMapButton.setAttribute("aria-current", isInterior ? "false" : "location");
  backToRoomButton.setAttribute("aria-current", isInterior && !activeStation ? "location" : "false");

  if (activeStation) {
    const label = window.office?.nameOf(activeStation.dataset.location, currentStation.title) || currentStation.title;
    stationTitleEl.textContent = label;
    stationRouteLabel.textContent = label;
  }
  for (const button of sceneEl.querySelectorAll(".scene-interior button[data-location]")) {
    button.setAttribute("aria-pressed", String(button === activeStation));
  }
}

function setStationExpanded(expanded) {
  officeStage.classList.toggle("is-expanded", expanded);
  expandStationButton.setAttribute("aria-pressed", String(expanded));
}

function setScene(view) {
  const isInterior = view === "interior";
  sceneEl.dataset.view = view;
  officeMenu.open = false;
  for (const layer of sceneLayers) layer.inert = layer.dataset.layer !== view;
  if (!isInterior && stationDrawer.open) stationDrawer.close();
  renderSceneLocation();
  setSceneNotice(isInterior ? "Selecciona una estación." : "Selecciona un negocio.");
  const focusTarget = isInterior ? sceneTitleEl : sceneEl.querySelector('button[data-location="nancy"]');
  focusTarget.focus({ preventScroll: true });
}

function openStation(location) {
  const trigger = sceneEl.querySelector(`button[data-location="${location}"]`);
  if (stationDrawer.open && stationTrigger === trigger) return;
  officeMenu.open = false;
  currentStation = STATIONS[location];
  stationTrigger = trigger;
  stationTitleEl.textContent = window.office?.nameOf(location, currentStation.title) || currentStation.title;
  stationSummaryEl.textContent = currentStation.summary;
  for (const tab of deptTabsEl.querySelectorAll(".dept-btn")) {
    tab.hidden = !currentStation.departments.includes(tab.dataset.dept);
  }
  deptTabsEl.hidden = currentStation.departments.length === 1;
  selectDepartment(currentStation.departments[0]);
  if (!stationDrawer.open) stationDrawer.show();
  renderSceneLocation();
  stationDrawer.scrollTop = 0;
}

function selectDepartment(dept) {
  currentDept = dept;
  for (const tab of deptTabsEl.querySelectorAll(".dept-btn")) {
    const active = tab.dataset.dept === dept;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-pressed", String(active));
  }
  if (projectState) renderBoard();
  window.marketing?.select(currentStation === STATIONS.estudio && dept === "Marketing", projectState);
}

async function initialize() {
  setBusy(true);
  try {
    updateState(await requestState());
    setStatus("Sincronizado con project_state.json");
  } catch (error) {
    setStatus(`Error al cargar el estado. Recarga la página para reintentar. ${error.message}`);
  } finally {
    setBusy(false);
  }
}

async function mutateState(payload) {
  if (busy) return false;
  setBusy(true);
  formErrorEl.textContent = "";
  setStatus("Guardando en project_state.json...");
  try {
    const response = await fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    updateState(await readResponse(response));
    setStatus("Cambios guardados en project_state.json");
    return true;
  } catch (error) {
    let message = `Error al guardar: ${error.message}`;
    try {
      updateState(await requestState());
    } catch {
      message += " Recarga la página para obtener el estado actual.";
    }
    setStatus(message);
    if (modalEl.open) formErrorEl.textContent = message;
    return false;
  } finally {
    setBusy(false);
  }
}

function setSceneNotice(message, visible = false) {
  sceneNoticeEl.textContent = message;
  sceneNoticeEl.classList.toggle("visually-hidden", !visible);
}

function setStatus(message) {
  statusBarEl.textContent = message;
  statusBarEl.classList.toggle("visually-hidden", !message.startsWith("Error"));
  drawerStatusEl.textContent = message;
}

function renderBoard() {
  boardEl.replaceChildren();
  const swimlanes = projectState.swimlanes;
  const visibleLanes = currentStation.swimlane ? [currentStation.swimlane] : swimlanes;
  const deptData = projectState.departments[currentDept];
  boardEl.classList.toggle("board--single", visibleLanes.length === 1);

  visibleLanes.forEach((laneName) => {
    const laneIndex = swimlanes.indexOf(laneName);
    const laneCards = deptData.cards.filter((card) => card.swimlane === laneName);
    const laneEl = document.createElement("section");
    laneEl.className = "swimlane";

    const headerEl = document.createElement("div");
    headerEl.className = "swimlane-header";
    headerEl.innerHTML = `<h2>${escapeHtml(laneName)}</h2><span class="badge">${laneCards.length}</span>`;

    const cardsContainer = document.createElement("div");
    cardsContainer.className = "cards-container";
    cardsContainer.dataset.swimlane = laneName;

    cardsContainer.addEventListener("dragover", (event) => {
      if (!draggedCard || busy) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      cardsContainer.classList.add("drag-over");
    });
    cardsContainer.addEventListener("dragleave", (event) => {
      if (!cardsContainer.contains(event.relatedTarget)) {
        cardsContainer.classList.remove("drag-over");
      }
    });
    cardsContainer.addEventListener("drop", (event) => {
      if (!draggedCard || busy) return;
      event.preventDefault();
      cardsContainer.classList.remove("drag-over");
      moveCardToLane(draggedCard, laneName);
      draggedCard = null;
    });

    laneCards.forEach((card) => {
      const cardEl = document.createElement("article");
      cardEl.className = "card";
      cardEl.draggable = true;

      cardEl.addEventListener("dragstart", (event) => {
        draggedCard = card;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", card.id);
      });
      cardEl.addEventListener("dragend", () => {
        draggedCard = null;
        boardEl.querySelectorAll(".drag-over").forEach((lane) => lane.classList.remove("drag-over"));
      });

      const prevDisabled = laneIndex === 0 ? "disabled" : "";
      const nextDisabled = laneIndex === swimlanes.length - 1 ? "disabled" : "";

      cardEl.innerHTML = `
        <div class="card-id">${escapeHtml(card.id)}</div>
        <div class="card-title">${escapeHtml(card.title)}</div>
        <div class="card-actions">
          <div>
            <button type="button" class="btn-prev" ${prevDisabled} aria-label="Mover a carril anterior" title="Mover a carril anterior">&larr;</button>
            <button type="button" class="btn-next" ${nextDisabled} aria-label="Mover a carril siguiente" title="Mover a carril siguiente">&rarr;</button>
          </div>
          <div>
            <button type="button" class="btn-edit">Editar</button>
            <button type="button" class="btn-del">Eliminar</button>
          </div>
        </div>
      `;

      cardEl.querySelector(".btn-prev").addEventListener("click", () => {
        moveCardToLane(card, swimlanes[laneIndex - 1]);
      });
      cardEl.querySelector(".btn-next").addEventListener("click", () => {
        moveCardToLane(card, swimlanes[laneIndex + 1]);
      });
      cardEl.querySelector(".btn-edit").addEventListener("click", () => openModal(card));
      cardEl.querySelector(".btn-del").addEventListener("click", () => deleteCard(card));

      cardsContainer.appendChild(cardEl);
    });

    laneEl.append(headerEl, cardsContainer);
    boardEl.appendChild(laneEl);
  });
}

function moveCardToLane(card, targetLane) {
  if (!targetLane || card.swimlane === targetLane) return;
  return mutateState({
    action: "update",
    department: currentDept,
    id: card.id,
    swimlane: targetLane,
    expected: { swimlane: card.swimlane }
  });
}

function deleteCard(card) {
  if (!window.confirm(`¿Eliminar la tarjeta «${card.title}»?`)) return;
  return mutateState({
    action: "delete",
    department: currentDept,
    id: card.id,
    expected: { title: card.title, swimlane: card.swimlane }
  });
}

function openModal(card = null) {
  if (busy || !projectState) return;
  editingCard = card;
  modalTitleEl.textContent = card ? `Editar tarjeta (${card.id})` : `Nueva tarjeta (${currentDept})`;
  cardTitleInput.value = card?.title ?? "";
  const lanes = !card && currentStation.swimlane ? [currentStation.swimlane] : projectState.swimlanes;
  cardSwimlaneSelect.replaceChildren(...lanes.map((lane) => new Option(lane, lane)));
  cardSwimlaneSelect.value = card?.swimlane ?? lanes[0];
  formErrorEl.textContent = "";
  modalEl.showModal();
  cardTitleInput.focus();
}

cardFormEl.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  const title = cardTitleInput.value.trim();
  if (!title) {
    formErrorEl.textContent = "Escribe un título para la tarjeta.";
    cardTitleInput.focus();
    return;
  }

  const swimlane = cardSwimlaneSelect.value;
  const payload = { department: currentDept };
  if (editingCard) {
    Object.assign(payload, { action: "update", id: editingCard.id, expected: {} });
    for (const [key, value] of Object.entries({ title, swimlane })) {
      if (value === editingCard[key]) continue;
      payload[key] = value;
      payload.expected[key] = editingCard[key];
    }
    if (!Object.keys(payload.expected).length) {
      modalEl.close();
      return;
    }
  } else {
    Object.assign(payload, { action: "create", id: crypto.randomUUID(), title, swimlane });
  }

  if (await mutateState(payload)) modalEl.close();
});

sceneEl.addEventListener("click", (event) => {
  const hotspot = event.target.closest("[data-location]");
  if (!hotspot || hotspot.closest("[inert]")) return;

  const location = hotspot.dataset.location;
  if (location === "nancy") {
    window.office?.useBusiness(location);
    setScene("interior");
  } else if (location === "lafra" || location === "lifiore") {
    window.office?.useBusiness(location);
    const businessName = window.office?.nameOf(location) || location.toUpperCase();
    setSceneNotice(businessName + " abrirá próximamente.", true);
  } else {
    openStation(location);
  }
});

backToMapButton.addEventListener("click", () => setScene("exterior"));
backToRoomButton.addEventListener("click", () => {
  if (stationDrawer.open) stationDrawer.close();
  else sceneTitleEl.focus({ preventScroll: true });
});
expandStationButton.addEventListener("click", () => {
  setStationExpanded(!officeStage.classList.contains("is-expanded"));
});
document.getElementById("btn-close-station").addEventListener("click", () => stationDrawer.close());
stationDrawer.addEventListener("close", () => {
  if (stationDrawer.open) return;
  setStationExpanded(false);
  renderSceneLocation();
  if (sceneEl.dataset.view === "interior") stationTrigger?.focus();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog:modal")) return;
  if (officeMenu.open) {
    event.preventDefault();
    officeMenu.open = false;
    officeMenu.querySelector("summary").focus();
  } else if (stationDrawer.open) {
    event.preventDefault();
    stationDrawer.close();
  }
});

deptTabsEl.addEventListener("click", (event) => {
  const button = event.target.closest(".dept-btn");
  if (!button || button.hidden || busy || !projectState || currentDept === button.dataset.dept) return;
  selectDepartment(button.dataset.dept);
});

newCardButton.addEventListener("click", () => openModal());
document.getElementById("btn-cancel-modal").addEventListener("click", () => modalEl.close());
modalEl.addEventListener("cancel", (event) => {
  if (busy) event.preventDefault();
});

function escapeHtml(text) {
  const element = document.createElement("div");
  element.textContent = text;
  return element.innerHTML;
}

initialize();
document.addEventListener("visibilitychange", refreshState);
document.addEventListener("officechange", renderSceneLocation);
window.setInterval(refreshState, 10000);
