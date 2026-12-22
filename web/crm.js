// Recepción de Nancy Couture · pestaña «Clientas»: el CRM del mostrador.
// Junta a quién hay que escribir hoy (los avisos por WhatsApp de NC Operativo), los mensajes de
// Facebook y las reseñas de Google, y deja buscar a una clienta. La oficina no envía nada:
// cada botón abre WhatsApp, Facebook o Google Maps y la persona revisa y envía.
// Todo se arma con textContent: los nombres y teléfonos vienen de la base.
(() => {
  const panel = document.getElementById("station-crm");
  if (!panel) return;
  const API = "/api/operativo/";
  // La app de Windows solo deja abrir esta bandeja de business.facebook.com (Oficina.cs).
  const INBOX = "https://business.facebook.com/latest/inbox/all";
  const KINDS = {
    ready: { label: "Pedido listo", meta: "avisar que ya puede recoger" },
    balance: { label: "Saldo pendiente", meta: "recordatorio de pago" },
    review: { label: "Reseña en Google", meta: "pedir su opinión" }
  };
  const ICONS = {
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 2.8 1.1-6.1-4.5-4.3 6.1-.8z"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
    phone: '<path d="M6 3h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z"/>'
  };
  let csrf = "";
  let searchCycle = 0;
  let paintCycle = 0;
  const keys = new Map();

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

  const money = (minor) => new Intl.NumberFormat("es-MX",
    { style: "currency", currency: "MXN", minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);

  // Solo números de 10 dígitos de México: es lo único que la app de Windows deja abrir en wa.me.
  function whatsapp(phone, text) {
    const digits = String(phone ?? "").replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return null;
    return `https://wa.me/52${digits}` + (text ? `?text=${encodeURIComponent(text)}` : "");
  }

  async function api(endpoint, body) {
    const options = { cache: "no-store" };
    if (body !== undefined) {
      options.method = "POST";
      options.headers = { "Content-Type": "application/json", "X-NC-CSRF": csrf };
      options.body = JSON.stringify(body);
    }
    const response = await fetch(API + endpoint, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `La oficina respondió con un error (${response.status}).`);
    return data;
  }

  function block(ribbon, name, half) {
    const section = element("section", "station-summary" + (half ? " is-half" : ""));
    const title = element("h3", "station-ribbon", ribbon);
    title.prepend(icon(name));
    const body = element("div", "station-body");
    section.append(title, body);
    return { section, body };
  }

  function link(text, href, label, quiet) {
    const node = element("a", "station-go" + (quiet ? " is-quiet" : ""), text);
    node.href = href;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
    node.setAttribute("aria-label", label);
    return node;
  }

  function row(title, meta, actions = [], urgent = false) {
    const li = element("li", urgent ? "is-urgent" : "");
    const text = element("div");
    text.append(element("span", "", title), element("small", "", meta));
    const buttons = element("div", "crm-actions");
    buttons.append(...actions);
    li.append(text, buttons);
    return li;
  }

  // Cada aviso usa la misma llave si se reintenta: la base no lo anota dos veces.
  function requestKey(action) {
    if (!keys.has(action)) keys.set(action, crypto.randomUUID());
    return keys.get(action);
  }

  async function markSent(item, button, note) {
    button.disabled = true;
    try {
      const action = `crm-${item.id}-${item.kind}`;
      await api("messages", { order_id: item.id, kind: item.kind, request_key: requestKey(action) });
      keys.delete(action);
      const queue = await api("messages");
      // Solo cambia la lista: no se vuelve a consultar Facebook ni se borra lo escrito en el buscador.
      button.closest("section")?.replaceWith(pendingBlock(queue));
    } catch (error) {
      button.disabled = false;
      note.textContent = error.message;
    }
  }

  function pendingBlock(queue) {
    const { section, body } = block("Por contactar hoy", "chat");
    const list = element("ul", "station-summary-list");
    const note = element("p", "station-summary-note");
    note.setAttribute("role", "status");
    const items = [...queue.ready, ...queue.balance, ...queue.review];
    for (const item of items) {
      const kind = KINDS[item.kind];
      const href = whatsapp(item.phone, item.text);
      const sent = element("button", "station-go is-quiet", "Ya lo envié");
      sent.type = "button";
      sent.setAttribute("aria-label", `Marcar como enviado: ${kind.label} a ${item.name}`);
      sent.addEventListener("click", () => markSent(item, sent, note));
      const meta = `${kind.label} · ${item.folio}` + (item.balance_minor > 0 ? ` · saldo ${money(item.balance_minor)}` : "");
      const actions = href ? [link("WhatsApp", href, `Abrir WhatsApp con ${item.name}`), sent] : [sent];
      list.append(row(item.name, href ? meta : meta + " · sin teléfono válido", actions, item.kind === "ready"));
    }
    if (!items.length) list.append(element("li", "station-summary-empty", "Nadie espera mensaje hoy."));
    body.append(list, note);
    const source = element("p", "station-source", "fuente: ");
    source.append(element("b", "", "Base NC · avisos por WhatsApp"));
    section.append(source);
    return section;
  }

  // Facebook: cuántos mensajes sin leer tiene la página (si está conectada en Editar oficina).
  async function facebookRow() {
    try {
      const response = await fetch("/api/office/connections", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business: "nancy", provider: "facebook" })
      });
      const data = response.ok ? await response.json() : null;
      if (data?.status !== "connected") {
        return row("Facebook", "Conecta la página en Editar oficina para contar los mensajes sin leer.",
          [link("Bandeja", INBOX, "Abrir la bandeja de mensajes de Meta Business")]);
      }
      const unread = data.activity?.unread_messages;
      const meta = unread == null ? "No se pudieron contar los mensajes."
        : unread ? `${unread} ${unread === 1 ? "mensaje sin leer" : "mensajes sin leer"} en Messenger` : "Sin mensajes por leer";
      return row("Facebook", meta, [link("Bandeja", INBOX, "Abrir la bandeja de mensajes de Meta Business"),
        link("Página", data.link, "Abrir la página de Facebook", true)], unread > 0);
    } catch {
      return row("Facebook", "Sin conexión con Facebook.");
    }
  }

  async function googleRow() {
    try {
      const response = await fetch("/api/office/connections", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business: "nancy", provider: "google" })
      });
      const data = response.ok ? await response.json() : null;
      if (!data?.link) return row("Reseñas de Google", "Escribe la dirección del taller en Editar oficina.");
      return row("Reseñas de Google", "Contesta las opiniones desde el perfil del taller en Maps.",
        [link("Abrir", data.link, "Abrir Google Maps para contestar reseñas")]);
    } catch {
      return row("Reseñas de Google", "Sin conexión con Google.");
    }
  }

  // Facebook puede tardar varios segundos: cada renglón se llena cuando contesta, sin detener la pestaña.
  function networksBlock() {
    const { section, body } = block("Mensajes y opiniones", "star", true);
    const list = element("ul", "station-summary-list");
    for (const [name, ready] of [["Facebook", facebookRow()], ["Reseñas de Google", googleRow()]]) {
      const waiting = row(name, "Consultando…");
      list.append(waiting);
      ready.then((found) => waiting.replaceWith(found));
    }
    body.append(list);
    return section;
  }

  function searchBlock() {
    const { section, body } = block("Buscar clienta", "search", true);
    const form = element("form", "crm-search");
    form.setAttribute("role", "search");
    const label = element("label", "visually-hidden", "Nombre o teléfono");
    const input = element("input");
    input.type = "search";
    input.id = label.htmlFor = "crm-search-input";
    input.placeholder = "Nombre o teléfono";
    input.maxLength = 100;
    input.autocomplete = "off";
    form.append(label, input);
    const list = element("ul", "station-summary-list");
    list.setAttribute("aria-live", "polite");
    form.addEventListener("submit", (event) => event.preventDefault());
    let timer = null;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => search(input.value.trim(), list), 300);
    });
    body.append(form, list);
    return section;
  }

  async function search(term, list) {
    const cycle = ++searchCycle;
    if (term.length < 2) {
      list.replaceChildren();
      return;
    }
    try {
      const found = await api("clients/search?q=" + encodeURIComponent(term));
      if (cycle !== searchCycle) return;
      list.replaceChildren(...found.map((client) => {
        const href = whatsapp(client.phone);
        return row(client.name, client.phone || "sin teléfono", href ? [link("WhatsApp", href, `Abrir WhatsApp con ${client.name}`)] : []);
      }));
      if (!found.length) list.append(element("li", "station-summary-empty", "Ninguna clienta con ese dato."));
    } catch (error) {
      if (cycle === searchCycle) list.replaceChildren(element("li", "station-summary-empty", error.message));
    }
  }

  async function paint() {
    const cycle = ++paintCycle;
    try {
      csrf = (await api("me")).csrf ?? "";
      const queue = await api("messages");
      if (cycle !== paintCycle || panel.hidden) return;
      panel.replaceChildren(pendingBlock(queue), networksBlock(), searchBlock());
    } catch (error) {
      if (cycle !== paintCycle || panel.hidden) return;
      const { section, body } = block("Clientas", "chat");
      body.append(element("p", "station-summary-note", error.message));
      panel.replaceChildren(section);
    }
  }

  // app.js la llama al cambiar de pestaña en Recepción.
  function show(visible) {
    panel.hidden = !visible;
    if (!visible) {
      paintCycle++;
      searchCycle++;
      return;
    }
    const { section, body } = block("Clientas", "chat");
    body.append(element("p", "station-summary-note", "Cargando…"));
    panel.replaceChildren(section);
    paint();
  }

  window.crm = { show };
})();
