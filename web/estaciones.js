// Nancy Couture: burbujas sobre los letreros del cuarto y ventana de cada estación.
// La ventana es una pila de bloques de juego (listón dorado + cuerpo) armados con textContent.
(() => {
  const PENDING = new Set(["Proyectos Pendientes", "Cosas por Modificar"]);
  const STAGES = [["pending", "Recibido", "box"], ["work", "Costura", "scissors"],
    ["ironing", "Plancha", "shirt"], ["review", "Revisión", "eye"]];
  const STAGE_NAMES = { pending: "Recibido", work: "Costura", ironing: "Plancha", review: "Revisión", ready: "Listo" };
  const WEEKDAYS = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
    "octubre", "noviembre", "diciembre"];
  const WEEKDAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const ICONS = {
    box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
    scissors: '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.6 8.6 19 19M8.6 15.4 19 5"/>',
    shirt: '<path d="M9 4 4 7l2 4 2-1v10h8V10l2 1 2-4-5-3c0 3-6 3-6 0z"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.5-.6-3-1.6M12 5.5v2M12 16.5v2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    megaphone: '<path d="M4 10v4h3l9 5V5l-9 5zM19 9.5a4 4 0 0 1 0 5"/>',
    chest: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 12h18M10 12v3h4v-3M7 7a5 5 0 0 1 10 0"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
    shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    scroll: '<path d="M7 4h11v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2h12M7 4a2 2 0 0 0-2 2v10M10 8h5M10 12h5"/>',
    ruler: '<path d="m3 17 14-14 4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2"/>',
    brush: '<path d="M14 4l6 6-7 7-6-6zM7 11l-3 3c-1 1-1 3 0 4s3 1 4 0l3-3"/>',
    truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1-4.5-4.3 6.1-.8z"/>'
  };
  const panel = document.getElementById("station-summary-panel");
  const scene = document.getElementById("scene");
  const hud = document.getElementById("scene-hud");
  if (!panel) return;
  let orders;
  let loadedAt = 0;
  let loading = null;
  let failed = false;
  let current = null;
  let painted = "";
  let lateSeen = 0;

  async function loadOrders() {
    if (loading) return loading;
    if (orders !== undefined && Date.now() - loadedAt < 15000) return orders;
    loading = fetch("/api/stations", { cache: "no-store" })
      .then((response) => {
        if (response.status === 401 || response.status === 403) orders = undefined; // ya no le toca ver estos datos
        if (!response.ok) throw new Error(response.status);
        return response.json();
      })
      .then((data) => { orders = data; loadedAt = Date.now(); failed = false; })
      .catch(() => { failed = true; }) // un tropiezo no borra lo último que se leyó: la fuente dice a qué hora fue
      .then(() => orders)
      .finally(() => { loading = null; });
    return loading;
  }

  const plural = (n, one, many) => (n === 1 ? one : many);
  const money = (minor) => new Intl.NumberFormat("es-MX",
    { style: "currency", currency: "MXN", minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);
  const clock = (ms) => new Date(ms).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  const localDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };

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

  // Propuestas abiertas que ya vencieron o vencen en 7 días.
  function pendingWork(state) {
    const today = new Date();
    const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
    const open = (name) => (state?.departments?.[name]?.cards ?? []).filter((card) => PENDING.has(card.swimlane));
    const due = open("Propuestas").filter((card) => card.due_date).map((card) => ({ card, date: localDate(card.due_date) }))
      .filter((entry) => entry.date <= limit).sort((a, b) => a.date - b.date);
    return due.map((entry) => entry.card);
  }

  function missionsBlock(state) {
    const due = pendingWork(state);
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
    const more = due.length - 5;
    return {
      ribbon: "Misiones de la semana",
      icon: "scroll",
      items,
      empty: "Ninguna propuesta vence esta semana.",
      note: more > 0 ? `Y ${more} ${plural(more, "propuesta más", "propuestas más")} en el tablero.` : ""
    };
  }

  // Meta del mes: la caja (cobrado − gastos) contra la meta del presupuesto (ventas − gastos presupuestados).
  function cashGoal(admin) {
    if (admin.sales_goal_minor == null || admin.expenses_budget_minor == null) return null;
    const goal = admin.sales_goal_minor - admin.expenses_budget_minor;
    return goal > 0 ? goal : null;
  }

  function metaBlock(admin) {
    const goal = cashGoal(admin);
    const meters = [{ value: admin.net_minor, goal, detail: "caja del mes: cobrado − gastos", big: true }];
    if (admin.expenses_budget_minor) {
      meters.push({ value: admin.expenses_minor, goal: admin.expenses_budget_minor, detail: "gastos del mes", alert: true });
    }
    const left = goal ? goal - admin.net_minor : 0;
    const month = MONTHS[Number(admin.month.slice(5)) - 1];
    return {
      ribbon: goal ? `Meta de ${month}: ${money(goal)} de caja` : `Meta de ${month}: sin definir`,
      icon: "coin",
      meters,
      tiles: [
        { icon: "coin", figure: money(admin.balance_minor),
          label: `por cobrar · ${admin.owing_clients} ${plural(admin.owing_clients, "clienta", "clientas")}` },
        { icon: "bag", figure: money(admin.sales_minor), label: "vendido del mes" }
      ],
      note: !goal ? "Guarda el presupuesto del mes en NC Operativo → Finanzas para tener meta."
        : `Meta = ventas ${money(admin.sales_goal_minor)} − gastos presupuestados ${money(admin.expenses_budget_minor)}. `
          + (left > 0 ? `Faltan ${money(left)} en ${admin.days_left} ${plural(admin.days_left, "día", "días")}.` : "¡Meta de caja cumplida!")
    };
  }

  function shields(admin, day) {
    const week = localDate(day);
    week.setDate(week.getDate() - 7);
    const copy = admin.second_copy;
    return [
      admin.backup === day ? { ok: true, text: "Respaldo de hoy" }
        : { text: admin.backup ? `Último respaldo: ${admin.backup}` : "Todavía no hay respaldo" },
      copy === null ? { text: "Segunda copia sin carpeta" }
        : copy === "" ? { text: "Segunda copia: no se encuentra la carpeta" }
          : { ok: localDate(copy) >= week, text: `Segunda copia del ${copy}` }
    ];
  }

  function eventsBlock(admin, day) {
    const items = admin.events.map((event) => {
      if (event.kind === "late") {
        const [, m, d] = event.day.split("-");
        return { title: "Efectivo fuera del corte", meta: `${d}/${m} · ${money(event.amount_minor)}`, urgent: true,
          action: "Ver", quiet: true, href: `/operativo/ventas?date=${event.day}` };
      }
      if (event.kind === "budget") {
        // Espacio sin corte antes de «%» para que el signo no quede solo en otro renglón.
        return { title: event.text.replace(/ (de )?su presupuesto del mes\.$/, "").replace(/ %/g, "\u00a0%"),
          meta: `del presupuesto · ${money(event.actual_minor)} de ${money(event.planned_minor)}`,
          action: "Ver", quiet: true, href: "/operativo/finanzas" };
      }
      return { title: "Falta el corte de hoy", meta: "Revisar caja", urgent: true, action: "Ver", quiet: true, href: "/operativo/ventas" };
    });
    return { ribbon: "Eventos", icon: "bolt", half: true, items, empty: "Sin eventos: todo en orden.", lines: shields(admin, day) };
  }

  function adminView(state, data) {
    const missions = missionsBlock(state);
    if (!data?.admin) return [missions];
    return [metaBlock(data.admin), { ...missions, half: true }, eventsBlock(data.admin, data.day)];
  }

  // Señal del celular: el servidor HTTPS del celular anota cuándo sigue encendido y cuándo lo
  // buscó el celular por última vez (puente-celular.json). Encendido = anotó hace 3 min o menos.
  const minutesSince = (stamp) => (Date.now() - Date.parse(stamp)) / 60000;
  function ago(minutes) {
    if (minutes < 1) return "hace un momento";
    if (minutes < 60) return `hace ${Math.round(minutes)} min`;
    if (minutes < 48 * 60) return `hace ${Math.floor(minutes / 60)} h`;
    return `hace ${Math.floor(minutes / 1440)} días`;
  }
  function when(stamp) {
    const moment = new Date(stamp);
    const today = new Date();
    const days = Math.round((new Date(today.toDateString()) - new Date(moment.toDateString())) / 86400000);
    const day = days === 0 ? "hoy" : days === 1 ? "ayer"
      : moment.toLocaleDateString("es-MX", { day: "numeric", month: "short" }).replace(".", "");
    return `${day} ${clock(moment)}`;
  }

  function signal(bridge) {
    if (!bridge) return null;
    const serverOn = Boolean(bridge.server) && minutesSince(bridge.server) <= 3;
    const minutes = bridge.phone ? minutesSince(bridge.phone) : Infinity;
    const level = minutes <= 15 ? 3 : minutes <= 180 ? 2 : minutes <= 1440 ? 1 : 0;
    return { serverOn, minutes, level, lost: level === 0 };
  }

  function bridgeChips(bridge) {
    const s = signal(bridge);
    if (!s) return { chips: [], note: "" };
    // «queue»: lo que el celular dijo tener sin subir en su último contacto (apps anteriores no lo mandan).
    const queue = bridge.queue;
    const waiting = queue?.pending ?? 0;
    const phone = !bridge.phone ? "sin conectar todavía"
      : s.lost ? `sin señal desde ${when(bridge.phone)} · ${ago(s.minutes)}`
        : (s.level === 3 ? "en línea · " : "") + ago(s.minutes) + (queue && !waiting ? " · 0 por subir" : "");
    const chips = [
      { signal: s.level, label: "Celular", detail: phone, warn: s.lost },
      waiting && { icon: "box", label: `${waiting} ${plural(waiting, "paquete", "paquetes")}`, detail: "por subir del celular", warn: true },
      queue?.review && { icon: "eye", label: `${queue.review} por revisar`, detail: "en el celular", warn: true },
      s.serverOn ? { icon: "bolt", label: "Servidor", detail: "encendido" }
        : { icon: "bolt", label: "Servidor", detail: "apagado" + (bridge.server ? ` desde ${when(bridge.server)}` : ""), warn: true }
    ].filter(Boolean);
    const note = !s.serverOn ? "Servidor apagado: el celular no puede mandar a la PC lo que capture."
      : s.lost && waiting ? `Sin señal: el celular tenía ${waiting} ${plural(waiting, "paquete", "paquetes")} sin subir desde ${when(bridge.phone)}.`
        : s.lost && bridge.phone ? `Sin señal: lo que se capturó en el celular desde ${when(bridge.phone)} puede no estar aquí todavía.` : "";
    return { chips, note };
  }

  function ncSource() {
    const s = signal(orders?.bridge);
    return `Base NC · leída ${clock(loadedAt)}` + (s?.lost && orders.bridge.phone ? ` · celular sin señal ${ago(s.minutes).replace("hace ", "")}` : "");
  }

  function wavesBlock(days) {
    if (!days?.length) return null;
    const top = Math.max(...days.map((d) => d.count), 1);
    const [today, ...rest] = days;
    const peak = rest.reduce((best, d) => (d.count > best.count ? d : best), { count: 0 });
    const wave = peak.count >= 3 && peak.count > today.count;
    return {
      ribbon: "Próximas oleadas",
      icon: "calendar",
      bars: days.map((d, i) => ({
        label: `${i ? WEEKDAYS[localDate(d.day).getDay()] : "HOY"} ${d.count}`,
        size: d.count / top,
        peak: wave && d === peak
      })),
      note: wave ? `El ${WEEKDAY_NAMES[localDate(peak.day).getDay()]} llegan ${peak.count} entregas: adelanta trabajo hoy.`
        : "Sin oleadas a la vista."
    };
  }

  function workshopView(data) {
    const block = data.operativo;
    const ready = data.recepcion?.stats.ready ?? 0;
    return [
      {
        ribbon: "Línea del taller",
        icon: "scissors",
        stages: [...STAGES.map(([key, label, name]) => ({ n: block.stages[key], label, icon: name })),
          { n: ready, label: "Listo → Recepción", icon: "bag", done: true }]
      },
      {
        ribbon: "Rescates de hoy",
        icon: "clock",
        items: block.items.map((item) => ({
          title: item.summary,
          meta: `${item.folio} · ${item.label}${item.late ? " · " + STAGE_NAMES[item.state] : ""}`,
          urgent: item.late,
          action: "Ver",
          href: `/operativo/pedidos/${item.id}`
        })),
        empty: "Sin entregas para hoy ni atrasos.",
        source: ncSource()
      },
      wavesBlock(block.upcoming)
    ].filter(Boolean);
  }

  const CHEST = {
    new: (late) => ({ note: late ? "Ya puedes cerrar el cofre: falta el corte de hoy." : "Revisa el fondo y los retiros antes del corte.",
      action: "Cerrar", urgent: late }),
    review: () => ({ note: "Corte enviado: falta que lo autorices.", action: "Ver" }),
    mismatch: () => ({ note: "El corte no cuadró: vuelve a contar.", action: "Revisar", urgent: true }),
    locked: () => ({ note: "Corte bloqueado: revísalo en NC Operativo.", action: "Ver", urgent: true }),
    approved: () => ({ note: "Cofre cerrado: corte de hoy autorizado." })
  };

  function chestBlock(chest) {
    if (!chest) return null;
    const state = (CHEST[chest.status] ?? CHEST.review)(chest.after_reminder);
    return {
      ribbon: "Cofre del día",
      icon: "chest",
      half: true,
      items: [{
        icon: "chest",
        title: money(chest.cash_minor + chest.transfer_minor),
        big: true,
        meta: `${money(chest.cash_minor)} efectivo · ${money(chest.transfer_minor)} transferencia`,
        urgent: state.urgent,
        action: state.action,
        quiet: true,
        label: "Ir al corte de caja de hoy",
        href: "/operativo/ventas"
      }],
      note: state.note
    };
  }

  function messengersBlock(counts) {
    if (!counts) return null;
    const rows = [
      [counts.ready, "«ya está listo»", "sin avisar"],
      [counts.balance, plural(counts.balance, "recordatorio", "recordatorios"), "de saldo"],
      [counts.review, plural(counts.review, "reseña por pedir", "reseñas por pedir"), "pedidos entregados"]
    ].filter(([n]) => n > 0);
    return {
      ribbon: "Mensajeros",
      icon: "chat",
      half: true,
      items: rows.map(([n, what, meta]) => ({ title: `${n} ${what}`, meta, action: "Enviar", href: "/operativo/avisos" })),
      empty: "Nadie espera aviso por WhatsApp."
    };
  }

  function counterView(data) {
    const block = data.recepcion;
    const workshop = block.stats.in_workshop_today ?? 0;
    const notes = [];
    if (block.delivered_debt?.count) {
      notes.push(`${block.delivered_debt.count} entregados con saldo de ${money(block.delivered_debt.amount_minor)}. Revisa Saldos pendientes.`);
    }
    if (block.more) notes.push(`Y ${block.more} ${plural(block.more, "pedido más", "pedidos más")} en NC Operativo.`);
    if (workshop) {
      notes.push(`${workshop} ${plural(workshop, "clienta viene hoy y su pedido sigue", "clientas vienen hoy y sus pedidos siguen")} en el Taller.`);
    }
    return [{
      ribbon: "Misiones del mostrador" + (block.due_minor ? ` · ${money(block.due_minor)} por cobrar al recoger` : ""),
      icon: "coin",
      items: block.items.map((item) => {
        const owes = item.balance_minor > 0;
        return {
          title: item.summary,
          meta: `${item.folio} · ${item.label}`,
          amount: owes ? "+" + money(item.balance_minor) : "entrega",
          urgent: item.waiting,
          action: owes ? "Cobrar" : "Entregar",
          quiet: !owes,
          href: `/operativo/entregas/${item.id}`
        };
      }),
      empty: "Ningún pedido listo por entregar.",
      note: notes.join(" "),
      source: ncSource().replace("Base NC", "Base NC · PC y celular")
    }, chestBlock(block.chest), messengersBlock(block.messengers)].filter(Boolean);
  }

  // LAFRA: mismos bloques que Nancy Couture, sin datos hasta que exista su app (docs/lafra-necesidades.md).
  // shortcut: todo es fijo y dice «Pendiente de conectar»; se llena al tener la base de LAFRA.
  const PENDING_LAFRA = "Pendiente de conectar con la app de LAFRA.";
  const waiting = (what) => `${PENDING_LAFRA} Aquí verás ${what}.`;

  function lafraView(location, today = new Date()) {
    if (location === "lafra-estudio") {
      return [
        {
          ribbon: `Meta de ${MONTHS[today.getMonth()]}: sin definir`,
          icon: "coin",
          tiles: [
            { icon: "coin", figure: "—", label: "cobrado del mes · anticipos y saldos" },
            { icon: "coin", figure: "—", label: "por cobrar · saldos de trabajos" },
            { icon: "bag", figure: "—", label: "vendido del mes · cotizaciones aceptadas" }
          ],
          note: waiting("la caja del mes (cobrado − gastos) contra la meta de tu presupuesto")
        },
        { ribbon: "Cotizaciones abiertas", icon: "scroll", half: true, items: [],
          empty: waiting("las cotizaciones enviadas sin respuesta; a los 3 días pasan a «por contactar»") },
        { ribbon: "Material y compras", icon: "box", half: true, items: [],
          empty: waiting("el material por comprar de cada trabajo, lo gastado en el mes y los remanentes guardados") },
        { ribbon: "Eventos", icon: "bolt", items: [],
          empty: waiting("los trabajos atrasados, los saldos sin cobrar después de instalar y los gastos sobre presupuesto") }
      ];
    }
    if (location === "lafra-taller") {
      return [
        {
          ribbon: "Línea del taller",
          icon: "bolt",
          // Cinco etapas con nombres cortos: con seis las etiquetas se enciman en el panel.
          stages: [["Medir", "ruler"], ["Fabricar", "bolt"], ["Pintar", "brush"], ["Instalar", "truck"]]
            .map(([label, name]) => ({ n: "–", label, icon: name }))
            .concat({ n: "–", label: "Cobrar saldo", icon: "coin", done: true }),
          note: PENDING_LAFRA
        },
        { ribbon: "Atrasados", icon: "clock", half: true, items: [],
          empty: waiting("los trabajos que pasaron su fecha prometida") },
        { ribbon: "Instalaciones de la semana", icon: "calendar", half: true, items: [],
          empty: waiting("qué se instala, dónde y qué día") },
        { ribbon: "Material por trabajo", icon: "box", items: [],
          empty: waiting("lo que le falta a cada trabajo para seguir, y si algún remanente sirve") }
      ];
    }
    return [
      { ribbon: "Por contactar hoy", icon: "chat", items: [],
        empty: waiting("a quién escribir por WhatsApp: cotizaciones sin respuesta, avisos de instalación y recordatorios de saldo") },
      { ribbon: "Mensajes y opiniones", icon: "star", half: true, items: [],
        empty: waiting("los mensajes de Facebook y las reseñas de Google de LAFRA") },
      { ribbon: "Buscar cliente", icon: "search", half: true, items: [],
        empty: "Por ahora las fichas de clientes están en la pestaña Cartera." }
    ];
  }

  // El estado se busca al hacer clic para no editar una tarjeta atrasada. Administración ya no
  // tiene pestaña de Propuestas: la tarjeta se abre directo y se guarda en ese departamento.
  function openFromWindow(proposal) {
    const card = proposal && current?.state?.departments?.Propuestas?.cards.find((entry) => entry.id === proposal);
    if (!card) return;
    currentDept = "Propuestas";
    openModal(card);
  }

  function row(item) {
    const li = element("li", item.urgent ? "is-urgent" : "");
    const text = element("div");
    const title = element(item.big ? "strong" : "span", item.big ? "station-figure" : "", item.title);
    if (item.icon) title.prepend(icon(item.icon));
    text.append(title, element("small", "", item.meta));
    li.append(text);
    if (item.amount) li.append(element("span", "station-amount", item.amount));
    if (!item.action) return li;
    const action = element(item.href ? "a" : "button", "station-go" + (item.quiet ? " is-quiet" : ""), item.action);
    action.setAttribute("aria-label", item.label ?? `${item.action}: ${item.title}`);
    if (item.href) {
      action.href = item.href;
    } else {
      action.type = "button";
      action.addEventListener("click", () => openFromWindow(item.proposal));
    }
    li.append(action);
    return li;
  }

  function stagesPart(stages) {
    const wrap = element("div", "station-stages");
    wrap.style.setProperty("--stages", stages.length);
    for (const stage of stages) {
      const node = element("div", "station-stage" + (stage.done ? " is-done" : ""));
      const slot = element("span", "station-slot");
      slot.append(icon(stage.icon), element("strong", "", String(stage.n)));
      node.append(slot, element("span", "", stage.label));
      wrap.append(node);
    }
    return wrap;
  }

  function barsPart(bars) {
    const wrap = element("div", "station-bars");
    for (const bar of bars) {
      const node = element("div", "station-bar" + (bar.peak ? " is-peak" : ""));
      const fill = element("span");
      fill.style.setProperty("--size", Math.max(bar.size, 0.06).toFixed(3));
      node.append(fill, element("small", "", bar.label));
      wrap.append(node);
    }
    return wrap;
  }

  function metersPart(meters) {
    const wrap = element("div", "station-meters");
    for (const meter of meters) {
      const node = element("div", "station-meter" + (meter.big ? " is-big" : "") + (meter.alert ? " is-alert" : ""));
      if (meter.goal) {
        const bar = element("span", "meter-bar");
        const fill = element("i");
        fill.style.setProperty("--fill", Math.min(Math.max(meter.value / meter.goal, 0), 1).toFixed(3));
        bar.append(fill);
        node.append(bar);
      }
      const legend = element("div", "meter-legend");
      legend.append(element("strong", "", money(meter.value) + (meter.goal ? " / " + money(meter.goal) : "")),
        element("small", "", meter.detail));
      node.append(legend);
      wrap.append(node);
    }
    return wrap;
  }

  function tilesPart(tiles) {
    const wrap = element("div", "station-tiles");
    for (const tile of tiles) {
      const node = element("div", "station-tile");
      const text = element("div");
      text.append(element("strong", "", tile.figure), element("small", "", tile.label));
      node.append(icon(tile.icon), text);
      wrap.append(node);
    }
    return wrap;
  }

  function linesPart(lines) {
    const list = element("ul", "station-lines");
    for (const line of lines) {
      const item = element("li", line.ok ? "" : "is-warn", line.text);
      item.prepend(icon("shield"));
      list.append(item);
    }
    return list;
  }

  function block(view) {
    const section = element("section", "station-summary" + (view.half ? " is-half" : ""));
    const ribbon = element("h3", "station-ribbon", view.ribbon);
    if (view.icon) ribbon.prepend(icon(view.icon));
    const body = element("div", "station-body");
    if (view.stages) body.append(stagesPart(view.stages));
    if (view.meters) body.append(metersPart(view.meters));
    if (view.tiles) body.append(tilesPart(view.tiles));
    if (view.items) {
      const list = element("ul", "station-summary-list");
      list.append(...view.items.map(row));
      if (!view.items.length) list.append(element("li", "station-summary-empty", view.empty));
      body.append(list);
    }
    if (view.bars) body.append(barsPart(view.bars));
    if (view.lines) body.append(linesPart(view.lines));
    if (view.total) {
      const total = element("p", "station-total");
      const figure = element("strong", "", view.total.figure);
      figure.prepend(icon("coin"));
      total.append(figure, element("span", "", view.total.label));
      body.append(total);
    }
    if (view.note) body.append(element("p", "station-summary-note", view.note));
    section.append(ribbon, body);
    if (view.source) {
      const source = element("p", "station-source", "fuente: ");
      source.append(element("b", "", view.source));
      section.append(source);
    }
    return section;
  }

  function noData() {
    return [{
      ribbon: "Sin datos de NC Operativo",
      note: failed ? "No se pudo consultar NC Operativo. La oficina lo vuelve a intentar sola en unos segundos."
        : "Crea la cuenta administradora en NC Operativo para ver aquí los pedidos del día."
    }];
  }

  function paint(views) {
    // Se repinta solo si algo cambió, para no quitar el foco en cada refresco.
    const key = JSON.stringify(views);
    if (key === painted) return;
    painted = key;
    panel.replaceChildren(...views.map(block));
  }

  function reveal(location, views) {
    paint(views);
    panel.dataset.location = location;
    panel.hidden = false;
  }

  async function show(location, state, business) {
    current = { location, state, business };
    if (business === "lafra" && location.startsWith("lafra-")) return reveal(location, lafraView(location));
    if (business !== "nancy" || !["taller", "recepcion", "estudio"].includes(location)) {
      panel.hidden = true;
      return;
    }
    if (panel.dataset.location !== location) panel.hidden = true;
    const data = await loadOrders();
    if (current?.location !== location) return;
    paintHud();
    if (location === "estudio") return reveal(location, adminView(state, data));
    if (!data) return reveal(location, noData());
    reveal(location, location === "taller" ? workshopView(data) : counterView(data));
  }

  function chip(item) {
    const node = element("span", "hud-chip" + (item.warn ? " is-warn" : ""));
    if (item.signal !== undefined) {
      const bars = element("span", "hud-signal");
      bars.dataset.level = item.signal;
      bars.setAttribute("aria-hidden", "true");
      bars.append(element("i"), element("i"), element("i"));
      node.append(bars);
    } else if (item.icon) {
      node.append(icon(item.icon));
    }
    node.append(element("b", "", item.label));
    if (item.detail !== undefined) node.append(" ", element("small", "", String(item.detail)));
    return node;
  }

  // Contadores al pie del mapa para la estación abierta.
  function stationChips(data) {
    if (!data || current?.business !== "nancy") return [];
    if (current.location === "taller") {
      const { late, in_process: inProcess } = data.operativo.stats;
      return [{ icon: "clock", label: "Atrasados", detail: late, warn: late > 0 },
        { icon: "scissors", label: "En taller", detail: inProcess }];
    }
    if (current.location === "estudio" && data.admin) {
      const goal = cashGoal(data.admin);
      const safe = shields(data.admin, data.day).filter((line) => line.ok).length;
      return [goal && { icon: "coin", label: "Meta del mes", detail: `${Math.max(Math.round(data.admin.net_minor * 100 / goal), 0)} %` },
        { icon: "shield", label: "Escudos", detail: `${safe} de 2`, warn: safe < 2 }].filter(Boolean);
    }
    if (current.location === "recepcion") {
      const chest = data.recepcion.chest;
      return [chest && { icon: "coin", label: "Monedas de hoy", detail: money(chest.cash_minor + chest.transfer_minor) },
        { icon: "bag", label: "Listos", detail: data.recepcion.stats.ready }].filter(Boolean);
    }
    return [];
  }

  let hudKey = "";
  function paintHud() {
    if (!hud) return;
    const view = scene?.dataset.view;
    const visible = view === "exterior" || view === "interior";
    const { chips, note } = visible ? bridgeChips(orders?.bridge) : { chips: [], note: "" };
    const bottom = view === "interior" ? stationChips(orders) : [];
    const key = JSON.stringify([chips, note, bottom]);
    if (key === hudKey) return;
    hudKey = key;
    hud.querySelector(".scene-hud-top").replaceChildren(...chips.map(chip));
    hud.querySelector(".scene-hud-bottom").replaceChildren(...bottom.map(chip));
    const noteEl = hud.querySelector(".scene-hud-note");
    noteEl.hidden = !note;
    noteEl.replaceChildren();
    if (note) {
      const [lead, ...rest] = note.split(": ");
      noteEl.append(element("b", "", lead + ":"), " " + rest.join(": "));
    }
    hud.hidden = !chips.length && !bottom.length;
  }
  if (scene) new MutationObserver(paintHud).observe(scene, { attributes: true, attributeFilter: ["data-view"] });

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
    const due = pendingWork(state).length;
    const data = await loadOrders();
    const events = data?.admin?.events.length ?? 0;
    setBubble("estudio", "calendar", [due && `${due} ${plural(due, "vence", "vencen")}`,
      events && `${events} ${plural(events, "evento", "eventos")}`].filter(Boolean).join(" · "));
    const late = data?.operativo?.stats.late ?? 0;
    const owed = data?.recepcion?.due_minor ?? 0;
    if (late !== lateSeen) {
      lateSeen = late;
      document.dispatchEvent(new Event("stationsupdate")); // el techo del edificio cuenta los atrasados
    }
    setBubble("recepcion", "coin", owed ? money(owed) : "", " por cobrar");
    setBubble("taller", "clock", late ? `${late} tarde` : "");
    paintHud();
  }

  function hide() {
    current = null;
    panel.hidden = true;
    paintHud();
  }

  window.stationSummary = { show, bubbles, hide, lateOrders: () => lateSeen };
})();
