// Nancy Couture: burbujas sobre los letreros del cuarto y ventana de cada estación.
(() => {
  const PENDING = new Set(["Proyectos Pendientes", "Cosas por Modificar"]);
  const STAGES = [["pending", "Recibido", "box"], ["work", "Costura", "scissors"],
    ["ironing", "Plancha", "shirt"], ["review", "Revisión", "eye"]];
  const ICONS = {
    box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
    scissors: '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.6 8.6 19 19M8.6 15.4 19 5"/>',
    shirt: '<path d="M9 4 4 7l2 4 2-1v10h8V10l2 1 2-4-5-3c0 3-6 3-6 0z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.5-.6-3-1.6M12 5.5v2M12 16.5v2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    megaphone: '<path d="M4 10v4h3l9 5V5l-9 5zM19 9.5a4 4 0 0 1 0 5"/>'
  };
  const panel = document.getElementById("station-summary-panel");
  if (!panel) return;
  const ribbonEl = panel.querySelector(".station-ribbon");
  const stagesEl = panel.querySelector(".station-stages");
  const listEl = panel.querySelector(".station-summary-list");
  const totalEl = panel.querySelector(".station-total");
  const noteEl = panel.querySelector(".station-summary-note");
  let orders;
  let loadedAt = 0;
  let loading = null;
  let current = null;
  let painted = "";
  let lateSeen = 0;

  async function loadOrders() {
    if (loading) return loading;
    if (orders !== undefined && Date.now() - loadedAt < 15000) return orders;
    loading = fetch("/api/stations", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((data) => { orders = data; loadedAt = Date.now(); return data; })
      .finally(() => { loading = null; });
    return loading;
  }

  const plural = (n, one, many) => (n === 1 ? one : many);
  const money = (minor) => new Intl.NumberFormat("es-MX",
    { style: "currency", currency: "MXN", minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "station-icon");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[name]; // solo los dibujos fijos de arriba
    return svg;
  }

  // Propuestas abiertas que ya vencieron o vencen en 7 días, y tareas abiertas de Marketing.
  function pendingWork(state) {
    const today = new Date();
    const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
    const open = (name) => (state?.departments?.[name]?.cards ?? []).filter((card) => PENDING.has(card.swimlane));
    const due = open("Propuestas").filter((card) => card.due_date).map((card) => {
      const [y, m, d] = card.due_date.split("-").map(Number);
      return { card, date: new Date(y, m - 1, d) };
    }).filter((entry) => entry.date <= limit).sort((a, b) => a.date - b.date);
    return { due: due.map((entry) => entry.card), marketing: open("Marketing").length };
  }

  function adminView(state) {
    const { due, marketing } = pendingWork(state);
    const items = due.slice(0, 5).map((card) => {
      const { label, soon } = describeDueDate(card.due_date);
      return {
        title: card.title,
        meta: label.startsWith("Vencida") ? label : "Vence " + (soon ? label.toLowerCase() : label),
        urgent: soon,
        action: "Ver",
        proposal: card.id
      };
    });
    if (marketing) {
      items.push({ title: "Marketing", icon: "megaphone", meta: `${marketing} ${plural(marketing, "tarea pendiente", "tareas pendientes")}`, action: "Ver" });
    }
    const more = due.length - 5;
    return {
      ribbon: "Misiones de la semana",
      items,
      empty: "Ninguna propuesta vence esta semana.",
      note: more > 0 ? `Y ${more} ${plural(more, "propuesta más", "propuestas más")} en el tablero.` : ""
    };
  }

  function workshopView(block) {
    return {
      ribbon: "Taller",
      stages: STAGES.map(([key, label, name]) => [block.stages[key], label, name]),
      items: block.items.map((item) => ({
        title: item.summary,
        meta: `${item.folio} · ${item.label}`,
        urgent: item.late,
        action: "Ver",
        href: `/operativo/pedidos/${item.id}`
      })),
      empty: "Sin entregas para hoy ni atrasos.",
      note: ""
    };
  }

  function counterView(block) {
    return {
      ribbon: "Mostrador",
      items: block.items.map((item) => {
        const ready = item.state === "ready";
        const owes = ready && item.balance_minor > 0;
        const status = ready ? (owes ? "Debe " + money(item.balance_minor) : "Pagado") : "Entrega hoy · " + item.label;
        return {
          title: item.summary,
          meta: `${item.folio} · ${status}`,
          urgent: item.late,
          action: ready ? (owes ? "Cobrar" : "Entregar") : "Ver",
          href: `/operativo/${ready ? "entregas" : "pedidos"}/${item.id}`
        };
      }),
      empty: "Nada por atender por ahora.",
      total: block.due_minor ? money(block.due_minor) : "",
      note: block.more ? `Y ${block.more} ${plural(block.more, "pedido más", "pedidos más")} en NC Operativo.` : ""
    };
  }

  // El estado se busca al hacer clic para no editar una tarjeta atrasada.
  function openFromWindow(proposal) {
    if (!proposal) {
      selectDepartment("Marketing");
      document.querySelector('[data-marketing-view="work"]')?.click();
      document.getElementById("station-work")?.scrollIntoView({ block: "nearest" });
      return;
    }
    const card = current?.state?.departments?.Propuestas?.cards.find((entry) => entry.id === proposal);
    if (!card) return;
    selectDepartment("Propuestas");
    openModal(card);
  }

  function row(item) {
    const li = element("li", item.urgent ? "is-urgent" : "");
    const text = element("div");
    const title = element("span", "", item.title);
    if (item.icon) title.prepend(icon(item.icon));
    text.append(title, element("small", "", item.meta));
    const action = element(item.href ? "a" : "button", "station-go", item.action);
    action.setAttribute("aria-label", `${item.action}: ${item.title}`);
    if (item.href) {
      action.href = item.href;
    } else {
      action.type = "button";
      action.addEventListener("click", () => openFromWindow(item.proposal));
    }
    li.append(text, action);
    return li;
  }

  function paint(view) {
    // Se repinta solo si algo cambió, para no quitar el foco en cada refresco.
    const key = JSON.stringify(view);
    if (key === painted) return;
    painted = key;
    ribbonEl.textContent = view?.ribbon ?? "Sin datos de NC Operativo";
    stagesEl.replaceChildren(...(view?.stages ?? []).map(([n, label, name]) => {
      const stage = element("div", "station-stage");
      const slot = element("span", "station-slot");
      slot.append(icon(name), element("strong", "", String(n)));
      stage.append(slot, element("span", "", label));
      return stage;
    }));
    stagesEl.hidden = !view?.stages;
    listEl.replaceChildren(...(view?.items ?? []).map(row));
    if (view && !view.items.length) listEl.append(element("li", "station-summary-empty", view.empty));
    totalEl.hidden = !view?.total;
    const figure = element("strong", "", view?.total ?? "");
    figure.prepend(icon("coin"));
    totalEl.replaceChildren(figure, element("span", "", "por cobrar en pedidos listos"));
    noteEl.textContent = view ? view.note : "Crea la cuenta administradora en NC Operativo para ver aquí los pedidos del día.";
  }

  function reveal(location, view) {
    paint(view);
    panel.dataset.location = location;
    panel.hidden = false;
  }

  async function show(location, state, business) {
    current = { location, state, business };
    if (business !== "nancy" || !["taller", "recepcion", "estudio"].includes(location)) {
      panel.hidden = true;
      return;
    }
    if (location === "estudio") return reveal(location, adminView(state));
    if (panel.dataset.location !== location) panel.hidden = true;
    const data = await loadOrders();
    if (current?.location !== location) return;
    const block = data?.[location === "taller" ? "operativo" : "recepcion"];
    reveal(location, block ? (location === "taller" ? workshopView(block) : counterView(block)) : null);
  }

  function setBubble(location, name, text, hint = "") {
    const pin = document.querySelector(`.scene-interior .scene-pin[data-location="${location}"]`);
    if (!pin) return;
    let bubble = pin.querySelector(".pin-bubble");
    if (!text) {
      bubble?.remove();
      return;
    }
    if (!bubble) {
      bubble = element("span", "pin-bubble");
      pin.append(bubble);
    }
    if (bubble.textContent !== text + hint) bubble.replaceChildren(icon(name), text, element("span", "visually-hidden", hint));
  }

  async function bubbles(state) {
    const due = pendingWork(state).due.length;
    setBubble("estudio", "calendar", due ? `${due} ${plural(due, "vence", "vencen")}` : "");
    const data = await loadOrders();
    const late = data?.operativo?.stats.late ?? 0;
    const owed = data?.recepcion?.due_minor ?? 0;
    if (late !== lateSeen) {
      lateSeen = late;
      document.dispatchEvent(new Event("stationsupdate")); // el techo del edificio cuenta los atrasados
    }
    setBubble("recepcion", "coin", owed ? money(owed) : "", " por cobrar");
    setBubble("taller", "clock", late ? `${late} tarde` : "");
  }

  window.stationSummary = { show, bubbles, lateOrders: () => lateSeen, hide() { current = null; panel.hidden = true; } };
})();
