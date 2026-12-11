// Resumen al inicio de cada estación de Nancy Couture: pedidos (Operativo y Recepción) y propuestas (Administración).
(() => {
  const PENDING = new Set(["Proyectos Pendientes", "Cosas por Modificar"]);
  const panel = document.getElementById("station-summary-panel");
  if (!panel) return;
  const statsEl = panel.querySelector(".station-stats");
  const titleEl = panel.querySelector(".station-summary-list-title");
  const listEl = panel.querySelector(".station-summary-list");
  const noteEl = panel.querySelector(".station-summary-note");
  let orders;
  let loadedAt = 0;
  let loading = null;
  let current = null;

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

  function proposals(state) {
    const today = new Date();
    const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
    const open = (name) => (state?.departments?.[name]?.cards ?? []).filter((card) => PENDING.has(card.swimlane));
    const parts = (text) => text.split("-").map(Number);
    const due = open("Propuestas").filter((card) => card.due_date).map((card) => {
      const [y, m, d] = parts(card.due_date);
      return { card, date: new Date(y, m - 1, d) };
    }).filter((entry) => entry.date <= limit).sort((a, b) => a.date - b.date);
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return {
      stats: [
        [open("Propuestas").length, plural(open("Propuestas").length, "propuesta abierta", "propuestas abiertas")],
        [due.length, plural(due.length, "vence en 7 días", "vencen en 7 días")],
        [open("Marketing").length, plural(open("Marketing").length, "tarea de marketing", "tareas de marketing")]
      ],
      title: "Por vencer",
      empty: "Ninguna propuesta vence esta semana.",
      items: due.slice(0, 5).map(({ card, date }) => ({
        text: card.title,
        meta: date < startOfToday ? "Vencida · " + card.due_date : "Vence " + card.due_date,
        urgent: date <= startOfToday
      })),
      note: "Marketing conserva Resultados y Plan de trabajo en sus pestañas."
    };
  }

  function fromOrders(location, data) {
    const block = data?.[location === "taller" ? "operativo" : "recepcion"];
    if (!block) return null;
    const s = block.stats;
    const stats = location === "taller"
      ? [[s.in_process, plural(s.in_process, "pedido en proceso", "pedidos en proceso")],
        [s.due_today, plural(s.due_today, "entrega de hoy", "entregas de hoy")],
        [s.late, plural(s.late, "atrasado", "atrasados")]]
      : [[s.ready, plural(s.ready, "listo para entregar", "listos para entregar")],
        [s.due_today, plural(s.due_today, "entrega de hoy", "entregas de hoy")],
        [s.owed, plural(s.owed, "cobro pendiente", "cobros pendientes")]];
    return {
      stats,
      title: location === "taller" ? "Entregas de hoy y atrasadas" : "Para atender ahora",
      empty: location === "taller" ? "Sin entregas para hoy." : "Nada por atender por ahora.",
      items: block.items.map((item) => ({
        text: `${item.folio} · ${item.summary}`,
        meta: [item.action, item.label].filter(Boolean).join(" · "),
        urgent: item.late || item.action === "Cobrar saldo"
      })),
      note: location === "taller"
        ? "Datos de NC Operativo. La infraestructura sigue en el tablero de abajo."
        : "Datos de NC Operativo, sin nombres de clientas. El tablero de Ventas sigue abajo."
    };
  }

  function paint(view) {
    statsEl.replaceChildren();
    listEl.replaceChildren();
    if (!view) {
      panel.hidden = false;
      titleEl.textContent = "Sin datos de NC Operativo";
      noteEl.textContent = "Crea la cuenta administradora en NC Operativo para ver aquí los pedidos del día.";
      return;
    }
    for (const [n, label] of view.stats) {
      const tile = document.createElement("div");
      tile.className = "station-stat";
      const number = document.createElement("strong");
      number.textContent = String(n);
      const text = document.createElement("span");
      text.textContent = label;
      tile.append(number, text);
      statsEl.append(tile);
    }
    titleEl.textContent = view.title;
    if (!view.items.length) {
      const empty = document.createElement("li");
      empty.className = "station-summary-empty";
      empty.textContent = view.empty;
      listEl.append(empty);
    }
    for (const item of view.items) {
      const row = document.createElement("li");
      row.classList.toggle("is-urgent", item.urgent);
      const text = document.createElement("span");
      text.textContent = item.text;
      const meta = document.createElement("small");
      meta.textContent = item.meta;
      row.append(text, meta);
      listEl.append(row);
    }
    noteEl.textContent = view.note;
    panel.hidden = false;
  }

  async function show(location, state, business) {
    current = { location, state, business };
    if (business !== "nancy" || !["taller", "recepcion", "estudio"].includes(location)) {
      panel.hidden = true;
      return;
    }
    if (location === "estudio") return paint(proposals(state));
    const data = await loadOrders();
    if (current?.location === location) paint(fromOrders(location, data));
  }

  window.stationSummary = { show, hide() { current = null; panel.hidden = true; } };
})();
