// El servidor responde 401 a la oficina cuando la sesión de 12 h venció: avisar en vez de fallar en silencio.
const officeFetch = window.fetch.bind(window);
window.fetch = async (...args) => {
  const response = await officeFetch(...args);
  const dialog = document.getElementById("session-expired");
  if (response.status === 401 && !dialog.open) dialog.showModal();
  return response;
};
document.getElementById("session-login").addEventListener("click", () => location.assign("/operativo?panel=oficina"));

const INFRASTRUCTURE_LANE = "Infraestructura Actual";
const PENDING_LANES = new Set(["Proyectos Pendientes", "Cosas por Modificar"]);
const ROOMS = {
  interior: { business: "nancy", name: "Nancy Couture", notice: "Selecciona una estación." },
  lafra: { business: "lafra", name: "LAFRA", notice: "Selecciona una estación." }
};
const NANCY_STATIONS = {
  // «views»: pestañas de la estación. La primera es la vista de juego (estaciones.js);
  // las demás abren el tablero con los departamentos y el carril que indiquen.
  recepcion: {
    title: "Recepción",
    summary: "Mostrador · ventas y clientes",
    departments: ["Ventas"],
    // «Clientas» es el CRM del mostrador (crm.js): avisos por WhatsApp, Facebook, reseñas y buscador.
    views: [{ label: "Mostrador" }, { label: "Clientas", crm: true }, { label: "Seguimiento comercial", departments: ["Ventas"] }]
  },
  // Operativo solo muestra pedidos del taller; sus tarjetas ya están en Recepción y Administración.
  taller: {
    title: "Operativo",
    summary: "Producción · pedidos del taller",
    departments: []
  },
  estudio: {
    title: "Administración",
    summary: "Dinero y misiones",
    departments: ["Marketing", "Propuestas"],
    marketing: true,
    // Uriel quitó Propuestas e Infraestructura; Marketing volvió por la campaña de la semana.
    // Las propuestas de las misiones se siguen abriendo desde el Resumen (estaciones.js).
    views: [{ label: "Resumen" }, { label: "Marketing", departments: ["Marketing"] }]
  }
};
// LAFRA repite la distribución de Nancy Couture con sus propios datos (docs/lafra-necesidades.md).
// La primera pestaña son los bloques de juego (estaciones.js); sus tableros siguen en las demás.
const STATIONS = {
  ...NANCY_STATIONS,
  "lafra-estudio": {
    ...NANCY_STATIONS.estudio,
    business: "lafra",
    title: "Administración y Marketing",
    summary: "Dinero, cotizaciones y material",
    views: [{ label: "Resumen" }, { label: "Marketing", departments: ["Marketing"] }, { label: "Propuestas", departments: ["Propuestas"] }]
  },
  "lafra-taller": {
    title: "Operativo",
    summary: "Proyectos · fabricación e instalación",
    departments: ["Ventas", "Marketing", "Propuestas"],
    business: "lafra",
    views: [
      { label: "Taller" },
      { label: "Infraestructura", departments: ["Ventas", "Marketing", "Propuestas"], swimlane: INFRASTRUCTURE_LANE }
    ]
  },
  "lafra-crm": {
    business: "lafra",
    title: "CRM y cartera de clientes",
    summary: "Clientes · seguimiento y cobros",
    departments: ["Ventas"],
    clients: true,
    views: [{ label: "Clientes" }, { label: "Cartera", departments: ["Ventas"] }]
  }
};

const projectStates = new Map();
const refreshingProjects = new Set();
const savingProjects = new Set();
let activeBusiness = "nancy";
let currentStation = STATIONS.recepcion;
let currentDept = currentStation.departments[0];
let stationTrigger = null;
let draggedCard = null;
let editingCard = null;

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
const stationPins = sceneEl.querySelectorAll('button[aria-controls="station-drawer"]');
const stationDrawer = document.getElementById("station-drawer");
const stationTitleEl = document.getElementById("station-title");
const stationSummaryEl = document.getElementById("station-summary");
const drawerStatusEl = document.getElementById("drawer-status");
const boardEl = document.getElementById("board");
const boardFilters = document.getElementById("board-filters");
const boardSearch = document.getElementById("board-search");
const boardLaneFilter = document.getElementById("board-lane-filter");
const boardAssigneeFilter = document.getElementById("board-assignee-filter");
const boardPriorityFilter = document.getElementById("board-priority-filter");
const boardNoResults = document.getElementById("board-no-results");
const statusBarEl = document.getElementById("status-bar");
const deptTabsEl = document.getElementById("dept-tabs");
const stationViewsEl = document.getElementById("station-views");
const stationWorkEl = document.getElementById("station-work");
const newCardButton = document.getElementById("btn-new-card");
const modalEl = document.getElementById("card-modal");
const cardFormEl = document.getElementById("card-form");
const modalTitleEl = document.getElementById("modal-title");
const deleteCardButton = document.getElementById("btn-delete-card");
const cardTitleInput = document.getElementById("card-title-input");
const cardTitleLabel = document.getElementById("card-title-label");
const clientFieldsEl = document.getElementById("client-fields");
const clientFields = {
  phone: document.getElementById("client-phone"),
  email: document.getElementById("client-email"),
  notes: document.getElementById("client-notes")
};
const cardSwimlaneSelect = document.getElementById("card-swimlane-select");
const formErrorEl = document.getElementById("form-error");
const planningFields = {
  assignee: document.getElementById("card-assignee-input"),
  due_date: document.getElementById("card-due-date-input"),
  priority: document.getElementById("card-priority-select")
};
const planningDefaults = { assignee: "", due_date: "", priority: "normal" };

function boardIsBusy() {
  return savingProjects.has(activeBusiness) || !projectStates.has(activeBusiness);
}

function syncBoardControls() {
  const blocked = boardIsBusy();
  boardEl.inert = blocked;
  boardFilters.inert = blocked;
  deptTabsEl.inert = blocked;
  stationViewsEl.inert = blocked;
  newCardButton.disabled = blocked;
  for (const control of cardFormEl.elements) control.disabled = blocked;
}

async function readResponse(response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || `HTTP ${response.status}`);
  }
  return data;
}

function stateUrl(business) {
  return business === "lafra" ? "/api/state?business=lafra" : "/api/state";
}

async function requestState(business) {
  const response = await fetch(stateUrl(business), { cache: "no-store" });
  return readResponse(response);
}

function updateState(business, state) {
  const previous = projectStates.get(business);
  projectStates.set(business, state);
  renderAlerts();
  if (business !== activeBusiness) return;

  syncBoardControls();
  if (stationDrawer.open && stationTrigger) window.stationSummary?.show(stationTrigger.dataset.location, state, business);
  if (stationDrawer.open && currentDept && JSON.stringify(previous?.departments[currentDept].cards) !== JSON.stringify(state.departments[currentDept].cards)) {
    renderBoard();
  }
}

function renderAlerts() {
  for (const alert of sceneAlerts) {
    const id = alert.dataset.alert;
    const station = STATIONS[id];
    const state = projectStates.get(station ? station.business ?? "nancy" : id);
    const departments = station?.departments ?? Object.keys(state?.departments ?? {});
    const cards = state ? departments.reduce((total, dept) =>
      total + state.departments[dept].cards.filter((card) => PENDING_LANES.has(card.swimlane)).length, 0) : 0;
    // El techo de Nancy Couture suma también los pedidos atrasados del taller.
    const late = id === "nancy" ? window.stationSummary?.lateOrders() ?? 0 : 0;
    const count = cards + late;
    alert.classList.toggle("has-pending", count > 0);
    alert.hidden = count === 0;
    alert.textContent = count || "";
    if (count > 0) {
      const description = document.createElement("span");
      description.className = "visually-hidden";
      description.textContent = late ? (count === 1 ? " pendiente por atender" : " pendientes por atender")
        : (count === 1 ? " tarjeta por atender" : " tarjetas por atender");
      alert.appendChild(description);
    }
  }
  window.stationSummary?.bubbles(projectStates.get("nancy"));
}

function stateIsInUse(business) {
  return savingProjects.has(business) || (business === activeBusiness && (draggedCard || modalEl.open));
}

async function refreshProject(business) {
  if (refreshingProjects.has(business) || stateIsInUse(business)) return;
  const previousState = projectStates.get(business);
  refreshingProjects.add(business);
  try {
    const state = await requestState(business);
    if (stateIsInUse(business) || projectStates.get(business) !== previousState) return;
    if (JSON.stringify(state) === JSON.stringify(previousState)) return;
    updateState(business, state);
    setStatus("Datos sincronizados.", business);
  } catch (error) {
    if (!previousState) setStatus(`Error al cargar el tablero. ${error.message}`, business);
  } finally {
    refreshingProjects.delete(business);
  }
}

function refreshState() {
  if (document.hidden) return;
  for (const room of Object.values(ROOMS)) void refreshProject(room.business);
  window.stationSummary?.bubbles(projectStates.get("nancy"));
  if (stationDrawer.open && stationTrigger) {
    window.stationSummary?.show(stationTrigger.dataset.location, projectStates.get(activeBusiness), activeBusiness);
  }
}

function renderSceneLocation() {
  const view = sceneEl.dataset.view;
  const room = ROOMS[view];
  const activeStation = room && stationDrawer.open ? stationTrigger : null;
  const businessName = room ? window.office?.nameOf(room.business) || room.name : "";
  sceneTitleEl.textContent = room ? "Interior de " + businessName : "Mapa de negocios";
  businessRoute.hidden = !room;
  backToRoomButton.textContent = businessName;
  stationRoute.hidden = !activeStation;
  backToMapButton.setAttribute("aria-current", room ? "false" : "location");
  backToRoomButton.setAttribute("aria-current", room && !activeStation ? "location" : "false");

  if (activeStation) {
    const label = window.office?.nameOf(activeStation.dataset.location, currentStation.title) || currentStation.title;
    stationTitleEl.textContent = label;
    stationRouteLabel.textContent = label;
  }
  for (const button of stationPins) {
    button.setAttribute("aria-pressed", String(button === activeStation));
  }
}

function setStationExpanded(expanded) {
  officeStage.classList.toggle("is-expanded", expanded);
  expandStationButton.setAttribute("aria-pressed", String(expanded));
}

function setScene(view) {
  const previousBusiness = ROOMS[sceneEl.dataset.view]?.business ?? "nancy";
  const room = ROOMS[view];
  sceneEl.dataset.view = view;
  document.documentElement.dataset.negocio = room?.business ?? "nancy";
  officeMenu.open = false;
  for (const layer of sceneLayers) layer.inert = layer.dataset.layer !== view;
  if (room?.business !== previousBusiness && stationDrawer.open) stationDrawer.close();
  if (room && room.business !== activeBusiness) {
    activeBusiness = room.business;
    draggedCard = null;
    boardEl.replaceChildren();
    syncBoardControls();
    setStatus(projectStates.has(activeBusiness) ? "Datos locales cargados." : "Cargando el tablero…");
    void refreshProject(activeBusiness);
  }
  renderSceneLocation();
  setSceneNotice(room?.notice ?? "Selecciona un negocio.");
  const focusTarget = room ? sceneTitleEl : sceneEl.querySelector(`button[data-location="${previousBusiness}"]`);
  focusTarget.focus({ preventScroll: true });
}

function openStation(location) {
  const trigger = sceneEl.querySelector(`button[data-location="${location}"]`);
  if (stationDrawer.open && stationTrigger === trigger) return;
  officeMenu.open = false;
  currentStation = STATIONS[location];
  stationTrigger = trigger;
  const operativoLink = document.getElementById("nc-operativo-link");
  operativoLink.hidden = location !== "taller" && location !== "recepcion";
  operativoLink.href = location === "recepcion" ? "/operativo/admin" : "/operativo";
  operativoLink.textContent = location === "recepcion" ? "Ventas y clientes" : "NC Operativo";
  newCardButton.textContent = currentStation.clients ? "+ Nueva ficha de cliente" : "+ Nueva tarjeta";
  stationTitleEl.textContent = window.office?.nameOf(location, currentStation.title) || currentStation.title;
  stationSummaryEl.textContent = currentStation.summary;
  const views = currentStation.views;
  stationViewsEl.replaceChildren(...(views ?? []).map((view, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "dept-btn";
    button.dataset.view = index;
    button.textContent = view.label;
    return button;
  }));
  // Con una sola pestaña no hace falta la barra.
  stationViewsEl.hidden = !views || views.length < 2;
  if (views) {
    selectStationView(0);
  } else {
    delete stationDrawer.dataset.stationView;
    window.crm?.show(false);
    showDepartments(currentStation.departments);
  }
  if (!stationDrawer.open) stationDrawer.show();
  window.stationSummary?.show(location, projectStates.get(activeBusiness), activeBusiness);
  renderSceneLocation();
  stationDrawer.scrollTop = 0;
}

function showDepartments(departments) {
  for (const tab of deptTabsEl.querySelectorAll(".dept-btn")) {
    tab.hidden = !departments.includes(tab.dataset.dept);
  }
  deptTabsEl.hidden = departments.length <= 1;
  if (departments.length) {
    selectDepartment(departments[0]);
  } else {
    currentDept = null;
    window.marketing?.select(false, projectStates.get(activeBusiness), activeBusiness);
  }
  stationWorkEl.hidden = !departments.length;
}

// Cambia entre la vista de juego y las de tablero de una estación de Nancy Couture.
function selectStationView(index) {
  const base = STATIONS[stationTrigger.dataset.location];
  const view = base.views[index];
  for (const button of stationViewsEl.children) {
    const active = Number(button.dataset.view) === index;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  stationDrawer.dataset.stationView = view.crm ? "crm" : view.departments ? "tablero" : "juego";
  window.crm?.show(view.crm === true);
  currentStation = view.departments ? { ...base, ...view } : base;
  showDepartments(view.departments ?? []);
}

function selectDepartment(dept) {
  currentDept = dept;
  for (const field of boardFilters.querySelectorAll("input, select")) field.value = "";
  boardLaneFilter.parentElement.hidden = Boolean(currentStation.swimlane);
  boardNoResults.hidden = true;
  for (const tab of deptTabsEl.querySelectorAll(".dept-btn")) {
    const active = tab.dataset.dept === dept;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-pressed", String(active));
  }
  const projectState = projectStates.get(activeBusiness);
  if (projectState) renderBoard();
  window.marketing?.select(currentStation.marketing === true && dept === "Marketing", projectState, activeBusiness);
}

async function mutateState(payload) {
  if (boardIsBusy()) return false;
  const business = activeBusiness;
  savingProjects.add(business);
  syncBoardControls();
  formErrorEl.textContent = "";
  setStatus("Guardando cambios…", business);
  try {
    const response = await fetch(stateUrl(business), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    updateState(business, await readResponse(response));
    setStatus("Cambios guardados.", business);
    return true;
  } catch (error) {
    let message = `Error al guardar: ${error.message}`;
    try {
      updateState(business, await requestState(business));
    } catch {
      message += " Recarga la página para obtener el estado actual.";
    }
    setStatus(message, business);
    if (business === activeBusiness && modalEl.open) formErrorEl.textContent = message;
    return false;
  } finally {
    savingProjects.delete(business);
    syncBoardControls();
  }
}

function setSceneNotice(message, visible = false) {
  sceneNoticeEl.textContent = message;
  sceneNoticeEl.classList.toggle("visually-hidden", !visible);
}

function setStatus(message, business = activeBusiness) {
  if (business !== activeBusiness) return;
  statusBarEl.textContent = message;
  statusBarEl.classList.toggle("visually-hidden", !message.startsWith("Error"));
  drawerStatusEl.textContent = message;
}

function normalizeSearch(value) {
  return value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

function setFilterOptions(select, options) {
  const selection = select.value;
  select.replaceChildren(select.options[0], ...options);
  select.value = options.some((option) => option.value === selection) ? selection : "";
}

function compareCards(first, second) {
  const urgentOrder = Number(second.priority === "urgent") - Number(first.priority === "urgent");
  return urgentOrder || (first.due_date || "9999-99-99").localeCompare(second.due_date || "9999-99-99");
}

function renderBoard() {
  const projectState = projectStates.get(activeBusiness);
  boardEl.replaceChildren();
  if (!currentDept) return;
  const swimlanes = projectState.swimlanes;
  const stationLanes = currentStation.swimlane ? [currentStation.swimlane] : swimlanes;
  const stationCards = projectState.departments[currentDept].cards.filter((card) => stationLanes.includes(card.swimlane));
  const people = new Map();
  for (const card of stationCards) {
    const name = card.assignee?.trim();
    if (name) people.set(normalizeSearch(name), name);
  }
  setFilterOptions(boardLaneFilter, stationLanes.map((lane) => new Option(lane, lane)));
  setFilterOptions(boardAssigneeFilter, [...people]
    .sort((first, second) => first[1].localeCompare(second[1], "es"))
    .map(([key, name]) => new Option(name, key)));

  const lane = boardLaneFilter.value;
  const assignee = boardAssigneeFilter.value;
  const priority = boardPriorityFilter.value;
  const query = normalizeSearch(boardSearch.value);
  const visibleLanes = lane ? [lane] : stationLanes;
  const visibleCards = stationCards.filter((card) =>
    (!lane || card.swimlane === lane) &&
    (!assignee || normalizeSearch(card.assignee ?? "") === assignee) &&
    (!priority || (card.priority ?? "normal") === priority) &&
    (!query || [card.title, card.phone, card.email].some((value) => normalizeSearch(value ?? "").includes(query)))
  ).sort(compareCards);
  boardNoResults.hidden = visibleCards.length > 0 || !(lane || assignee || priority || query);
  boardEl.classList.toggle("board--single", visibleLanes.length === 1);

  visibleLanes.forEach((laneName) => {
    const laneCards = visibleCards.filter((card) => card.swimlane === laneName);
    const laneEl = document.createElement("section");
    laneEl.className = "swimlane";

    const headerEl = document.createElement("div");
    headerEl.className = "swimlane-header";
    headerEl.innerHTML = `<h2>${escapeHtml(laneName)}</h2><span class="badge">${laneCards.length}</span>`;

    const cardsContainer = document.createElement("div");
    cardsContainer.className = "cards-container";
    cardsContainer.dataset.swimlane = laneName;

    cardsContainer.addEventListener("dragover", (event) => {
      if (!draggedCard || boardIsBusy()) return;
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
      if (!draggedCard || boardIsBusy()) return;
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

      const contacts = currentStation.clients ? [card.phone, card.email, card.notes].filter(Boolean) : [];
      const urgent = card.priority === "urgent";
      const due = describeDueDate(card.due_date);
      const assigneeName = card.assignee?.trim();

      cardEl.classList.toggle("card--urgent", urgent);
      cardEl.tabIndex = 0;
      cardEl.setAttribute("role", "button");
      cardEl.setAttribute("aria-haspopup", "dialog");
      cardEl.innerHTML = `
        <div class="card-body">
          <div class="card-title">${escapeHtml(card.title)}</div>
          <div class="card-tags">
            <span class="card-tag ${due.soon ? "card-tag--soon" : ""}">${escapeHtml(due.label)}</span>
            ${urgent ? '<span class="card-tag card-tag--urgent">Urgente</span>' : ""}
          </div>
          ${contacts.map((value) => `<p class="card-contact">${escapeHtml(value)}</p>`).join("")}
        </div>
        ${assigneeName ? `<span class="card-avatar">${escapeHtml(Array.from(assigneeName)[0].toLocaleUpperCase("es"))}</span>` : ""}
      `;
      const avatar = cardEl.querySelector(".card-avatar");
      if (avatar) {
        avatar.title = "Responsable " + assigneeName;
        avatar.setAttribute("aria-label", avatar.title);
      }

      cardEl.addEventListener("click", () => openModal(card));
      cardEl.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        openModal(card);
      });

      cardsContainer.appendChild(cardEl);
    });

    laneEl.append(headerEl, cardsContainer);
    boardEl.appendChild(laneEl);
  });
}

function describeDueDate(value) {
  if (!value) return { label: "Sin fecha", soon: false };
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((date - today) / 86400000);
  const short = date.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
  if (days < 0) return { label: "Vencida · " + short, soon: true };
  if (days === 0) return { label: "Hoy", soon: true };
  if (days === 1) return { label: "Mañana", soon: true };
  return { label: short, soon: false };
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

async function deleteCard(card) {
  if (!window.confirm(`¿Eliminar la tarjeta «${card.title}»?`)) return;
  const expected = { title: card.title, swimlane: card.swimlane };
  for (const field of Object.keys(planningFields)) expected[field] = card[field] ?? null;
  if (activeBusiness === "lafra" && currentDept === "Ventas") {
    for (const name of Object.keys(clientFields)) expected[name] = card[name] ?? null;
  }
  return mutateState({
    action: "delete",
    department: currentDept,
    id: card.id,
    expected
  });
}

function openModal(card = null) {
  if (boardIsBusy()) return;
  const projectState = projectStates.get(activeBusiness);
  editingCard = card;
  deleteCardButton.hidden = !card;
  const isClient = Boolean(currentStation.clients);
  modalTitleEl.textContent = isClient ? (card ? "Editar ficha de cliente" : "Nueva ficha de cliente") :
    (card ? "Editar tarjeta" : `Nueva tarjeta (${currentDept})`);
  cardTitleLabel.textContent = isClient ? "Nombre del cliente o empresa" : "Título de la tarjeta";
  cardTitleInput.placeholder = isClient ? "" : "Ej. Catálogo Primavera-Verano";
  cardTitleInput.value = card?.title ?? "";
  for (const [field, input] of Object.entries(planningFields)) input.value = card?.[field] ?? planningDefaults[field];
  clientFieldsEl.hidden = !isClient;
  for (const [name, input] of Object.entries(clientFields)) input.value = isClient ? card?.[name] ?? "" : "";
  const lanes = !card && currentStation.swimlane ? [currentStation.swimlane] : projectState.swimlanes;
  cardSwimlaneSelect.replaceChildren(...lanes.map((lane) => new Option(lane, lane)));
  cardSwimlaneSelect.value = card?.swimlane ?? lanes[0];
  formErrorEl.textContent = "";
  modalEl.showModal();
  cardTitleInput.focus();
}

cardFormEl.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (boardIsBusy()) return;
  const title = cardTitleInput.value.trim();
  if (!title) {
    formErrorEl.textContent = currentStation.clients ? "Escribe el nombre del cliente o empresa." : "Escribe un título para la tarjeta.";
    cardTitleInput.focus();
    return;
  }

  const fields = { title, swimlane: cardSwimlaneSelect.value };
  for (const [field, input] of Object.entries(planningFields)) {
    const value = input.value.trim();
    if (value !== planningDefaults[field] || editingCard?.[field] !== undefined) fields[field] = value;
  }
  if (currentStation.clients) {
    for (const [name, input] of Object.entries(clientFields)) {
      const value = input.value.trim();
      if (value || editingCard?.[name] !== undefined) fields[name] = value;
    }
  }
  const payload = { department: currentDept };
  if (editingCard) {
    Object.assign(payload, { action: "update", id: editingCard.id, expected: {} });
    for (const [key, value] of Object.entries(fields)) {
      if (value === editingCard[key]) continue;
      payload[key] = value;
      payload.expected[key] = editingCard[key] ?? null;
    }
    if (!Object.keys(payload.expected).length) {
      modalEl.close();
      return;
    }
  } else {
    Object.assign(payload, { action: "create", id: crypto.randomUUID(), ...fields });
  }

  if (await mutateState(payload)) modalEl.close();
});

sceneEl.addEventListener("click", (event) => {
  const hotspot = event.target.closest("[data-location]");
  if (!hotspot || hotspot.closest("[inert]")) return;

  const location = hotspot.dataset.location;
  if (location === "nancy" || location === "lafra") {
    window.office?.useBusiness(location);
    setScene(location === "nancy" ? "interior" : "lafra");
  } else if (location === "lifiore") {
    window.office?.useBusiness(location);
    const businessName = window.office?.nameOf(location) || location.toUpperCase();
    setSceneNotice(businessName + " abrirá próximamente.", true);
  } else if (STATIONS[location]) {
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
  window.stationSummary?.hide();
  renderSceneLocation();
  window.marketing?.select(false, projectStates.get(activeBusiness), activeBusiness);
  if (stationTrigger && !stationTrigger.closest("[inert]")) stationTrigger.focus();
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
  } else if (sceneEl.dataset.view !== "exterior") {
    event.preventDefault();
    setScene("exterior");
  }
});

stationViewsEl.addEventListener("click", (event) => {
  const button = event.target.closest(".dept-btn");
  if (!button || boardIsBusy() || button.getAttribute("aria-pressed") === "true") return;
  selectStationView(Number(button.dataset.view));
});

deptTabsEl.addEventListener("click", (event) => {
  const button = event.target.closest(".dept-btn");
  if (!button || button.hidden || boardIsBusy() || currentDept === button.dataset.dept) return;
  selectDepartment(button.dataset.dept);
});

boardFilters.addEventListener("input", renderBoard);
newCardButton.addEventListener("click", () => openModal());
document.getElementById("btn-cancel-modal").addEventListener("click", () => modalEl.close());
deleteCardButton.addEventListener("click", async () => {
  if (editingCard && await deleteCard(editingCard)) modalEl.close();
});
modalEl.addEventListener("cancel", (event) => {
  if (boardIsBusy()) event.preventDefault();
});

function escapeHtml(text) {
  const element = document.createElement("div");
  element.textContent = text;
  return element.innerHTML;
}

syncBoardControls();
refreshState();
document.addEventListener("visibilitychange", refreshState);
document.addEventListener("officechange", renderSceneLocation);
document.addEventListener("stationsupdate", renderAlerts);
window.setInterval(refreshState, 10000);
