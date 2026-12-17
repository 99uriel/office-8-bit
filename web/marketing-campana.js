// Marketing de Nancy Couture: campaña de la semana en tres tarjetas de misión
// (recomendación → aprobación → publicación en Facebook). Todo se arma con textContent.
(() => {
  const root = document.getElementById("marketing-campaign");
  if (!root) return;
  const API = "/api/marketing/campaign";
  const MAX_PHOTO = 4 * 1024 * 1024;
  const ICONS = {
    megaphone: '<path d="M4 10v4h3l9 5V5l-9 5zM19 9.5a4 4 0 0 1 0 5"/>',
    shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>'
  };
  const WRITERS = { claude: "ESCRITO POR CLAUDE", ollama: "ESCRITO POR OLLAMA", plantilla: "ESCRITO CON PLANTILLA" };
  const HELP = [
    ["1. Recomendación.", "La oficina lee ventas, servicios y la encuesta de NC Operativo. Claude escribe el texto con /publicidad; el botón usa Ollama si está instalado, o una plantilla."],
    ["2. Aprobación.", "Puedes editar el texto o pedir otra idea. Al aprobar, la tarjeta 3 se desbloquea y queda registro de quién aprobó."],
    ["3. Publicación.", "Eliges día y hora sugeridos (o los cambias) y Facebook la publica. Al terminar suma una semana a la racha."]
  ];

  let data = null;
  let loading = null;
  let busy = "";
  let message = "";
  let editing = false;
  let draftText = "";
  let read = false;
  let photoOk = false;
  let when = { day: "", time: "" };

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[name]; // solo los dibujos fijos de arriba
    return svg;
  }
  function button(text, kind, onClick, disabled = false) {
    const node = el("button", `campaign-btn is-${kind}`, text);
    node.type = "button";
    node.disabled = disabled || Boolean(busy);
    node.addEventListener("click", onClick);
    return node;
  }
  const chip = (text, light) => el("span", "campaign-chip" + (light ? " is-light" : ""), text);
  const row = (...children) => { const node = el("div", "campaign-row"); node.append(...children.filter(Boolean)); return node; };
  const plural = (n, one, many) => (n === 1 ? one : many);

  function moment(local) {
    const [day, time] = local.split("T");
    const [y, m, d] = day.split("-").map(Number);
    const [h, min] = time.split(":").map(Number);
    return new Date(y, m - 1, d, h, min);
  }
  const dayLabel = (date) => date.toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
  const timeLabel = (date) => date.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
  const stampLabel = (iso) => { const date = new Date(iso); return `${dayLabel(date)}, ${timeLabel(date)}`; };

  async function load() {
    if (!loading) {
      loading = fetch(API, { cache: "no-store" }).then(readResponse).then((value) => {
        accept(value);
      }).catch((error) => {
        message = error.message;
      }).finally(() => { loading = null; paint(); });
    }
    return loading;
  }

  function accept(value) {
    const before = data?.active;
    data = value;
    const active = value.active;
    if (!active || active.id !== before?.id || active.text !== before?.text || active.photo !== before?.photo) {
      read = false;
      photoOk = false;
    }
    if (!active || active.id !== before?.id) {
      editing = false;
      const [day, time] = (active?.suggestedAt ?? "T").split("T");
      when = { day, time };
    }
  }

  async function act(action, extra = {}, label = "Guardando…") {
    if (busy || !data) return;
    busy = label;
    message = "";
    paint();
    try {
      const response = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: data.revision, action, ...extra })
      });
      if (response.status === 409) {
        const problem = await response.json().catch(() => null);
        message = problem?.error ?? "La campaña cambió en otra ventana.";
        busy = "";
        await load();
        return false;
      }
      accept(await readResponse(response));
      return true;
    } catch (error) {
      message = error.message;
      return false;
    } finally {
      busy = "";
      paint();
    }
  }

  // --- Barra de misión ----------------------------------------------------------------------------
  function questBar() {
    const { done, streak, step } = data.mission;
    const bar = el("div", "campaign-quest");
    const meter = el("div", "campaign-meter");
    const value = done && !data.active ? 100 : Math.round(((step - 1) / 3) * 100 + 16);
    meter.setAttribute("role", "progressbar");
    meter.setAttribute("aria-label", "Avance de la misión de la semana");
    meter.setAttribute("aria-valuemin", "0");
    meter.setAttribute("aria-valuemax", "100");
    meter.setAttribute("aria-valuenow", String(value));
    const fill = el("i");
    fill.style.width = `${value}%`;
    meter.append(fill);
    bar.append(el("b", "", "Misión: publicar 1 vez por semana"), meter,
      chip(done && !data.active ? "MISIÓN CUMPLIDA" : `PASO ${step} DE 3`),
      chip(`RACHA: ${streak} ${plural(streak, "SEMANA", "SEMANAS")}`));
    return bar;
  }

  // --- Tarjetas ----------------------------------------------------------------------------------
  function card(number, title, state, lock) {
    const node = el("section", "campaign-card" + (state === "locked" ? " is-locked" : ""));
    const step = el("span", "campaign-step" + (state === "done" ? " is-done" : ""), state === "done" ? "✓" : String(number));
    step.setAttribute("aria-label", state === "done" ? `Paso ${number} hecho` : `Paso ${number}`);
    node.append(step);
    if (lock) node.append(el("span", "campaign-lock", `🔒 ${lock}`));
    const ribbon = el("h4", "campaign-ribbon", title);
    const body = el("div", "campaign-body");
    node.append(ribbon, body);
    return { node, body };
  }

  function hero(iconName, title, subtitle) {
    const node = el("div", "campaign-hero");
    const badge = el("span", "campaign-badge");
    badge.append(icon(iconName));
    const text = el("div");
    text.append(el("h5", "", title), el("p", "", subtitle));
    node.append(badge, text);
    return node;
  }

  function writerChip() {
    const writer = data.writer;
    if (writer.ready) return chip(`OLLAMA LISTO · ${writer.model}`, true);
    if (writer.running) return chip(`OLLAMA SIN EL MODELO ${writer.model} · USA PLANTILLA`, true);
    return chip("SIN OLLAMA · USA PLANTILLA", true);
  }

  function choosePhoto() {
    const input = el("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      if (!["image/jpeg", "image/png"].includes(file.type) || file.size > MAX_PHOTO) {
        message = "Elige una foto JPEG o PNG de hasta 4 MB.";
        paint();
        return;
      }
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        act("photo", { photo: String(reader.result).split(",")[1] }, "Subiendo la foto…");
      });
      reader.readAsDataURL(file);
    });
    input.click();
  }

  function recommendationCard() {
    const active = data.active;
    const approved = active?.status === "approved";
    const { node, body } = card(1, "Recomendación de publicidad", active ? "done" : "open");
    if (!active) {
      const last = data.history[0];
      body.append(hero("megaphone", "¿Qué publicamos esta semana?",
        "La oficina revisa ventas, servicios y la encuesta, y te propone qué promover."));
      if (data.mission.done && last) body.append(el("p", "campaign-note", `Misión cumplida: ya hay publicación para esta semana (${stampLabel(last.publishedAt)}).`));
      body.append(row(writerChip()),
        row(button(busy.startsWith("Pensando") ? busy : "Recomendar publicidad", "main", () => act("recommend", {}, "Pensando… Ollama puede tardar hasta 2 minutos"))));
      return node;
    }
    body.append(hero("megaphone", `Promover: ${active.service.toLowerCase()}`, "Lo que dicen tus números de los últimos 60 días"));
    const list = el("ul", "campaign-why");
    for (const reason of active.reasons) {
      const item = el("li");
      item.append(el("b", "", reason.figure), el("span", "", reason.text));
      list.append(item);
    }
    body.append(list, row(chip(WRITERS[active.writer] ?? "ESCRITO CON PLANTILLA"),
      data.checks?.noMoney && chip("SIN PRECIOS NI DESCUENTOS", true)));
    if (editing) {
      const area = el("textarea", "campaign-draft");
      area.value = draftText;
      area.maxLength = 1500;
      area.rows = 7;
      area.setAttribute("aria-label", "Descripción de la publicación");
      area.addEventListener("input", () => { draftText = area.value; });
      body.append(area, row(
        button("Guardar texto", "main", async () => { if (await act("edit", { text: draftText })) editing = false; paint(); }),
        button("Cancelar", "quiet", () => { editing = false; paint(); })));
      return node;
    }
    body.append(el("p", "campaign-draft", active.text));
    if (!approved) {
      body.append(
        row(button("Editar texto", "quiet", () => { editing = true; draftText = active.text; paint(); root.querySelector("textarea")?.focus(); }),
          button(busy.startsWith("Pensando") ? "Pensando…" : "Otra idea", "quiet", () => act("recommend", {}, "Pensando… Ollama puede tardar hasta 2 minutos"))),
        row(button(active.photo ? "Cambiar foto" : "Agregar foto (opcional)", "quiet", choosePhoto),
          active.photo && button("Quitar foto", "quiet", () => act("photo", { photo: null })),
          button("Descartar", "quiet", () => { if (confirm("¿Descartar esta campaña?")) act("discard"); })));
    }
    return node;
  }

  function check(text, ok, input) {
    const item = el("li", ok ? "is-ok" : "");
    if (input) {
      const label = el("label");
      const box = el("input");
      box.type = "checkbox";
      box.checked = ok;
      box.disabled = Boolean(busy);
      box.addEventListener("change", () => { input(box.checked); paint(); });
      label.append(box, document.createTextNode(` ${text}`));
      item.append(label);
    } else {
      item.textContent = `${ok ? "☑" : "☒"} ${text}`;
    }
    return item;
  }

  function approvalCard() {
    const active = data.active;
    const approved = active?.status === "approved";
    const { node, body } = card(2, "Aprobación", approved ? "done" : active ? "open" : "locked",
      active ? "" : "Se abre con la recomendación");
    body.append(hero("shield", "Revisa antes de que salga", "Nada se publica sin el sello de administración"));
    if (!active) return node;
    const stamp = el("div", "campaign-stamp" + (approved ? " is-approved" : ""));
    if (approved) {
      stamp.append(document.createTextNode("APROBADO"), el("span", "", `${active.approvedBy} · ${stampLabel(active.approvedAt)}`));
      body.append(stamp, row(button("Pedir cambios", "quiet", () => act("reopen"))));
      return node;
    }
    const checks = el("ul", "campaign-check");
    checks.append(
      check("El texto no promete precios ni descuentos.", data.checks?.noMoney),
      check("No menciona a ninguna clienta ni teléfonos.", data.checks?.noClients),
      check("Leí el texto completo y suena a Nancy Couture.", read, (value) => { read = value; }),
      active.photo ? check("La foto es del taller.", photoOk, (value) => { photoOk = value; })
        : el("li", "is-muted", "Sin foto: se publica solo el texto."));
    stamp.append(document.createTextNode("POR APROBAR"), el("span", "", "falta tu sello"));
    const ready = read && (!active.photo || photoOk) && data.checks?.noMoney && data.checks?.noClients;
    body.append(checks, stamp,
      row(button("Aprobar", "main", () => act("approve", { read, photoOk }), !ready || editing),
        button("Pedir cambios", "quiet", () => { editing = true; draftText = active.text; paint(); root.querySelector("textarea")?.focus(); })),
      row(chip("QUEDARÁ ANOTADO QUIÉN Y CUÁNDO APROBÓ", true)));
    return node;
  }

  function postPreview(text, photo, subtitle) {
    const post = el("div", "campaign-post");
    const head = el("div", "campaign-post-head");
    const who = el("div");
    who.append(el("b", "", "Nancy Couture"), el("small", "", subtitle));
    head.append(el("span", "campaign-avatar", "NC"), who);
    post.append(head, el("p", "campaign-post-text", text));
    if (photo) {
      const image = el("img", "campaign-photo");
      image.alt = "Foto de la publicación";
      image.src = `${API}/photo?v=${photo.slice(0, 16)}`;
      post.append(image);
    }
    return post;
  }

  function publishCard() {
    const active = data.active;
    const approved = active?.status === "approved";
    const last = data.history[0];
    const sent = !active && last;
    const { node, body } = card(3, "Publicación en Facebook", approved ? "open" : sent ? "done" : "locked",
      approved || sent ? "" : "Se abre al aprobar");
    if (!active) {
      if (last) {
        const date = last.scheduledFor ? moment(last.scheduledFor) : new Date(last.publishedAt);
        body.append(postPreview(last.text, null, `${last.scheduledFor ? "Programada" : "Publicada"} · ${dayLabel(date)}, ${timeLabel(date)}`));
        const link = el("a", "campaign-btn is-quiet", "Ver en Facebook");
        link.href = `https://www.facebook.com/${last.postId}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        body.append(row(link));
      } else {
        body.append(el("p", "campaign-note", "Aquí verás cómo queda la publicación antes de mandarla."));
      }
      return node;
    }
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(when.day) && /^\d{2}:\d{2}$/.test(when.time);
    const chosen = valid ? moment(`${when.day}T${when.time}`) : null;
    body.append(postPreview(active.text, active.photo, chosen ? `Programada · ${dayLabel(chosen)}, ${timeLabel(chosen)}` : "Vista previa"));
    const fields = el("div", "campaign-when");
    for (const [key, label, type] of [["day", "Día", "date"], ["time", "Hora", "time"]]) {
      const wrap = el("label", "", label);
      const input = el("input");
      input.type = type;
      input.value = when[key];
      input.disabled = !approved || Boolean(busy);
      input.addEventListener("change", () => { when[key] = input.value; paint(); });
      wrap.append(input);
      fields.append(wrap);
    }
    body.append(fields);
    const blocked = !approved || !data.facebook;
    body.append(row(
      button(busy.startsWith("Mandando") ? busy : "Programar", "main", () => act("publish", { when: `${when.day}T${when.time}` }, "Mandando a Facebook…"), blocked || !valid),
      button("Publicar ahora", "quiet", () => {
        if (confirm("¿Publicar ahora en la página de Facebook de Nancy Couture?")) act("publish", { when: "now" }, "Mandando a Facebook…");
      }, blocked)));
    if (!data.facebook) {
      body.append(el("p", "campaign-note is-warn", "Falta conectar Facebook: guarda el ID de la página y el token (con permiso pages_manage_posts) en Datos del negocio."),
        row(button("Datos del negocio", "quiet", () => window.office?.openBusiness("nancy"))));
    } else {
      body.append(row(chip("SALE A SU HORA AUNQUE LA PC ESTÉ APAGADA", true)));
    }
    return node;
  }

  function paint() {
    const header = el("header", "campaign-header");
    const title = el("h3", "", "Campaña de la semana");
    title.id = "campaign-title";
    header.append(el("small", "", "ADMINISTRACIÓN · MARKETING"), title);
    if (!data) {
      root.replaceChildren(header, el("p", "campaign-status", message || "Cargando la campaña…"));
      return;
    }
    // Conserva el texto que se está editando y el foco al repintar.
    const focused = document.activeElement;
    const hadFocus = root.contains(focused) && focused.tagName === "TEXTAREA";
    const chain = el("div", "campaign-chain");
    const arrow = () => { const node = el("span", "campaign-arrow"); node.setAttribute("aria-hidden", "true"); node.append(el("i", "", "➜")); return node; };
    chain.append(recommendationCard(), arrow(), approvalCard(), arrow(), publishCard());
    const status = el("p", "campaign-status" + (message ? " is-warn" : ""), busy || message);
    status.setAttribute("role", "status");
    const help = el("div", "campaign-help");
    for (const [bold, text] of HELP) {
      const item = el("p");
      item.append(el("b", "", bold), document.createTextNode(` ${text}`));
      help.append(item);
    }
    root.replaceChildren(header, questBar(), status, chain, help);
    if (hadFocus) root.querySelector("textarea")?.focus();
  }

  window.marketingCampaign = {
    show() {
      paint();
      load();
    }
  };
})();
