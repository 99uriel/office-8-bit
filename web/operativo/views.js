import { paths } from "./icons.js";

export const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[ch]));
// Puente con el celular del taller: lo escribe el servidor HTTPS (operativo_api.note_bridge).
const stampText = value => new Date(value).toLocaleString("es-MX",{dateStyle:"short",timeStyle:"short"});
const minutesSince = value => value ? (Date.now()-Date.parse(value))/60000 : Infinity;
export const bridgeStatus = b => {
  const server = minutesSince(b.server) <= 3, phone = minutesSince(b.phone) <= 24*60;
  return `<small class="${server?"":"red"}">${server ? "Servidor del celular encendido." :
      "El servidor del celular está apagado"+(b.server ? " desde el "+esc(stampText(b.server)) : "")+": el celular no puede sincronizar."}</small>
    <small class="${phone?"":"red"}">${b.phone ? "Último contacto del celular: "+esc(stampText(b.phone)) : "El celular todavía no se ha conectado."}</small>`;
};
const pesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
export const money = value => pesos.format((value ?? 0) / 100);
export const ic = (name, cls = "") => `<svg aria-hidden="true" class="icon ${cls}" viewBox="0 0 24 24">${paths[name] || paths.clipboard}</svg>`;
export const field = (label, name, value = "", attrs = "") =>
  `<label class="labelgroup">${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
export const pair = (a, b) => `<div class="row between"><span>${a}</span><span>${b}</span></div>`;
export const brand = (sub = "D E S D E  1 9 9 6") => `<div class="brand"><h1>Nancy Couture</h1><small>${sub}</small></div><hr>`;
export const operativoBase = "/operativo";
const demoBase = operativoBase+"/demo";
const pathname = globalThis.location?.pathname;
export const demo = pathname===demoBase || pathname?.startsWith(demoBase+"/")===true;
export const base = demo ? demoBase : operativoBase;
export const apiBase = demo ? "/api/operativo-demo/" : "/api/operativo/";
const demoLink = `<a class="btn outline" href="${demoBase}">Modo demo</a>`;
// La entrada a Office 8-bit (/operativo?panel=oficina) lleva la marca de la oficina, no la de Nancy Couture.
export const officeLogin = !demo && new URLSearchParams(globalThis.location?.search ?? "").get("panel") === "oficina";
// El dibujo de la pantalla de carga de la app de Windows (PantallaCarga en Oficina.cs), sin fondo.
const officeLocal = (x, alto, filas, luz) => {
  const y = 180 - alto;
  let s = `<rect x="${x}" y="${y}" width="58" height="${alto}" fill="#4a382f"/><rect x="${x}" y="${y}" width="58" height="6" fill="#c5ac81"/>`;
  for (let i = 0; i < filas * 2; i++) s += `<rect x="${x + 8 + i % 2 * 24}" y="${y + 14 + Math.floor(i / 2) * 20}" width="18" height="12" fill="${luz}"/>`;
  return s;
};
const officeBrand = () => `<div class="brand office-brand"><svg viewBox="0 0 320 218" role="img" aria-label="Office 8-bit. Una oficina virtual para negocios reales">
  <text x="106" y="40" text-anchor="middle" font-family="Consolas, monospace" font-weight="700" font-size="28" fill="#2b201b">OFFICE</text>
  <rect x="161" y="12" width="100" height="36" fill="#c5ac81"/>
  <text x="211" y="40" text-anchor="middle" font-family="Consolas, monospace" font-weight="700" font-size="28" fill="#2b201b">8-BIT</text>
  ${officeLocal(61, 50, 1, "#fac775")}${officeLocal(131, 72, 2, "#fac775")}${officeLocal(201, 56, 1, "#8a6f55")}
  <rect x="47" y="180" width="226" height="4" fill="#c5ac81"/>
  <text x="160" y="210" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="13" fill="#9a7b4f">Una oficina virtual para negocios reales</text>
</svg></div><hr>`;
const path = key => key ? `${base}/${key}` : base;
const link = (title, target, icon = "", css = "dark") =>
  `<a class="btn ${css}" href="${target}" data-page>${icon ? ic(icon) : ""}${title}</a>`;
const action = (title, key, icon = "", css = "dark", attrs = "") =>
  `<button type="button" class="btn ${css}" data-do="${key}" ${attrs}>${icon ? ic(icon) : ""}${title}</button>`;
const submit = (title, icon = "", css = "dark") =>
  `<button class="btn ${css}" type="submit">${icon ? ic(icon) : ""}${title}</button>`;
const section = label => `<div class="section">${label}</div>`;
const head = (title, icon = "", parent = base) =>
  `<header class="screenheader"><a class="back" href="${parent}" aria-label="Volver" data-page>${ic("back")}</a><h2>${title}</h2>${icon ? ic(icon) : ""}</header>`;
const kpi = (count, title, cls = "") =>
  `<div class="card"><div class="kpi ${cls}">${esc(count)}</div><small>${title}</small></div>`;
const bar = p => `<div class="bar" aria-hidden="true"><i style="width:${Math.min(100, Math.max(0, p || 0))}%"></i></div>`;
const empty = (title, icon = "clipboard") => `<div class="empty">${ic(icon, "xl")}<p>${title}</p></div>`;
const menu = (icon, title, description, target) =>
  `<a class="card menu order-link" href="${target}" data-page><span class="row">${ic(icon)}<span class="grow tight"><strong>${title}</strong><small>${description}</small></span>${ic("chevron")}</span></a>`;
const total = draft => draft.lines.reduce((sum,l) => sum + (Number(l.q) || 0) * (cents(l.p) ?? 0), 0);
export const cents = value => {
  const [whole, decimal = ""] = String(value).trim().replace(",", ".").split(".");
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(String(value).trim())) return null;
  const amount = Number(whole) * 100 + Number(decimal.padEnd(2,"0"));
  return Number.isSafeInteger(amount) ? amount : null;
};
const deliveryFilters = [["today","Entregas de hoy"],["tomorrow","Entregas de mañana"],["overdue","Entregas atrasadas"]];
const productionNames = {received:"Recibido", sewing:"En costura", ready:"Listo", delivered:"Entregado"};
const productionStages = {pending:"received", work:"sewing", ironing:"sewing", review:"sewing", ready:"ready", delivered:"delivered"};
const tone = value => value === "ready" || value === "delivered" ? "green" : "warn";
const statusText = o => productionNames[o.production_stage ?? productionStages[o.state]] ?? (o.state==="cancelled" ? "Cancelado" : o.state);
const status = o => `<span class="status ${tone(o.state)}">${esc(statusText(o))}${o.late ? ' <span class="red">· Atrasado</span>' : ""}</span>`;
const fmt = (day, options) => new Intl.DateTimeFormat("es-MX", { ...options, timeZone:"UTC" }).format(new Date(`${day}T12:00:00Z`));
export const calendarDay = (day, offset) => {
  const baseDate = new Date(`${day}T12:00:00Z`);
  baseDate.setUTCDate(baseDate.getUTCDate() + offset);
  return baseDate.toISOString().slice(0,10);
};
export const localDue = value => value ? `${value.slice(8,10)}/${value.slice(5,7)}/${value.slice(0,4)} · ${value.slice(11,16)}` : "";
const dueCaption = value => `${fmt(value.slice(0,10), {day:"2-digit",month:"short"})} · ${value.slice(11,16)}`;
const stamp = (value, zone, options) => new Intl.DateTimeFormat("es-MX", {timeZone:zone, ...options}).format(new Date(value));
const clock = (value, zone) => stamp(value, zone, {hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const plus = value => value ? " checked" : "";
const locationOptions = (config, selected, placeholder = "Sin asignar") => `<option value="">${placeholder}</option>` +
  config.locations.map(location => `<option value="${location.id}" ${String(selected) === String(location.id) ? "selected" : ""}>${esc(location.label)} · ${esc(location.code)}</option>`).join("");
const methodRadios = (method = "cash") => `<div class="row">
  <label class="choice"><input type="radio" name="method" value="cash"${plus(method === "cash")}>Efectivo</label>
  <label class="choice"><input type="radio" name="method" value="transfer"${plus(method === "transfer")}>Transferencia</label></div>`;
const dateField = day => field("Fecha", "view_date", day, "type=date class=metrics-date");
const slot = (title, body) => `<details class="card"><summary><strong>${title}</strong></summary>${body}</details>`;
const form = (key, contents) => `<form class="form" data-action="${key}">${contents}</form>`;
const choice = (label, name, options = {}) => `<label class="labelgroup">${label}<select name="${name}" required><option value="">Elige una opción</option>${Object.entries(options).map(([value,text])=>`<option value="${esc(value)}">${esc(text)}</option>`).join("")}</select></label>`;
const hidden = (name, value) => `<input name="${name}" type="hidden" value="${esc(value)}">`;
export const can = (s, permission) => Boolean(s.session?.user?.permissions[permission]);

export function auth(session) {
  if (demo) return brand() + `<div class="card"><h2>Modo demo</h2><p>Practica con pedidos y clientas de ejemplo.</p>
    ${form("start-demo",submit("Comenzar práctica","scissors"))}</div>`;
  const setup = session.setup;
  return (officeLogin ? officeBrand() : brand("NC OPERATIVO · DESDE 1996")) + `<div class="card"><h2>${setup ? "Crear cuenta administradora" : "Iniciar sesión"}</h2>${form(setup ? "setup" : "login",
    (setup ? field("Nombre", "name", "", "required autocomplete=name maxlength=100") : "") +
    field("Usuario", "username", "", "required autocomplete=username maxlength=40") +
    field("Contraseña", "password", "", `required type=password maxlength=256 autocomplete=${setup ? "new-password minlength=12" : "current-password"}`) +
    submit(setup ? "Crear cuenta e iniciar sesión" : "Entrar", "lock"))}</div>` + demoLink;
}

export function home(s) {
  const user = s.session.user;
  const data = s.data.metrics;
  const nav = [["house","Inicio",base,true],["clipboard","Pedidos",path("pedidos"),can(s,"orders.read")],
    ["scan","Escanear",path("escanear"),can(s,"orders.read")],["user","Perfil",path("perfil"),true]];
  return brand() + `<div class="row"><div class="grow tight"><h2>Hola, ${esc(user.name)}</h2><small>${fmt(s.data.day,{weekday:"long",day:"numeric",month:"long"})}</small></div>
    ${can(s,"notifications.read") ? `<a class="iconbutton" href="${path("notificaciones")}" aria-label="Notificaciones" data-page>${ic("bell")}</a>` : ""}
    <a class="avatar" href="${path("perfil")}" aria-label="Perfil" data-page>${esc(user.name[0])}</a></div>
    ${(s.data.alerts??[]).map(a=>`<a class="card order-link" href="${path(a.kind==="budget"?"finanzas":"ventas")}${a.day?"?date="+esc(a.day):""}" data-page>
      <strong class="${a.kind==="budget"?"":"red"}">${esc(a.text)}</strong>${a.kind==="budget"?`<small>${money(a.actual_minor)} de ${money(a.planned_minor)}</small>`:`<small>${a.kind==="late"?money(a.amount_minor)+" · ":""}Ir al corte de caja</small>`}</a>`).join("")}
    ${can(s,"orders.read") ? `<nav class="delivery-reminders" aria-label="Entregas">${deliveryFilters.map(([key,label])=>
      `<a class="card order-link" href="${path("pedidos")}?state=${key}" data-page>
        <strong class="kpi ${key==="overdue" && data[key]>0?"red":""}">${esc(data[key])}</strong><small>${label}</small>
      </a>`).join("")}</nav>
    <div class="grid2">${kpi(data.pending,"Pedidos pendientes")}
      <a class="card order-link" href="${path("listos")}" data-page><strong class="kpi">${esc(data.ready)}</strong><small>Listos para recoger</small></a>
    </div>` : ""}
    ${user.role==="admin" ? menu("calendar","Mi jornada","Cobranza, taller, caja y compras",path("jornada")) : ""}
    ${can(s,"orders.create") ? link("Registrar venta",path("ventas/nueva"),"plus") : ""}
    ${can(s,"orders.read") ? menu("clipboard","Pedidos pendientes","Consultar trabajos por realizar",path("pedidos")+"?state=pending") + menu("scan","Escanear QR","Localizar y entregar prendas",path("escanear")) : ""}
    ${can(s,"agenda.read") ? menu("calendar","Agenda de entregas","Consultar próximos compromisos",path("agenda")) : ""}
    ${can(s,"sales.read") ? menu("wallet","Ventas del día","Ventas y cobros registrados",path("ventas")) : ""}
    ${can(s,"notifications.read") ? menu("bell","Notificaciones",`${data.unread ?? 0} avisos pendientes`,path("notificaciones")) : ""}
    ${can(s,"messages.send") ? menu("phone","Avisos a clientas",`${data.messages ?? 0} por enviar por WhatsApp`,path("avisos")) : ""}
    ${s.data.backup!==undefined ? `<small class="${s.data.backup===s.data.day?"":"red"}">${s.data.backup ? "Último respaldo automático: "+esc(s.data.backup) : "Todavía no hay respaldo automático."}</small>` : ""}
    ${s.data.external_backup!==undefined ? `<small class="${s.data.external_backup===s.data.day?"":"red"}">${
      s.data.external_backup===null ? "Falta la segunda copia: abre «elegir_respaldo» en la carpeta de la oficina." :
      s.data.external_backup ? "Segunda copia: "+esc(s.data.external_backup) :
      "La segunda copia no se está haciendo: revisa que la USB o la carpeta estén conectadas."}</small>` : ""}
    ${s.data.bridge ? bridgeStatus(s.data.bridge) : ""}
    ${demo?"":demoLink}<hr><nav class="nav" aria-label="Navegación operativa">${nav.filter(item=>item[3]).map(([icon,label,url]) =>
      `<a class="iconbutton" href="${url}" data-page>${ic(icon)}<small>${label}</small></a>`).join("")}</nav>`;
}

export function ready(s) {
  return head("Listos para recoger","box") +
    `<ul class="pickup-list" id="ready-orders" role="list" aria-live="polite">${readyOrders(s.data.orders)}</ul>`;
}

export function messages(s) {
  const d=s.data;
  const card=m=>`<div class="card stack" data-message="${esc(m.id)}">
    <div class="row between"><strong>${esc(m.name)}</strong><a href="${path("pedidos/"+m.id)}" data-page>${esc(m.folio)}</a></div>
    ${m.balance_minor>0 ? pair("Saldo",money(m.balance_minor)) : ""}
    ${m.last_sent ? `<small>Último aviso: ${esc(stamp(m.last_sent,s.session.timezone,{day:"2-digit",month:"short"}))}</small>` : ""}
    <small>${esc(m.text)}</small>
    ${demo ? "<small>En modo demo no se abre WhatsApp.</small>" :
      `<a class="btn outline" href="https://wa.me/52${esc(m.phone)}?text=${encodeURIComponent(m.text)}" target="_blank" rel="noopener noreferrer">${ic("phone")}Abrir WhatsApp</a>`}
    ${form("message-sent",`<input type="hidden" name="order_id" value="${esc(m.id)}"><input type="hidden" name="kind" value="${esc(m.kind)}">`+
      submit("Marcar como enviado","check","soft"))}
  </div>`;
  return head("Avisos a clientas","phone") +
    `<small>La app arma la lista; tú revisas el mensaje en WhatsApp y lo envías. Después márcalo como enviado para que no se repita.</small>
    <h3>Pedidos listos para recoger</h3>${d.ready.map(card).join("") || empty("No hay avisos de pedido listo por enviar","check")}
    <h3>Saldos pendientes</h3>${d.balance.map(card).join("") || empty("No hay recordatorios de saldo por enviar","check")}
    <small>Los saldos se recuerdan a quien ya recogió con adeudo o tiene su pedido listo, cada ${esc(d.reminder_days)} días hasta que liquide.</small>
    <h3>Pedir reseña en Google</h3>${d.review_url
      ? (d.review.map(card).join("") || empty("No hay reseñas por pedir","check")) +
        `<small>Se pide una sola vez a cada clienta, después de una entrega de los últimos ${esc(d.review_days)} días.</small>`
      : `<small>Para pedir reseñas, el administrador debe pegar el enlace de Google en Perfil → Ubicaciones y servicios → Reseñas de Google.</small>`}`;
}

export function readyOrders(orders) {
  return orders.map(order=>`<li class="card"><strong>${esc(order.folio)}</strong><span>${esc(order.name)}</span></li>`).join("")
    || '<li class="pickup-empty">No hay pedidos listos para recoger.</li>';
}


export function sale(s) {
  const d=s.draft, sum=total(d), paid=d.kind==="complete" ? sum : d.kind==="advance" ? cents(d.advance) ?? 0 : 0;
  return brand("NC OPERATIVO · DESDE 1996") + `<div class="row"><h2 class="grow">Nuevo pedido</h2>${ic("clipboard")}</div>` +
    form("sale", `${section("DATOS DEL CLIENTE")}
      <div class="labelgroup"><label for="client-name">Cliente</label><div class="row">${ic("search")}<input id="client-name" name="client_name" placeholder="Buscar por nombre" value="${esc(d.client_name)}" required maxlength="120"></div><div id="suggest-name" class="stack"></div></div>
      <div class="labelgroup"><label for="client-phone">Celular</label><div class="row">${ic("phone")}<input id="client-phone" name="client_phone" inputmode="tel" value="${esc(d.client_phone)}" required maxlength="35"></div><div id="suggest-phone" class="stack"></div></div>
      <div id="client-selection" class="notice" ${d.client_id ? "" : "hidden"}>Cliente vinculado</div>
      <label class="choice" ${d.duplicate ? "" : "hidden"}><input type="checkbox" name="confirm_new"${plus(d.confirm_new)}>Registrar como una persona distinta</label>
      <hr>${section("SERVICIOS SOLICITADOS")}
      <div class="stack" id="lines">${d.lines.map((l,i) => `<div class="card line-card">
        ${pair(`<strong>Servicio ${i+1}</strong>`,`<button class="iconbutton" type="button" data-do="remove-line" data-id="${i}" aria-label="Eliminar servicio ${i+1}" ${d.lines.length===1?"disabled":""}>${ic("trash")}</button>`)}
        ${field("Servicio",`line_${i}_d`,l.d,`required maxlength=160 list=service-catalog`)}
        <div class="grid2">${field("Cantidad",`line_${i}_q`,l.q,"type=number min=1 max=100 required")}
          ${field(l.custom?"Precio personalizado":"Precio de catálogo",`line_${i}_p`,l.p,l.custom?"inputmode=decimal required":"readonly placeholder='—'")}</div>
        ${action(l.custom?"Usar precio de catálogo":"Personalizar precio","toggle-price","","outline",`data-id="${i}" aria-expanded="${Boolean(l.custom)}"`)}
        ${l.custom?field("Motivo del ajuste",`line_${i}_r`,l.r??"","maxlength=300 placeholder='Dificultad, descuento u otro'"):""}
        ${field("Especificación (opcional)",`line_${i}_n`,l.n??"",'maxlength=500 placeholder="Ej. subir 3 cm · ajustar 2 dedos"')}
        ${field("Núm. de prenda por arreglo",`line_${i}_g`,l.g??"",'maxlength=399 placeholder="Ej. 1, 2 para dos arreglos"')}
        ${pair("<small>Importe</small>",`<strong id="line-total-${i}">${money((Number(l.q)||0) * (cents(l.p)??0))}</strong>`)}</div>`).join("")}</div>
      <datalist id="service-catalog">${s.config.catalog.map(entry=>`<option value="${esc(entry.name)}">${entry.unit_minor==null?"":esc(money(entry.unit_minor))}</option>`).join("")}</datalist>
      <small>Con varias prendas y distinta cantidad de arreglos, asigna cada servicio por número según el orden de las prendas. Si es uno a uno, puedes dejar todos los números vacíos.</small>
      ${action("Agregar servicio","add-line","plus","outline")}
      <div class="card soft">${section("TOTAL DEL PEDIDO")}<div class="kpi big" id="sale-total">${money(sum)} MXN</div></div>
      ${section("INFORMACIÓN DEL COBRO")}<fieldset class="unboxed"><legend>Tipo de cobro</legend>
        ${[["complete","Pago completo"],["advance","Anticipo"],["pending","Pago pendiente"]].map(([key,label]) =>
          `<label class="choice"><input type="radio" name="kind" value="${key}"${plus(d.kind===key)}>${label}</label>`).join("")}</fieldset>
      ${d.kind==="pending" ? "" : `<fieldset class="unboxed"><legend>Método de pago</legend>${methodRadios(d.method)}</fieldset>`}
      ${d.kind!=="pending" && d.method==="transfer" ? field("Referencia de transferencia","reference",d.reference??"","maxlength=120") : ""}
      ${d.kind==="advance" ? field("Monto del anticipo","advance",d.advance,"inputmode=decimal required") + action("Aplicar anticipo del 50%","half","","outline") : ""}
      <div class="card">${pair("Importe recibido",`<strong class="green" id="sale-paid">${money(paid)}</strong>`)}<hr>
        ${pair("<strong>Saldo pendiente</strong>",`<strong id="sale-balance">${money(sum-paid)}</strong>`)}</div>
      <hr>${section("ENTREGA Y ALMACÉN")}
      ${can(s,"orders.schedule")?action("Consultar cupo para estos arreglos","capacity","calendar","outline"):""}
      <small id="capacity-result" role="status"></small>
      ${field("Fecha de entrega","due_date",d.due_date,"type=date required")}
      ${field("Hora de entrega","due_time",d.due_time,"type=time required")}
      <label class="labelgroup">Ubicación inicial de las prendas<select name="location_id">${locationOptions(s.config,d.location_id)}</select></label>
      ${field("Número de prendas","garment_count",d.garment_count,"type=number min=1 max=100 required")}
      ${slot("Descripción de prendas y excepciones", `<label class="labelgroup">Prendas (una por renglón)<textarea name="garments" maxlength="2000" rows="3">${esc(d.garments)}</textarea></label>
        <label class="labelgroup">Instrucciones del pedido<textarea name="notes" maxlength="1000">${esc(d.notes)}</textarea></label>${field("Motivo de entrega fuera de horario","schedule_reason",d.schedule_reason,"maxlength=300")}`)}
      <div class="row">${ic("bell")}<span class="desc">Recordatorio un día antes si la compostura continúa pendiente.</span></div>
      ${submit("Registrar venta","check")}`);
}

export function orderList(s) {
  const filters = [["all","Todos"],["pending","Pendientes"],["late","Atrasados"],...Object.entries(productionNames)];
  return head("Mis pedidos","clipboard") +
    form("search-orders", `<input aria-label="Buscar cliente o folio" name="q" placeholder="Buscar cliente o folio..." value="${esc(s.query.q ?? "")}" maxlength="100">`) +
    orderFilters(s, filters, "Filtrar pedidos") +
    orderFilters(s, deliveryFilters, "Filtrar por fecha de entrega") +
    `<div id="order-results">${orderCards(s)}</div>${can(s,"services.complete") ? link("Mis trabajos",path("servicios"),"scissors","outline"):""}`;
}

function orderFilters(s, filters, label) {
  return `<div class="segments order-filters" role="group" aria-label="${label}">${filters.map(([key,text])=>{
    const selected=(s.query.state??"all")===key;
    return `<button type="button" data-do="orders-filter" data-filter="${key}" class="${selected?"active":""}" aria-pressed="${selected}">${text}</button>`;
  }).join("")}</div>`;
}

export function orderCards(s) {
  const found=s.data.orders;
  const page=Number(s.query.page || 1);
  return `<div class="stack">${found.map(o => `<a class="card order-link" data-page href="${path(`pedidos/${o.id}`)}">
      ${pair(`<small>${esc(o.folio)}</small>`,status(o))}<h3>${esc(o.name)}</h3><div>${esc(o.summary)}</div><hr>
      <div class="row">${ic("calendar")}<small>${dueCaption(o.due_local)}</small><span class="grow"></span>${ic("warehouse")}<small>${esc(o.locations || (o.state==="delivered"?"Salida":"Sin asignar"))}</small></div></a>`).join("") || empty("Sin coincidencias")}
    ${page>1 || s.data.more ? `<div class="row actions">${page>1 ? action("Anterior","orders-page","","outline",`data-page-number="${page-1}"`):""}
      ${s.data.more ? action("Siguiente","orders-page","","outline",`data-page-number="${page+1}"`):""}</div>`:""}</div>`;
}

const mappedLocations = o => [...new Set(o.garments.map(g => g.location || g.code || "Sin asignar"))];
function whatsappTemplates(s, o) {
  if (!/^[0-9]{10}$/.test(o.phone ?? "")) {
    return slot("WhatsApp", "<p>Falta un celular válido en la ficha de la clienta.</p>");
  }

  const todayParts = new Intl.DateTimeFormat("es-MX", {
    timeZone:s.session.timezone, year:"numeric", month:"2-digit", day:"2-digit"
  }).formatToParts(new Date());
  const {year,month,day} = Object.fromEntries(todayParts.map(({type,value})=>[type,value]));
  const tomorrow = calendarDay(`${year}-${month}-${day}`,1);
  const date = localDue(o.due_local).replace(" · "," a las ");
  const when = o.due_local.slice(0,10)===tomorrow ? `para mañana, ${date}` : `para el ${date}`;
  const order = `tu pedido ${o.folio} de Nancy Couture`;
  const messageLink = (label, message) =>
    `<a class="btn outline" href="https://wa.me/52${o.phone}?text=${encodeURIComponent(`Hola, ${o.name}. ${message}`)}"
      target="_blank" rel="noopener noreferrer">${label}</a>`;

  return slot("WhatsApp", `<div class="stack">
    ${o.state==="ready" ? messageLink("Pedido listo",`Ya puedes recoger ${order}. La entrega está programada para el ${date}.`) : ""}
    ${messageLink("Recordar entrega",`Te recordamos que la entrega de ${order} está programada ${when}.`)}
    ${o.balance_minor>0 ? messageLink("Recordar saldo",`El saldo de ${order} es de ${money(o.balance_minor)} MXN. La entrega está programada para el ${date}.`) : ""}
    <small>WhatsApp abre el mensaje para que lo revises y lo envíes.</small>
    ${o.messages?.length ? `<strong>Avisos enviados</strong>${o.messages.map(m=>`<small>${esc(m.label)} · ${esc(stamp(m.sent_at,s.session.timezone,{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}))} · ${esc(m.actor)}</small>`).join("")}` : ""}</div>`);
}

// Encuesta a clientas nuevas (mismas claves que operativo_surveys.py).
const SURVEY = [
  ["channel","¿Cómo nos conociste?",[["facebook","Facebook"],["instagram","Instagram"],["google","Google o Maps"],
    ["referral","Recomendación"],["walk_in","Pasaba por aquí"],["other","Otro"]]],
  ["reason","¿Qué te hizo elegirnos?",[["proximity","Cercanía"],["price","Precio"],["quality","Calidad"],
    ["speed","Rapidez"],["other","Otro"]]],
  ["promotions","¿Te gustaría recibir promociones por WhatsApp?",[["yes","Sí"],["no","No"]]],
];
const surveyCard = o => `<div class="card stack" id="survey"><strong>Encuesta rápida · clienta nueva</strong>
  <small>Pregúntale a la clienta estas tres cosas. Si no quiere contestar, elige «Prefiere no contestar».</small>
  ${form("survey",hidden("order_id",o.id)+SURVEY.map(([name,question,options])=>
    `<fieldset class="unboxed"><legend>${esc(question)}</legend>${options.map(([value,label])=>
      `<label class="choice"><input type="radio" name="${name}" value="${value}" required>${esc(label)}</label>`).join("")}</fieldset>`).join("")+
    submit("Guardar respuestas","check","soft"))}
  ${form("survey-decline",hidden("order_id",o.id)+submit("Prefiere no contestar","","outline"))}</div>`;

export function detail(s) {
  const o=s.data, done=o.units.filter(u=>u.completed_at).length;
  const closed=o.state==="cancelled" || o.state==="delivered", review=["review","ready","delivered"].includes(o.state);
  const quantities=o.garments.map(g=>g.label).join(", ");
  const places=mappedLocations(o);
  const showPayment=o.total_minor!==undefined;
  const canWork=can(s,"services.complete") && !closed;
  return head("Detalle del pedido","",path("pedidos")) + `<div class="card"><small>${esc(o.folio)}</small><h2>${esc(o.name)}</h2>
    ${o.phone ? `<div class="row">${ic("phone")} ${esc(o.phone)}</div>` : ""}<hr>
    ${pair("<small>Recepción</small>",stamp(o.created_at,s.session.timezone,{dateStyle:"short"}))}
    ${pair("<small>Entrega</small>",localDue(o.due_local))}
    ${pair("<small>Prendas</small>",`${o.garments.length} · ${esc(quantities)}`)}
    ${pair("<small>Producción</small>",status(o))}</div>
    ${o.survey_due ? surveyCard(o) : ""}
    ${o.state==="ironing" ? "<small>Planchado</small>" : ""}
    ${o.state==="pending" && can(s,"orders.change") ? form("stage",hidden("state","work")+submit("Empezar costura","scissors")) : ""}
    ${!demo && !closed && can(s,"clients.search") ? whatsappTemplates(s,o) : ""}
    ${o.notes ? `<small>${esc(o.notes)}</small>` : ""}
    ${pair("<strong>Avance del trabajo</strong>",`<small>${done+(review?1:0)}/${o.units.length+1}</small>`)}
    ${bar((done+(review?1:0))/(o.units.length+1)*100)}
    ${o.units.map(unit=>`<label class="card"><span class="choice"><input type="checkbox" data-unit="${unit.id}" ${unit.completed_at?"checked":""}
     ${canWork && (!unit.completed_at || can(s,"orders.change")) ? "" : "disabled"}>
     ${esc(unit.description)}${unit.garment ? " — " + esc(unit.garment) : ""}</span>
     ${unit.notes ? `<small>${esc(unit.notes)}</small>` : ""}${unit.worker ? `<small>Asignado a ${esc(unit.worker)}</small>`:""}</label>`).join("")}
    <label class="card"><span class="choice"><input type="checkbox" data-quality ${review?"checked":""} ${review||closed||done!==o.units.length||!can(s,"orders.change")?"disabled":""}>Revisión de calidad</span></label>
    <div class="card soft"><div class="row">${ic("warehouse")}<small>Ubicación actual</small></div><h2>${o.state==="delivered"?"Salida registrada":places.map(esc).join(" · ")}</h2></div>
    ${showPayment ? `<div class="card">${pair("Total",money(o.total_minor))}${pair("Pagado",money(o.paid_minor))}<hr>${pair("Saldo pendiente",`<strong>${money(o.balance_minor)}</strong>`)}</div>` : ""}
    ${o.state==="review" && can(s,"locations.move") ? slot("Marcar listo",form("ready",
      `<label class="labelgroup">Ubicación física<select name="location_id">${locationOptions(s.config,null,"Mantener ubicación(es)")}</select></label>
       <label class="choice"><input name="confirm_location" type="checkbox" required>Confirmo la ubicación física de las prendas</label>${submit("Marcar listo","check")}`)) : ""}
    ${can(s,"deliveries.confirm") || can(s,"payments.create") ? link("Entrega y cobro",path(`entregas/${o.id}`),"box","outline") : ""}
    ${can(s,"tickets.issue") && o.state!=="cancelled" ? action("Ver ticket","ticket","qr","outline") : ""}${closed ? "" : detailActions(s)}`;
}

function detailActions(s) {
  const o=s.data;
  const assign=can(s,"services.assign") ? o.units.map(u=>form("assign",hidden("unit_id",u.id)+
    `<strong>${esc(u.description)}</strong><label class="labelgroup">Responsable<select name="user_id"><option value="">Sin asignar</option>
    ${s.config.workers.map(p=>`<option value="${p.id}" ${u.assigned_to===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
    <label class="labelgroup">Prenda<select name="garment_id"><option value="">Sin asignar</option>
    ${o.garments.map(g=>`<option value="${g.id}" ${u.garment_id===g.id?"selected":""}>${esc(g.label)}</option>`).join("")}</select></label>
    ${submit("Guardar asignación","","outline")}`)).join(""):"";
  return (can(s,"orders.change") ? slot("Estado, custodia y asignaciones",
      form("stage", `<label class="labelgroup">Estado de trabajo<select name="state"><option value="work">En costura</option>
      <option value="ironing" ${o.state==="ironing"?"selected":""}>Planchado</option></select></label>${submit("Actualizar estado","","outline")}`) +
      (can(s,"locations.move") ? form("move",`<label class="labelgroup">Prenda<select name="garment_id"><option value="">Todas las prendas</option>
         ${o.garments.map(g=>`<option value="${g.id}">${esc(g.label)}</option>`).join("")}</select></label>
         <label class="labelgroup">Nueva ubicación<select required name="location_id">${locationOptions(s.config,null,"Elegir ubicación")}</select></label>${submit("Registrar movimiento","warehouse","outline")}`) : "") + assign +
      (o.movements?.length ? `<div class="stack">${o.movements.map(m=>`<small>${esc(m.garment)} · ${esc(m.previous??"Recepción")} → ${esc(m.destination??(m.event==="deliver"?"Entrega":"Sin asignar"))} · ${esc(m.actor)}</small>`).join("")}</div>` : "")) : "") +
    (can(s,"orders.schedule") ? slot("Reprogramar entrega",form("schedule",field("Fecha y hora","due_local",o.due_local,"type=datetime-local required")+
      field("Motivo","reason","","required maxlength=300")+`<label class="choice"><input name="exception" type="checkbox">Autorizar fuera de horario</label>`+
      submit("Guardar nueva fecha","calendar","outline"))) : "") +
    (can(s,"orders.cancel") ? slot("Cancelar pedido",form("cancel",field("Motivo","reason","","required maxlength=300")+submit("Confirmar cancelación","","outline"))) : "");
}

export function scan(s) {
  return head("Escanear pedido") +
    `<div class="scan-frame"><video playsinline muted id="camera-video" hidden></video>
      <svg class="scan-mask" viewBox="0 0 310 310" aria-hidden="true"><path stroke-width="3.5" d="M38 68V38H68 M242 38H272V68 M38 242V272H68 M242 272H272V242"/><path stroke-width="1.5" d="M40 155H270"/></svg>
      ${action("Activar cámara","camera","scan","soft")}</div>
    <div class="centerstack"><strong>Coloca el QR dentro del recuadro</strong><small>Código del ticket de Nancy Couture</small></div>
    <div class="row center scan-actions"><div class="centerstack"><button type="button" class="round" id="torch-control" data-do="torch" aria-label="Linterna" disabled>${ic("flash")}</button><small>Linterna</small></div>
      <div class="centerstack"><button type="button" class="round" data-do="gallery" aria-label="Galería">${ic("image")}</button><small>Galería</small></div></div>
    <input type="file" accept="image/*" id="qr-image" hidden><hr>${link("Buscar pedido manualmente",path("pedidos"),"search","outline")}`;
}

export function delivery(s) {
  const o=s.data, remaining=o.balance_minor, closed=o.state==="delivered", cancelled=o.state==="cancelled";
  const locations=mappedLocations(o).map(esc).join(" · ");
  const payment=remaining>0 && can(s,"payments.create") && !cancelled;
  const canDeliver=can(s,"deliveries.confirm") && !closed && !cancelled;
  const eligible=o.state==="ready" && remaining===0;
  return `<div class="centerstack delivery-header">${ic(closed?"box":"check","xl green")}<h2>${closed?"Pedido entregado":"Pedido encontrado"}</h2><small>${esc(o.folio)}</small></div>
    <h2>${esc(o.name)}</h2><div>${o.garments.length} prendas · ${esc([...new Set(o.units.map(u=>u.description))].join(" · "))}</div>
    <div class="card soft centerstack location-card">${ic("warehouse","xl")}<small>UBICACIÓN</small><div class="kpi">${closed?"Salida registrada":locations}</div>${status(o)}</div>
    ${remaining!==undefined ? `<div class="card">${pair("Total del pedido",money(o.total_minor))}${pair("Total pagado",money(o.paid_minor))}<hr>
      <small>PENDIENTE DE COBRAR</small><div class="kpi big ${remaining?"red":"green"}">${money(remaining)}</div></div>`:""}
    ${payment ? form("payment",`<fieldset class="unboxed"><legend>Método de liquidación</legend>${methodRadios()}</fieldset>
      ${submit("Registrar cobro de "+money(remaining),"","soft")}`) : ""}
    ${canDeliver ? action("Confirmar entrega","confirm-delivery","box","dark",eligible?"":"disabled") : ""}
    ${canDeliver&&!eligible ? "<small>Liquida el saldo y confirma que las prendas estén listas antes de entregar.</small>" : ""}
    ${payment ? slot("Registrar otro importe",form("partial",field("Importe","amount","","inputmode=decimal required")+methodRadios()+
        field("Referencia","reference","","maxlength=120")+submit("Registrar cobro","","soft"))) : ""}
    ${canDeliver&&!eligible&&can(s,"deliveries.override") ? slot("Autorizar excepción",form("delivery-override",field("Motivo","reason","","required maxlength=300")+submit("Autorizar entrega","","outline"))) : ""}
    ${can(s,"tickets.issue") && o.payments?.some(p=>!p.reversed_at) && !cancelled ? action("Comprobante de cobro","payment-ticket","qr","outline") : ""}
    ${can(s,"payments.reverse") && o.payments?.some(p=>!p.reversed_at) ? slot("Revertir un cobro",form("reverse",`<label class="labelgroup">Cobro<select name="payment_id">${o.payments.filter(p=>!p.reversed_at).map(p=>`<option value="${p.id}">${money(p.amount_minor)} · ${esc(p.method==="cash"?"Efectivo":"Transferencia")}</option>`).join("")}</select></label>
        ${field("Motivo","reason","","required maxlength=300")}${submit("Registrar reversión","","outline")}`)):""}
    ${link("Detalle del pedido",path(`pedidos/${o.id}`),"","ghost")}`;
}

export function agenda(s) {
  const start=s.week, day=s.selectedDay, today=s.data.filter(o=>o.due_local.startsWith(day));
  return head("Agenda de entregas") + `<div class="row between"><button class="iconbutton" aria-label="Semana anterior" data-do="week" data-id="-7">${ic("back")}</button>
    <h3 class="center">${fmt(day,{month:"long",year:"numeric"})}</h3><button class="iconbutton" aria-label="Semana siguiente" data-do="week" data-id="7">${ic("chevron")}</button></div>
    <div class="week">${["L","M","M","J","V","S","D"].map((letter,i)=>{const target=calendarDay(start,i);
      return `<button class="day ${day===target?"active":""}" data-do="agenda-day" data-day="${target}" aria-pressed="${day===target}"><small>${letter}</small><strong>${Number(target.slice(8))}</strong><i class="dot ${s.data.some(o=>o.due_local.startsWith(target))?"":"none"}"></i></button>`;
    }).join("")}</div><hr>
    ${pair(`<h3>${fmt(day,{weekday:"long",day:"numeric"})}</h3>`,`<small>${today.length} entregas</small>`)}
    ${today.map(o=>`<div class="row agenda-row"><span class="gold">${o.due_local.slice(11,16)}</span><a class="card grow order-link" href="${path(`pedidos/${o.id}`)}" data-page><strong>${esc(o.name)}</strong><span>${esc(o.summary)}</span>${status(o)}</a></div>`).join("") || empty("Sin entregas programadas","calendar")}`;
}

const movementLabels={order:"Pedido", complete:"Pago completo", advance:"Anticipo", partial:"Pago parcial", settlement:"Liquidación", reversal:"Reversión"};

export function cashPanel(s,c) {
  const admin=s.session.user.role==="admin";
  const labels={new:"Enviar corte",mismatch:"Corte no coincide",review:"Pendiente de autorización",locked:"Pendiente de administración",approved:"Corte autorizado"};
  const history=c.history??[], last=history[history.length-1];
  const expenseFields=(c.expenses??[]).concat([{concept:"",amount_minor:0}]).map((g,i)=>
    field("Concepto","expense_"+i,g.concept,"maxlength=150")+field("Monto","amount_"+i,g.amount_minor?(g.amount_minor/100).toFixed(2):"","inputmode=decimal")).join("");
  const entry=form("close-cash",field("Efectivo contado","counted",c.counted_minor===undefined?"":(c.counted_minor/100).toFixed(2),"inputmode=decimal required")+
    '<strong>Gastos del día</strong><div id="cash-expenses">'+expenseFields+'</div>'+action("Añadir gasto","cash-add-expense","plus","outline")+
    field("Observaciones","notes",c.notes??"","maxlength=500")+submit(c.status==="new"?"Enviar corte":"Enviar nuevamente","calc","soft"));
  const privateView=admin?form("cash-configure",field("Fondo inicial","opening",(c.opening_minor/100).toFixed(2),"inputmode=decimal required")+
    field("Retiros","withdrawals",(c.withdrawals_minor/100).toFixed(2),"inputmode=decimal required")+submit("Guardar fondo y retiros","","soft"))+
    pair("Efectivo esperado",money(c.expected_minor))+
    (c.late_cash_minor?pair('<span class="red">Efectivo después del corte</span>','<strong class="red">'+money(c.late_cash_minor)+'</strong>')+
      '<small class="red">No está en el corte autorizado. Tómalo en cuenta en el fondo inicial o los retiros del siguiente día.</small>':"")+
    (last?pair("Diferencia actual",money(last.counted_minor-c.expected_minor)):"")+
    history.map(a=>'<div class="card"><strong>Intento '+a.id+' · '+esc(a.actor)+'</strong><small>'+esc(a.sent_at)+'</small>'+
    pair("Contado",money(a.counted_minor))+pair("Diferencia al enviar",money(a.difference_minor))+
    a.expenses.map(g=>pair(esc(g.concept),money(g.amount_minor))).join("")+'<small>'+esc(a.notes)+'</small></div>').join("")+
    (last&&c.status!=="approved"?form("cash-approve",hidden("attempt_id",last.id)+hidden("expected_minor",c.expected_minor)+
      field("Motivo de autorización excepcional","reason","","maxlength=500")+submit("Autorizar corte","check","dark")):""):"";
  return '<div class="card cash-details"><h3>Corte diario de caja</h3><strong>'+labels[c.status]+'</strong>'+
    (c.status==="mismatch"?'<small>Revisa el efectivo y añade los gastos del día.</small>':"")+
    (["new","mismatch"].includes(c.status)&&can(s,"cash.close")?entry:"")+privateView+'</div>';
}

export function sales(s) {
  const d=s.data;
  if(d.blind) return head("Corte de caja")+dateField(d.day)+(d.cash?cashPanel(s,d.cash):empty("Sin permiso para cortes"));
  const initial = new Map(d.movements.filter(m=>m.kind==="advance"||m.kind==="complete").map(m=>[m.order_id,m]));
  const folded = new Set(d.movements.filter(m=>m.kind==="order" && initial.get(m.order_id)?.occurred_at===m.occurred_at).map(m=>m.order_id));
  const movements = d.movements.filter(m=>!(folded.has(m.order_id) && initial.get(m.order_id)===m)).map(m=>
    m.kind==="order" && folded.has(m.order_id) ? {...initial.get(m.order_id),total_minor:m.total_minor,combined:true} : m);
  return head("Ventas del día") + `<div class="row between"><small>${fmt(d.day,{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</small>${dateField(d.day)}</div>
    ${link("Reportes por periodo",path("ventas/reportes")+"?date="+d.day,"wallet","outline")}
    ${link("Saldos pendientes",path("ventas/saldos"),"wallet","outline")}
    <div class="card dark sales-total"><small class="gold">VENTAS REGISTRADAS</small><div class="kpi big">${money(d.contracted_minor)}</div><small>${d.new_orders} nuevos pedidos</small>
    <hr>${pair("Dinero recibido",`<strong>${money(d.received_minor)}</strong>`)}${pair("Saldo de pedidos nuevos",`<strong>${money(d.new_balance_minor)}</strong>`)}</div>
    <div class="grid2"><div class="card">${ic("cash")}<small>Efectivo</small><h2>${money(d.cash_minor)}</h2></div>
      <div class="card">${ic("bank")}<small>Transferencias</small><h2>${money(d.transfer_minor)}</h2></div></div>
    <strong>Movimientos registrados</strong>
    ${movements.map(m=>`<a class="card order-link" href="${path(`pedidos/${m.order_id}`)}" data-page>
      ${pair(`<small>${clock(m.occurred_at,s.session.timezone)} · ${esc(m.folio)}</small>`,`<small>${esc(movementLabels[m.kind])}</small>`)}
      ${pair(`<strong>${esc(m.name)}</strong>`,`<strong>${money(m.total_minor ?? m.amount_minor)}</strong>`)}
      <small>${m.combined ? "Cobrado: "+money(m.amount_minor) : m.method==="cash"?"Efectivo":m.method==="transfer"?"Transferencia":esc(m.source)}</small></a>`).join("")||empty("Sin movimientos registrados")}
    <div id="cash-panel">${cashPanel(s,d.cash)}</div>
    ${can(s,"services.complete")?link("Servicios realizados",path("servicios"),"scissors","outline"):""}
    <small class="center">Actualizado a las ${clock(d.updated_at,s.session.timezone)}</small>`;
}

export function salesReports(s) {
  const d=s.data, custom=d.period==="custom";
  const dates={day:"2-digit",month:"2-digit",year:"numeric"};
  const range=d.from===d.to?fmt(d.from,dates):`${fmt(d.from,dates)} al ${fmt(d.to,dates)}`;
  const expenseDate=s.session.day>=d.from && s.session.day<=d.to?s.session.day:d.to;
  const periods=[['day','Día'],['week','Semana'],['month','Mes'],['custom','Fechas a elegir']];
  const download=new URLSearchParams(custom?{period:d.period,from:d.from,to:d.to}:{period:d.period,date:d.date ?? d.from});
  const peakSales=Math.max(1,...d.days.map(row=>row.contracted_minor));
  const peakOrders=Math.max(1,...d.days.map(row=>row.new_orders));
  return head("Reportes de ventas","wallet",path("ventas")) + form("filter-sales",`
    <div class="labelgroup"><label for="sales-period">Periodo</label><select id="sales-period" name="period">${periods.map(([value,label])=>
      `<option value="${value}" ${value===d.period?"selected":""}>${label}</option>`).join("")}</select></div>
    <fieldset class="unboxed" data-report-period="anchor" ${custom?"hidden disabled":""}>
      ${field("Fecha de referencia","date",d.date ?? d.to,"type=date required")}
    </fieldset>
    <fieldset class="unboxed" data-report-period="custom" ${custom?"":"hidden disabled"}>
      <div class="grid2">${field("Desde","from",d.from,"type=date required")}${field("Hasta","to",d.to,"type=date required")}</div>
    </fieldset>
    ${submit("Aplicar filtros","search","outline")}`) + `
    <p>${range}</p>
    <div class="grid2 report-totals">
      ${kpi(money(d.contracted_minor),`Ventas contratadas · ${d.new_orders} ${d.new_orders===1?"pedido":"pedidos"}`)}${kpi(money(d.received_minor),"Cobrado del periodo")}
      ${kpi(money(d.expense_minor),"Gastos del periodo")}${kpi(money(d.profit_minor),"Ganancia del periodo",d.profit_minor<0?"red":"")}
    </div>
    <small>La ganancia es lo cobrado menos los gastos del periodo; lo vendido sin cobrar sigue como cuenta por cobrar. Gastos: ${money(d.cash_expense_minor)} pagados con la caja (cortes autorizados) y ${money(d.book_expense_minor)} del libro de egresos.</small>
    ${can(s,"expenses.manage") ? `<details class="card" id="expense-entry"><summary><strong>Registrar gasto</strong></summary>
      ${form("register-expense",`<small>Lo pagado con el efectivo de la caja se anota en el corte del día, no aquí.</small>`+
        choice("Categoría","category",d.expense_categories)+choice("Forma de pago","method",d.expense_methods)+
        field("Concepto","concept","","maxlength=150")+
        field("Fecha del gasto","date",expenseDate,"type=date required")+
        field("Monto (MXN)","amount","","inputmode=decimal required")+submit("Guardar gasto","wallet","soft"))}
    </details>` : ""}
    <a class="btn outline" href="${apiBase}sales/period.xlsx?${esc(download)}" download>Descargar Excel</a>
    ${d.days.length ? `<table class="period-report card">
      <caption>Ventas y pedidos por día</caption>
      <thead><tr><th scope="col">Fecha</th><th scope="col">Ventas</th><th scope="col">Pedidos</th></tr></thead>
      <tbody>${d.days.map(row=>`<tr>
        <th scope="row"><time datetime="${esc(row.day)}">${fmt(row.day,dates)}</time></th>
        <td>${money(row.contracted_minor)}${bar(row.contracted_minor/peakSales*100)}</td>
        <td>${esc(row.new_orders)}${bar(row.new_orders/peakOrders*100)}</td>
      </tr>`).join("")}</tbody>
    </table>` : empty("Sin ventas en este periodo")}
    <section class="stack expense-groups" aria-labelledby="expense-groups-title">
      <h3 id="expense-groups-title">Gastos por categoría</h3>
      ${d.expenses.map(group=>slot(`${esc(group.category)} · ${money(group.amount_minor)}`,`<div class="stack">
        ${group.entries.map(entry=>pair(`<time datetime="${esc(entry.date)}">${fmt(entry.date,dates)}</time> · ${esc(entry.concept||"Sin concepto")} · ${esc(entry.method_label)}`,money(entry.amount_minor))).join("")}
      </div>`)).join("") || "<p>Sin gastos del libro en este periodo.</p>"}
      ${s.session.user.role==="admin" && d.expenses.length ? slot("Anular un gasto",form("reverse-expense",
        `<label class="labelgroup">Gasto<select name="expense_id">${d.expenses.flatMap(group=>group.entries).map(entry=>
          `<option value="${esc(entry.id)}">${fmt(entry.date,dates)} · ${esc(entry.category_label)} · ${esc(entry.concept||"Sin concepto")} · ${money(entry.amount_minor)}</option>`).join("")}</select></label>`+
        field("Motivo","reason","","required maxlength=500")+submit("Anular gasto","","outline"))) : ""}
    </section>`;
}

export function salesBalances(s) {
  const d=s.data, canOpenOrders=can(s,"orders.read");
  return head("Saldos pendientes por cliente","wallet",path("ventas")) +
    kpi(money(d.balance_minor),"Saldo total pendiente") +
    (d.clients.map(c=>slot(`${esc(c.name)} · ${money(c.balance_minor)}`, `<div class="stack">${c.orders.map(o=>{
      const balance=pair(`<strong>${esc(o.folio)}</strong>`,money(o.balance_minor));
      return canOpenOrders ? `<a class="card order-link" href="${path(`pedidos/${o.id}`)}" data-page>${balance}</a>`
        : `<div class="card">${balance}</div>`;
    }).join("")}</div>`)).join("") || empty("Sin saldos pendientes","wallet"));
}

export function services(s) {
  const d=s.data, peak=Math.max(...d.services.map(v=>v.quantity),1);
  return head("Mis trabajos") + `<div class="row between"><small>Producción de ${d.day===s.session.day?"hoy":fmt(d.day,{day:"numeric",month:"short"})}</small>${dateField(d.day)}</div>
    <div class="grid2">${kpi(d.completed,"Terminados","green")}${kpi(d.pending,"Pendientes")}</div><strong>Servicios realizados</strong>
    ${d.services.map(line=>`<div class="card"><div class="row">${ic("scissors")}<span class="grow">${esc(line.description)}</span><strong>${line.quantity}</strong></div>${bar(line.quantity/peak*100)}</div>`).join("") || empty("Sin servicios terminados","scissors")}
    <hr><strong>Actividades recientes</strong>${d.activity.map(u=>`<div class="row">${ic("check","green")}<div class="grow tight"><strong>${esc(u.description)}</strong><small>Completado por ${esc(u.name)}</small></div><small>${clock(u.completed_at,s.session.timezone)}</small></div>`).join("")}
    ${d.value_minor!==undefined?`<small>Valor de producción de unidades terminadas · ${money(d.value_minor)}</small>`:""}
    ${can(s,"reports.read") ? slot("Filtrar por responsable",`<label class="labelgroup">Responsable<select name="worker_filter"><option value="">Todo el equipo</option>
      ${s.config.workers.map(w=>`<option value="${w.id}" ${String(w.id)===s.query.worker?"selected":""}>${esc(w.name)}</option>`).join("")}</select></label>`) : ""}`;
}

export function notices(s) {
  const noticeInfo={late:["alert","red","Pedido atrasado"],today:["calendar","warn","Entrega programada para hoy"],tomorrow:["clock","warn","Entrega pendiente mañana"]};
  const render=n=>{const [icon,color,title]=noticeInfo[n.kind];return `<div class="card"><div class="row">${ic(n.resolved_at?"check":icon,n.resolved_at?"green":color)}
    <strong class="grow ${color}">${title}</strong><small>${clock(n.created_at,s.session.timezone)}</small></div><strong>${esc(n.name)}</strong>
    <span>${esc(n.summary)} · ${localDue(n.due_local)}</span><hr>
    <button type="button" class="btn ghost notice-action" data-do="open-notice" data-id="${n.id}" data-order="${n.order_id}">Consultar pedido${ic("chevron")}</button>
    </div>`;};
  const active=s.data.filter(n=>!n.resolved_at), old=s.data.filter(n=>n.resolved_at);
  return head("Notificaciones","bell") + section("HOY") + (active.map(render).join("")||empty("Sin avisos pendientes","bell")) +
    (old.length?section("ANTERIORES")+old.map(render).join(""):"");
}

export function profile(s) {
  const u=s.session.user;
  const workPermissions=["orders.create","orders.read","services.complete","agenda.read","payments.create","deliveries.confirm"];
  const enabled=workPermissions.filter(key=>can(s,key));
  const preferenceSlot=(title,icon,body)=>`<details class="card profile-option"><summary class="row">${ic(icon)}<span class="grow">${title}</span>${ic("chevron")}</summary>${body}</details>`;
  return `<div class="centerstack profile-avatar"><div class="avatar large">${esc(u.name[0])}</div><h2>${esc(u.name)}</h2><small>${esc(u.roleLabel)}</small></div><hr>
    ${section("MIS FUNCIONES HABILITADAS")}${enabled.map(key=>`<div class="row">${ic("check","green")}<span>${esc(u.permissions[key])}</span></div>`).join("") || "<small>El administrador puede habilitar funciones para tu cuenta.</small>"}<hr>
    ${preferenceSlot("Preferencias de notificaciones","bell",form("preferences",`<label class="choice"><input name="notices" type="checkbox"${plus(u.notices)}>Mostrar avisos internos</label>${submit("Guardar preferencia","","soft")}`))}
    ${demo ? "" : preferenceSlot("Cambiar contraseña","lock",form("password",field("Contraseña actual","current","","required type=password autocomplete=current-password")+
      field("Contraseña nueva","password","","required type=password minlength=12 maxlength=256 autocomplete=new-password")+submit("Cambiar contraseña","lock","soft")))}
    ${preferenceSlot("Ayuda","help",`<p>Busca un pedido por folio si la cámara no está disponible.${demo?"":" Puedes descargar el ticket antes de abrir WhatsApp."}</p>`)}
    ${demo ? "" : `<button type="button" data-do="logout" class="card profile-option"><span class="row">${ic("logout")}<span class="grow">Cerrar sesión</span>${ic("chevron")}</span></button>`}
    ${!demo && can(s,"office.admin") ? `<a class="card order-link" href="/">Abrir NC ADMIN</a>`:""}
    ${can(s,"reports.read") ? menu("wallet","Ventas y clientes","Historial y cobros",path("admin")) : ""}
    ${can(s,"settings.manage") ? settings(s) : ""}
    ${can(s,"users.manage") ? users(s) : ""}
    ${link("Inicio",base,"house","ghost")}<small class="center">Nancy Couture · V1.0</small>`;
}

function settings(s) {
  const location = value => form("config",hidden("group","locations")+hidden("id",value?.id)+
    field("Código","code",value?.code??"","required maxlength=24")+field("Ubicación","label",value?.label??"","required maxlength=120")+
    `<label class="labelgroup">Uso<select name="kind"><option value="pending">Pendientes</option>
      <option value="ready" ${value?.kind==="ready"?"selected":""}>Listos</option>
      <option value="other" ${value?.kind==="other"?"selected":""}>Otro</option></select></label>
      <label class="choice"><input type="checkbox" name="active"${plus(!value||value.active)}>Activa</label>${submit("Guardar ubicación","","soft")}`);
  const catalog = value => form("config",hidden("group","catalog")+hidden("id",value?.id)+
    field("Servicio","name",value?.name??"","required maxlength=160")+
    (can(s,"prices.authorize")?field("Precio sugerido MXN","unit_price",value?.unit_minor==null?"":(value.unit_minor/100).toFixed(2),"inputmode=decimal"):"")+
    `<label class="choice"><input type="checkbox" name="active"${plus(!value||value.active)}>Activo</label>${submit("Guardar servicio","","soft")}`);
  const review = form("review-url",field("Enlace para reseñas de Google","url",s.config.review_url??"",
    'type=url maxlength=300 placeholder="https://g.page/r/..."')+
    "<small>Cópialo en tu Perfil de Empresa de Google → Pedir reseñas. Déjalo vacío para dejar de pedirlas.</small>"+
    submit("Guardar enlace","","soft"));
  return slot("Ubicaciones y servicios",`<div class="stack">
    ${slot("Reseñas de Google",review)}
    ${slot("Agregar ubicación",location())}${s.config.locations.map(v=>slot(esc(v.label),location(v))).join("")}
    ${slot("Agregar servicio",catalog())}${s.config.catalog.map(v=>slot(esc(v.name),catalog(v))).join("")}</div>`);
}

function users(s) {
  const access=s.people;
  const render = u => {
    const overrides=JSON.parse(u?.overrides??"{}");
    return form("user", hidden("id",u?.id) + field("Nombre","name",u?.name??"","required maxlength=100")+
      field("Usuario","username",u?.username??"","required maxlength=40")+
      field(u?"Nueva contraseña (opcional)":"Contraseña inicial","password","",`type=password minlength=12 maxlength=256 autocomplete=new-password ${u?"":"required"}`)+
      `<label class="labelgroup">Rol<select name="role">${Object.entries(access.roles).filter(([key])=>key!=="admin").map(([key,title])=>
          `<option value="${key}" ${(u?.role??"sin_acceso")===key?"selected":""}>${esc(title)}</option>`).join("")}</select></label>
        <label class="choice"><input name="active" type="checkbox"${plus(!u||u.active)}>Cuenta activa</label>
        ${slot("Permisos individuales",Object.entries(access.permissions).map(([key,label])=>`<label class="labelgroup">${esc(label)}
        <select name="perm:${key}"><option value="">Según rol</option><option value="yes" ${overrides[key]===true?"selected":""}>Permitir</option>
        <option value="no" ${overrides[key]===false?"selected":""}>Denegar</option></select></label>`).join(""))}
        ${submit("Guardar usuario","user","soft")}`);
  };
  return slot("Usuarios y permisos",`<div class="stack">${slot("Agregar usuario",render())}${access.users.filter(u=>u.role!=="admin").map(u=>slot(esc(u.name),render(u))).join("")}</div>`);
}

export function admin(s) {
  const d = s.data;
  return head("Ventas y clientes","wallet") + `${demo?"":'<a class="btn ghost" href="/">Volver a NC ADMIN</a>'}
    ${dateField(d.day)}<div class="grid2">${kpi(money(d.contracted_minor),"Ventas contratadas")}${kpi(money(d.received_minor),"Cobros del día")}
      ${kpi(money(d.new_balance_minor),"Saldo de pedidos nuevos")}${kpi(money(d.history.balance_minor),"Cartera por cobrar")}</div>
    ${s.session.user.role==="admin"?link("Finanzas",path("finanzas")+"?date="+d.day,"wallet","outline"):""}
    ${link("Ver movimientos y corte",path("ventas")+"?date="+d.day,"wallet","outline")}
    ${can(s,"sales.read") ? link("Saldos pendientes",path("ventas/saldos"),"wallet","outline") : ""}
    ${link("Ver producción",path("servicios")+"?date="+d.day,"scissors","outline")}
    ${can(s,"reports.read") ? link("Bitácora",path("admin/bitacora"),"clipboard","outline") : ""}
    ${form("admin-search",field("Buscar cliente","client_term",s.query.q??"","maxlength=100 placeholder='Nombre o celular'")+submit("Buscar","search","outline"))}
    ${d.clients.map(c=>action(esc(c.name)+" · "+esc(c.phone),"client-account","user","outline",`data-id="${c.id}"`)).join("")}
    ${d.account ? clientView(s,d.account) : ""}`;
}

export function audit(s) {
  const {entries,more}=s.data;
  const page=Number(s.query.page??1);
  const actionNames={created:"Pedido creado",stage:"Cambio de etapa",paid:"Cobro registrado"};
  const orderLink=can(s,"orders.read");
  return head("Bitácora","clipboard",path("admin")) + (entries.length
    ? `<section class="stack" aria-label="Acciones registradas">${entries.map(entry=>{
      const folio=esc(entry.folio);
      const stage=entry.state && ({ironing:"Planchado",review:"Revisión"}[entry.state] ?? statusText({state:entry.state}));
      return `<article class="card"><h3>${esc(actionNames[entry.action]??entry.action)}</h3>
        <small>Por ${esc(entry.actor)}</small>
        <time datetime="${esc(entry.occurred_at)}">${stamp(entry.occurred_at,s.session.timezone,{dateStyle:"short",timeStyle:"short"})}</time>
        ${orderLink ? `<a href="${path(`pedidos/${esc(entry.order_id)}`)}" data-page>${folio}</a>` : `<span>${folio}</span>`}
        ${stage ? `<small>${esc(stage)}</small>` : ""}</article>`;
    }).join("")}</section>` : empty("Sin acciones registradas","clipboard")) +
    (page>1 || more ? `<nav class="row actions" aria-label="Paginación de bitácora">
      ${page>1 ? link("Anterior",path("admin/bitacora")+"?page="+(page-1),"","outline") : ""}
      ${more ? link("Siguiente",path("admin/bitacora")+"?page="+(page+1),"","outline") : ""}</nav>` : "");
}

function clientView(s,c) {
  return `<div class="card"><h3>${esc(c.name)}</h3><small>${esc(c.phone)}</small>
    ${c.orders.map(o=>`<a class="order-link card" href="${path(`pedidos/${o.id}`)}" data-page>${pair(`<strong>${esc(o.folio)}</strong>`,status(o))}
      <small>Total ${money(o.total_minor)} · pagado ${money(o.paid_minor)} · saldo ${money(o.balance_minor)}</small></a>`).join("")}
    ${can(s,"clients.update") ? slot("Editar cliente",form("edit-client",hidden("id",c.id)+hidden("updated_at",c.updated_at)+
      field("Nombre","name",c.name,"required maxlength=120")+field("Celular","phone",c.phone,"required maxlength=35 inputmode=tel")+
      submit("Guardar ficha","","soft"))) : ""}</div>`;
}

export function ticket(t, s) {
  return head("Nota de servicio","",path(`pedidos/${t.order_id}`)) + `<div class="ticket" id="ticket">
    <div class="centerstack">${ic("scissors","lg")}<h1>Nancy Couture</h1><small>D E S D E  1 9 9 6</small>
    <strong>${demo?"DEMO · ":""}${t.kind==="payment"?"COMPROBANTE DE COBRO":"NOTA DE SERVICIO"}</strong><small>Folio ${esc(t.folio)} · V${t.version}</small></div><hr>
    <p><strong>Cliente:</strong> ${esc(t.name)}</p><p><strong>Celular:</strong> ${esc(t.phone)}</p>
    <p><strong>Recepción:</strong> ${stamp(t.received_at,s.session.timezone,{dateStyle:"short"})} · ${t.garments} prendas</p><hr>
    <table><thead><tr><th>Cant.</th><th>Servicio</th><th>P.U.</th><th>Total</th></tr></thead>
      <tbody>${t.items.map(l=>`<tr><td>${l.quantity}</td><td>${esc(l.description)}${l.notes ? `<br><small>${esc(l.notes)}</small>` : ""}</td><td>${money(l.unit_minor)}</td><td>${money(l.quantity*l.unit_minor)}</td></tr>`).join("")}</tbody></table><hr>
    ${pair("Total",`<strong>${money(t.total_minor)}</strong>`)}${pair("Pagado",money(t.paid_minor))}
    ${t.payments.length ? `<small>${t.payments.map(p=>`${p.method==="cash"?"Efectivo":"Transferencia"} ${money(p.amount_minor)}`).join(" · ")}</small>`:""}
    ${pair("Saldo pendiente",`<strong>${money(t.balance_minor)}</strong>`)}
    <div class="card soft centerstack"><small>FECHA DE ENTREGA</small><h3>${esc(t.due_local.slice(0,10))}</h3><strong>${esc(t.due_local.slice(11,16))}</strong></div>
    <div class="qr-placeholder"><canvas id="ticket-qr" aria-label="QR del pedido"></canvas></div>
    <div class="centerstack"><small>Presenta tu código al recoger tus prendas.</small><em>La garantía es que el cliente salga satisfecho.</em><small>Comprobante no fiscal</small></div></div>
    ${action("Descargar ticket","download-ticket","image","soft")}${demo?"":action("Compartir por WhatsApp","share-ticket","","outline")}
    ${s.data?.id===t.order_id && s.data.garments?.length ? slot("Etiqueta interna por prenda",`<form data-label class="stack">
      <label class="labelgroup">Prenda<select name="number">${s.data.garments.map((g,i)=>`<option value="${i+1}">${i+1}. ${esc(g.label)}</option>`).join("")}</select></label>
      <label class="labelgroup">Foto opcional de la prenda<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
      <small>La foto solo queda en la etiqueta descargada. El QR abre el pedido completo. Para descargar usa el navegador.</small>
      <button type="submit" class="btn outline">Descargar etiqueta</button></form>`):""}
    ${s.data?.id===t.order_id && s.data.survey_due ? surveyCard(s.data) : ""}
    ${link("Volver al inicio",base,"house","ghost")}`;
}

function executiveSummary(d) {
  const m=d.indicators, max=Math.max(1,...d.days.map(v=>Math.max(v.sales_minor,v.received_minor,0)));
  const bars=d.days.map((v,i)=>{
    const x=4+i*92/d.days.length, w=40/d.days.length;
    const sales=Math.max(0,v.sales_minor)/max*72, receipts=Math.max(0,v.received_minor)/max*72;
    return '<rect x="'+x+'" y="'+(80-sales)+'" width="'+w+'" height="'+sales+'" fill="var(--espresso)"/><rect x="'+(x+w)+'" y="'+(80-receipts)+'" width="'+w+'" height="'+receipts+'" fill="var(--gold)"/>';
  }).join("");
  const goal=d.budget?.configured?d.budget.sales_minor:null;
  return '<div class="card dark"><small>RESUMEN EJECUTIVO · FLUJO PARCIAL</small><div class="kpi big">'+money(d.net_recorded_minor)+'</div><small>No representa utilidad ni saldo bancario.</small></div>'+
    '<div class="grid2">'+kpi(money(d.sales_minor),"Ventas contratadas")+kpi(money(d.received_minor),"Cobros netos")+kpi(money(m.recorded_expenses_minor),"Gastos registrados")+kpi(money(d.balance_minor),"Cartera actual")+'</div>'+
    '<div class="card"><h3>Meta mensual de ventas</h3>'+(goal>0?pair(money(d.sales_minor),money(goal))+'<progress max="100" value="'+Math.min(100,Math.max(0,d.sales_minor/goal*100))+'" aria-label="Cumplimiento de meta"></progress><small>'+Math.round(d.sales_minor/goal*100)+'% de la meta mensual</small>':empty("Sin meta comparable configurada"))+'</div>'+
    '<div class="card"><h3>Actividad diaria</h3><svg viewBox="0 0 100 84" width="100%" height="130" role="img" aria-label="Ventas y cobros por día; los importes negativos se consultan en el detalle"><line x1="0" y1="80" x2="100" y2="80" stroke="var(--gold)"/>'+bars+'</svg><small>■ Ventas · <span class="gold">■ Cobros positivos</span> · '+esc(d.days[0].day)+' a '+esc(d.days[d.days.length-1].day)+'</small><small>Las reversiones netas negativas se conservan en el detalle diario.</small></div>'+
    '<div class="card"><h3>Servicios con mayor demanda</h3>'+(d.services_breakdown.slice(0,5).map(v=>pair(esc(v.description)+' · '+v.quantity+' unid.',money(v.sales_minor))).join("")||empty("Sin servicios registrados"))+'</div>'+
    '<div class="card"><h3>Atención administrativa</h3>'+pair("Cortes por revisar",m.pending_cuts)+pair("Gastos por validar",money(d.pending_expenses_minor))+'<small>Los días sin corte pueden incluir días de descanso.</small></div>';
}

function businessHealth(g) {
  const c=g.collection, l=g.loyalty, p=g.punctuality, none="Sin datos aún";
  const plural=(n,one,many)=>n+" "+(n===1?one:many);
  return '<h3>Cómo va el negocio</h3><div class="grid2">'+
    kpi(c.average_days===null?none:plural(c.average_days,"día","días"),"Tiempo promedio de cobro")+
    kpi(l.percent===null?none:l.percent+"%","Clientas que repiten")+
    kpi(p.percent===null?none:p.percent+"%","Pedidos listos a tiempo",p.late?"red":"")+
    kpi(money(c.pending_minor),"Por cobrar de los pedidos del periodo")+'</div>'+
    '<div class="card"><h3>Cobro</h3>'+pair("Pedidos liquidados",c.paid_orders+" de "+c.orders)+pair("Pagaron el mismo día",c.same_day)+
    pair("Siguen con saldo",c.pending_orders)+'<small>Días desde que se recibió el pedido hasta el pago que lo dejó en cero.</small></div>'+
    '<div class="card"><h3>Clientas que regresan</h3>'+pair("Clientas del periodo",l.clients)+pair("Ya van en su 2.º pedido o más",l.repeat)+
    '<small>Una clienta repite si suma dos pedidos o más, contando los de antes del periodo.</small></div>'+
    '<div class="card"><h3>Prometido contra real</h3>'+pair("Quedaron listos",p.finished)+pair("A tiempo",p.on_time)+pair("Tarde",p.late)+
    (p.average_late_hours===null?"":pair("Atraso promedio",plural(p.average_late_hours,"hora","horas")))+pair("Con fecha reprogramada",p.rescheduled)+
    '<small>Compara cuándo el pedido quedó listo con la fecha de entrega vigente. Si la fecha se movió, cuenta la nueva.</small></div>'+
    '<div class="card"><h3>Qué deja más dinero</h3>'+(g.earnings.slice(0,8).map(v=>pair(esc(v.description)+' · '+v.percent+'%',money(v.sales_minor))+
    '<small>'+plural(v.quantity,"unidad","unidades")+' · precio promedio '+money(v.average_minor)+'</small>').join("")||empty("Sin servicios en el periodo"))+
    '<small>Ordenado por ventas. Para saber el margen real falta anotar cuánto cuesta cada servicio (material y tiempo).</small></div>';
}

export function finance(s) {
  const d=s.data, first=d.days[0].day, last=d.days[d.days.length-1].day;
  const labels={new:"Sin corte",review:"En revisión",mismatch:"No coincide",locked:"Intervención",approved:"Autorizado"};
  return head("Finanzas","wallet",path("admin"))+
    form("finance-range",field("Desde","from",first,"type=date required")+field("Hasta","date",last,"type=date required")+submit("Consultar","","soft"))+
    action("Exportar reporte CSV para Excel","finance-export","","outline")+
    executiveSummary(d)+businessHealth(d.management)+
    '<div class="grid2">'+kpi(money(d.sales_minor),"Ventas contratadas")+kpi(money(d.received_minor),"Cobros netos")+
    kpi(money(d.cash_minor),"Efectivo")+kpi(money(d.transfer_minor),"Transferencias")+
    kpi(money(d.confirmed_expenses_minor),"Gastos de cortes autorizados")+kpi(money(d.pending_expenses_minor),"Gastos por validar")+
    kpi(money(d.book_expenses_minor),"Libro de egresos (fuera de caja)")+kpi(money(d.net_recorded_minor),"Flujo parcial registrado")+
    kpi(money(d.withdrawals_minor),"Retiros registrados")+'</div>'+
    '<small>Flujo parcial: cobros menos gastos autorizados de caja y menos el libro de egresos. No es utilidad. Retiros no se consideran gastos automáticamente. Cartera actual: '+money(d.balance_minor)+'</small>'+
    '<h3>Indicadores de actividad</h3><div class="grid2">'+kpi(d.indicators.orders_count,"Pedidos")+kpi(d.indicators.clients_count,"Clientes únicos")+kpi(d.indicators.repeat_clients_count,"Clientes con varios pedidos")+kpi(d.indicators.average_ticket_minor===null?"Sin pedidos":money(d.indicators.average_ticket_minor),"Ticket promedio")+kpi(money(d.indicators.average_daily_sales_minor),"Venta por día calendario")+kpi(money(d.indicators.recorded_expenses_minor),"Gastos registrados")+kpi(d.indicators.active_sales_days+"/"+d.indicators.calendar_days,"Días con pedidos")+kpi(d.indicators.approved_cuts,"Cortes autorizados")+kpi(d.indicators.pending_cuts,"Cortes por revisar")+kpi(d.indicators.days_without_cut,"Días sin corte")+'</div><small>Solo actividad registrada. Incluye días calendario sin actividad; un día sin corte no implica incumplimiento. Los clientes con varios pedidos se cuentan dentro del periodo seleccionado. No representa utilidad.</small>'+
    '<h3>Cómo nos conocieron</h3><small>Pedidos del periodo según lo que contestó cada clienta en la encuesta de su primera visita.</small>'+
    (d.channels.channels.map(c=>'<div class="card">'+pair(esc(c.label),money(c.sales_minor))+'<small>'+c.clients+(c.clients===1?' clienta · ':' clientas · ')+c.orders+(c.orders===1?' pedido':' pedidos')+'</small></div>').join("")||empty("Sin pedidos en el periodo"))+
    (d.channels.reasons.length?'<small>Por qué nos eligen: '+d.channels.reasons.map(r=>esc(r.label)+' '+r.clients).join(" · ")+'. Aceptan promociones por WhatsApp: '+d.channels.promotions_yes+'.</small>':'')+
    (d.budget?'<h3>Presupuesto mensual</h3><small>'+esc(d.budget.month)+' · Real acumulado al '+esc(last)+'. Los gastos pendientes no se incluyen.</small>'+(d.budget.configured?d.budget.lines.map(v=>'<div class="card">'+pair(esc(v.label),money(v.actual_minor))+pair("Presupuesto",money(v.planned_minor))+pair("Real menos presupuesto",money(v.variance_minor))+'<small>Avance: '+(v.planned_minor?Math.round(v.actual_minor/v.planned_minor*100)+"%":"Sin base de comparación")+'</small></div>').join(""):empty("Sin presupuesto registrado"))+slot("Editar presupuesto",form("finance-budget",hidden("month",d.budget.month)+hidden("version",d.budget.version)+field("Meta de ventas","budget_sales",((d.budget.sales_minor??0)/100).toFixed(2),"inputmode=decimal required")+field("Gastos de caja","budget_cash",((d.budget.cash_expenses_minor??0)/100).toFixed(2),"inputmode=decimal required")+Object.entries(d.expense_categories).map(([k,v])=>field(v+" (libro de egresos)","budget_"+k,((d.budget.book_categories?.[k]??0)/100).toFixed(2),"inputmode=decimal required")).join("")+submit("Guardar presupuesto","","soft"))):'<small>Para consultar el presupuesto, selecciona desde el día 1 hasta una fecha del mismo mes.</small>')+
    '<h3>Libro de egresos</h3>'+(d.book_expenses.map(g=>'<div class="card">'+pair(esc(g.category_label)+' · '+esc(g.concept||"Sin concepto"),money(g.amount_minor))+
    '<small>'+esc(g.date)+' · '+esc(g.method_label)+(g.reversed?' · Anulado: '+esc(g.reverse_reason):'')+'</small></div>').join("")||empty("Sin egresos fuera de caja"))+
    '<h3>Gastos autorizados por concepto</h3>'+
    (d.concepts.map(g=>'<div class="card">'+pair(esc(g.concept),money(g.amount_minor))+'<small>'+g.count+' registros</small></div>').join("")||empty("Sin gastos desglosados autorizados"))+
    '<h3>Resumen diario</h3>'+d.days.slice().reverse().map(v=>'<div class="card">'+pair(esc(v.day),esc(labels[v.status]))+
    pair("Ventas",money(v.sales_minor))+pair("Cobros",money(v.received_minor))+pair("Gastos autorizados",v.expense_detail_available?money(v.confirmed_expenses_minor):"Sin detalle confirmado")+
    pair("Diferencia de corte",v.difference_minor===null?"Pendiente":money(v.difference_minor))+
    (v.late_cash_minor?pair('<span class="red">Efectivo después del corte</span>','<strong class="red">'+money(v.late_cash_minor)+'</strong>'):"")+
    link("Ver corte",path("ventas")+"?date="+v.day,"calc","outline")+'</div>').join("");
}
