import { paths } from "./icons.js";

export const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[ch]));
export const money = value => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format((value ?? 0) / 100);
export const ic = (name, cls = "") => `<svg aria-hidden="true" class="icon ${cls}" viewBox="0 0 24 24">${paths[name] || paths.clipboard}</svg>`;
export const field = (label, name, value = "", attrs = "") =>
  `<label class="labelgroup">${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
export const pair = (a, b) => `<div class="row between"><span>${a}</span><span>${b}</span></div>`;
export const brand = (sub = "D E S D E  1 9 9 6") => `<div class="brand"><h1>Nancy Couture</h1><small>${sub}</small></div><hr>`;
const base = "/operativo";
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
const nameState = {pending:"Pendiente", work:"En proceso", ironing:"Planchado", review:"Revisión", ready:"Listo", delivered:"Entregado", cancelled:"Cancelado"};
const tone = value => value === "ready" || value === "delivered" ? "green" : "warn";
const statusText = o => o.late ? "Atrasado" : nameState[o.state] || o.state;
const status = o => `<span class="status ${o.late ? "red" : tone(o.state)}">${esc(statusText(o))}</span>`;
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
const hidden = (name, value) => `<input name="${name}" type="hidden" value="${esc(value)}">`;
export const can = (s, permission) => Boolean(s.session?.user?.permissions[permission]);

export function auth(session) {
  const setup = session.setup;
  return brand("NC OPERATIVO · DESDE 1996") + `<div class="card"><h2>${setup ? "Crear cuenta administradora" : "Iniciar sesión"}</h2>${form(setup ? "setup" : "login",
    (setup ? field("Nombre", "name", "", "required autocomplete=name maxlength=100") : "") +
    field("Usuario", "username", "", "required autocomplete=username maxlength=40") +
    field("Contraseña", "password", "", `required type=password maxlength=256 autocomplete=${setup ? "new-password minlength=12" : "current-password"}`) +
    submit(setup ? "Crear cuenta e iniciar sesión" : "Entrar", "lock"))}</div>`;
}

export function home(s) {
  const user = s.session.user;
  const data = s.data.metrics;
  const nav = [["house","Inicio",base,true],["clipboard","Pedidos",path("pedidos"),can(s,"orders.read")],
    ["scan","Escanear",path("escanear"),can(s,"orders.read")],["user","Perfil",path("perfil"),true]];
  return brand() + `<div class="row"><div class="grow tight"><h2>Hola, ${esc(user.name)}</h2><small>${fmt(s.data.day,{weekday:"long",day:"numeric",month:"long"})}</small></div>
    ${can(s,"notifications.read") ? `<a class="iconbutton" href="${path("notificaciones")}" aria-label="Notificaciones" data-page>${ic("bell")}</a>` : ""}
    <a class="avatar" href="${path("perfil")}" aria-label="Perfil" data-page>${esc(user.name[0])}</a></div>
    ${can(s,"orders.read") ? `<div class="grid2">${kpi(data.pending,"Pedidos pendientes")}${kpi(data.today,"Entregas de hoy")}${kpi(data.ready,"Listos para recoger")}${kpi(data.late,"Pedidos atrasados","red")}</div>` : ""}
    ${can(s,"orders.create") ? link("Registrar venta",path("ventas/nueva"),"plus") : ""}
    ${can(s,"orders.read") ? menu("clipboard","Pedidos pendientes","Consultar trabajos por realizar",path("pedidos")) + menu("scan","Escanear QR","Localizar y entregar prendas",path("escanear")) : ""}
    ${can(s,"agenda.read") ? menu("calendar","Agenda de entregas","Consultar próximos compromisos",path("agenda")) : ""}
    ${can(s,"sales.read") ? menu("wallet","Ventas del día","Ventas y cobros registrados",path("ventas")) : ""}
    ${can(s,"notifications.read") ? menu("bell","Notificaciones",`${data.unread ?? 0} avisos pendientes`,path("notificaciones")) : ""}
    <hr><nav class="nav" aria-label="Navegación operativa">${nav.filter(item=>item[3]).map(([icon,label,url]) =>
      `<a class="iconbutton" href="${url}" data-page>${ic(icon)}<small>${label}</small></a>`).join("")}</nav>`;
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
        ${pair("<small>Importe</small>",`<strong id="line-total-${i}">${money((Number(l.q)||0) * (cents(l.p)??0))}</strong>`)}</div>`).join("")}</div>
      <datalist id="service-catalog">${s.config.catalog.map(entry=>`<option value="${esc(entry.name)}">${entry.unit_minor==null?"":esc(money(entry.unit_minor))}</option>`).join("")}</datalist>
      ${action("Agregar servicio","add-line","plus","outline")}
      <div class="card soft">${section("TOTAL DEL PEDIDO")}<div class="kpi big" id="sale-total">${money(sum)} MXN</div></div>
      ${section("INFORMACIÓN DEL COBRO")}<fieldset class="unboxed"><legend>Tipo de cobro</legend>
        ${[["complete","Pago completo"],["advance","Anticipo"],["pending","Pago pendiente"]].map(([key,label]) =>
          `<label class="choice"><input type="radio" name="kind" value="${key}"${plus(d.kind===key)}>${label}</label>`).join("")}</fieldset>
      ${d.kind==="pending" ? "" : `<fieldset class="unboxed"><legend>Método de pago</legend>${methodRadios(d.method)}</fieldset>`}
      ${d.kind==="advance" ? field("Monto del anticipo","advance",d.advance,"inputmode=decimal required") + action("Aplicar anticipo del 50%","half","","outline") : ""}
      <div class="card">${pair("Importe recibido",`<strong class="green" id="sale-paid">${money(paid)}</strong>`)}<hr>
        ${pair("<strong>Saldo pendiente</strong>",`<strong id="sale-balance">${money(sum-paid)}</strong>`)}</div>
      <hr>${section("ENTREGA Y ALMACÉN")}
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
  const filters = [["all","Todos"],["pending","Pendientes"],["ready","Listos"]];
  return head("Mis pedidos","clipboard") +
    form("search-orders", `<input aria-label="Buscar cliente o folio" name="q" placeholder="Buscar cliente o folio..." value="${esc(s.query.q ?? "")}" maxlength="100">`) +
    `<div class="segments">${filters.map(([key,label])=>`<button data-do="orders-filter" data-filter="${key}" class="${(s.query.state??"all")===key?"active":""}">${label}</button>`).join("")}</div>
    <div id="order-results">${orderCards(s)}</div>${can(s,"services.complete") ? link("Mis trabajos",path("servicios"),"scissors","outline"):""}`;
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
export function detail(s) {
  const o=s.data, done=o.units.filter(u=>u.completed_at).length;
  const closed=o.state==="cancelled" || o.state==="delivered", review=["review","ready","delivered"].includes(o.state);
  const quantities=o.garments.map(g=>g.label).join(", ");
  const places=mappedLocations(o);
  const showPayment=o.total_minor!==undefined;
  const canWork=can(s,"services.complete") && !closed;
  return head("Detalle del pedido","","/operativo/pedidos") + `<div class="card"><small>${esc(o.folio)}</small><h2>${esc(o.name)}</h2>
    ${o.phone ? `<div class="row">${ic("phone")} ${esc(o.phone)}</div>` : ""}<hr>
    ${pair("<small>Recepción</small>",stamp(o.created_at,s.session.timezone,{dateStyle:"short"}))}
    ${pair("<small>Entrega</small>",localDue(o.due_local))}
    ${pair("<small>Prendas</small>",`${o.garments.length} · ${esc(quantities)}`)}</div>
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
       <label class="choice"><input name="confirm_location" type="checkbox" required>Confirmo la ubicación física de las prendas</label>${submit("Marcar listo","check")}`)) :
      `<div class="btn dark">${ic(o.state==="ready"?"check":"scissors")}${o.state==="pending"?"Pendiente de realizar":esc(statusText(o))}</div>`}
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
      form("stage", `<label class="labelgroup">Estado de trabajo<select name="state"><option value="work">En proceso</option>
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
    <div class="card soft centerstack location-card">${ic("warehouse","xl")}<small>UBICACIÓN</small><div class="kpi">${closed?"Salida registrada":locations}</div><span class="${tone(o.state)}">${closed?"Entregado al cliente":o.state==="ready"?"Listo para recoger":esc(statusText(o))}</span></div>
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
    ${preferenceSlot("Cambiar contraseña","lock",form("password",field("Contraseña actual","current","","required type=password autocomplete=current-password")+
      field("Contraseña nueva","password","","required type=password minlength=12 maxlength=256 autocomplete=new-password")+submit("Cambiar contraseña","lock","soft")))}
    ${preferenceSlot("Ayuda","help",`<p>Busca un pedido por folio si la cámara no está disponible. Puedes descargar el ticket antes de abrir WhatsApp.</p>`)}
    <button type="button" data-do="logout" class="card profile-option"><span class="row">${ic("logout")}<span class="grow">Cerrar sesión</span>${ic("chevron")}</span></button>
    ${can(s,"office.admin") ? `<a class="card order-link" href="/">Abrir NC ADMIN</a>`:""}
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
  return slot("Ubicaciones y servicios",`<div class="stack">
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
  return head("Ventas y clientes","wallet") + `<a class="btn ghost" href="/">Volver a NC ADMIN</a>
    ${dateField(d.day)}<div class="grid2">${kpi(money(d.contracted_minor),"Ventas contratadas")}${kpi(money(d.received_minor),"Cobros del día")}
      ${kpi(money(d.new_balance_minor),"Saldo de pedidos nuevos")}${kpi(money(d.history.balance_minor),"Cartera por cobrar")}</div>
    ${s.session.user.role==="admin"?link("Finanzas",path("finanzas")+"?date="+d.day,"wallet","outline"):""}
    ${link("Ver movimientos y corte",path("ventas")+"?date="+d.day,"wallet","outline")}
    ${link("Ver producción",path("servicios")+"?date="+d.day,"scissors","outline")}
    ${form("admin-search",field("Buscar cliente","client_term",s.query.q??"","maxlength=100 placeholder='Nombre o celular'")+submit("Buscar","search","outline"))}
    ${d.clients.map(c=>action(esc(c.name)+" · "+esc(c.phone),"client-account","user","outline",`data-id="${c.id}"`)).join("")}
    ${d.account ? clientView(s,d.account) : ""}`;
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
    <strong>${t.kind==="payment"?"COMPROBANTE DE COBRO":"NOTA DE SERVICIO"}</strong><small>Folio ${esc(t.folio)} · V${t.version}</small></div><hr>
    <p><strong>Cliente:</strong> ${esc(t.name)}</p><p><strong>Celular:</strong> ${esc(t.phone)}</p>
    <p><strong>Recepción:</strong> ${stamp(t.received_at,s.session.timezone,{dateStyle:"short"})} · ${t.garments} prendas</p><hr>
    <table><thead><tr><th>Cant.</th><th>Servicio</th><th>P.U.</th><th>Total</th></tr></thead>
      <tbody>${t.items.map(l=>`<tr><td>${l.quantity}</td><td>${esc(l.description)}</td><td>${money(l.unit_minor)}</td><td>${money(l.quantity*l.unit_minor)}</td></tr>`).join("")}</tbody></table><hr>
    ${pair("Total",`<strong>${money(t.total_minor)}</strong>`)}${pair("Pagado",money(t.paid_minor))}
    ${t.payments.length ? `<small>${t.payments.map(p=>`${p.method==="cash"?"Efectivo":"Transferencia"} ${money(p.amount_minor)}`).join(" · ")}</small>`:""}
    ${pair("Saldo pendiente",`<strong>${money(t.balance_minor)}</strong>`)}
    <div class="card soft centerstack"><small>FECHA DE ENTREGA</small><h3>${esc(t.due_local.slice(0,10))}</h3><strong>${esc(t.due_local.slice(11,16))}</strong></div>
    <div class="qr-placeholder"><canvas id="ticket-qr" aria-label="QR del pedido"></canvas></div>
    <div class="centerstack"><small>Presenta tu código al recoger tus prendas.</small><em>La garantía es que el cliente salga satisfecho.</em><small>Comprobante no fiscal</small></div></div>
    ${action("Descargar ticket","download-ticket","image","soft")}${action("Compartir por WhatsApp","share-ticket","","outline")}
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

export function finance(s) {
  const d=s.data, first=d.days[0].day, last=d.days[d.days.length-1].day;
  const labels={new:"Sin corte",review:"En revisión",mismatch:"No coincide",locked:"Intervención",approved:"Autorizado"};
  return head("Finanzas","wallet",path("admin"))+
    form("finance-range",field("Desde","from",first,"type=date required")+field("Hasta","date",last,"type=date required")+submit("Consultar","","soft"))+
    action("Exportar reporte CSV para Excel","finance-export","","outline")+
    executiveSummary(d)+
    '<div class="grid2">'+kpi(money(d.sales_minor),"Ventas contratadas")+kpi(money(d.received_minor),"Cobros netos")+
    kpi(money(d.cash_minor),"Efectivo")+kpi(money(d.transfer_minor),"Transferencias")+
    kpi(money(d.confirmed_expenses_minor),"Gastos de cortes autorizados")+kpi(money(d.pending_expenses_minor),"Gastos por validar")+
    kpi(money(d.external_expenses_minor),"Egresos externos")+kpi(money(d.net_recorded_minor),"Flujo parcial registrado")+kpi(money(d.withdrawals_minor),"Retiros registrados")+'</div>'+
    '<small>Flujo parcial: cobros menos gastos autorizados de caja y egresos externos registrados. No es utilidad ni incluye todos los egresos. Retiros no se consideran gastos automáticamente. Cartera actual: '+money(d.balance_minor)+'</small>'+
    (d.budget?'<h3>Presupuesto mensual</h3><small>'+esc(d.budget.month)+' · Real acumulado al '+esc(last)+'. Los gastos pendientes no se incluyen; las ventas históricas todavía no están integradas.</small>'+(d.budget.configured?d.budget.lines.map(v=>'<div class="card">'+pair(esc(v.label),money(v.actual_minor))+pair("Presupuesto",money(v.planned_minor))+pair("Real menos presupuesto",money(v.variance_minor))+'<small>Avance: '+(v.planned_minor?Math.round(v.actual_minor/v.planned_minor*100)+"%":"Sin base de comparación")+'</small></div>').join(""):empty("Sin presupuesto registrado"))+slot("Editar presupuesto",form("finance-budget",hidden("month",d.budget.month)+hidden("version",d.budget.version)+field("Meta de ventas","budget_sales",(d.budget.sales_minor??0)/100,"inputmode=decimal required")+field("Gastos de caja","budget_cash",(d.budget.cash_expenses_minor??0)/100,"inputmode=decimal required")+Object.entries(d.expense_categories).map(([k,v])=>field(v,"budget_"+k,(d.budget.external_categories?.[k]??0)/100,"inputmode=decimal required")).join("")+submit("Guardar presupuesto","","soft"))):'<small>Para consultar el presupuesto, selecciona desde el día 1 hasta una fecha del mismo mes.</small>')+
    '<h3>Indicadores de actividad</h3><div class="grid2">'+kpi(d.indicators.orders_count,"Pedidos")+kpi(d.indicators.clients_count,"Clientes únicos")+kpi(d.indicators.repeat_clients_count,"Clientes con varios pedidos")+kpi(d.indicators.average_ticket_minor===null?"Sin pedidos":money(d.indicators.average_ticket_minor),"Ticket promedio")+kpi(money(d.indicators.average_daily_sales_minor),"Venta por día calendario")+kpi(money(d.indicators.recorded_expenses_minor),"Gastos registrados")+kpi(d.indicators.active_sales_days+"/"+d.indicators.calendar_days,"Días con pedidos")+kpi(d.indicators.approved_cuts,"Cortes autorizados")+kpi(d.indicators.pending_cuts,"Cortes por revisar")+kpi(d.indicators.days_without_cut,"Días sin corte")+'</div><small>Solo actividad registrada. Incluye días calendario sin actividad; un día sin corte no implica incumplimiento. Los clientes con varios pedidos se cuentan dentro del periodo seleccionado. No representa utilidad.</small>'+
    '<h3>Egresos externos al taller</h3>'+
    form("finance-expense",field("Fecha de pago","expense_day",last,"type=date required")+
    '<label class="labelgroup">Categoría<select name="category">'+Object.entries(d.expense_categories).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join("")+'</select></label>'+
    field("Concepto","concept","","required maxlength=150")+field("Importe pagado","amount","","inputmode=decimal required")+
    '<label class="labelgroup">Medio<select name="method">'+Object.entries(d.expense_methods).map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join("")+'</select></label>'+
    '<label><input type="checkbox" name="outside_cash" required> No salió de la caja del taller ni está incluido en un corte.</label>'+submit("Registrar egreso","","soft"))+
    d.category_totals.map(v=>pair(esc(v.category),money(v.amount_minor))).join("")+
    d.external_expenses.map(v=>'<div class="card">'+pair(esc(v.concept),money(v.amount_minor))+'<small>'+esc(v.business_day)+' · '+esc(d.expense_categories[v.category])+' · '+esc(d.expense_methods[v.method])+'</small>'+(v.reversed_at?'<small>Anulado: '+esc(v.reverse_reason)+'</small>':form("finance-reverse",hidden("id",v.id)+field("Motivo de anulación","reason","","required maxlength=500")+submit("Anular egreso","","outline")))+'</div>').join("")+
    '<h3>Gastos autorizados por concepto</h3>'+
    (d.concepts.map(g=>'<div class="card">'+pair(esc(g.concept),money(g.amount_minor))+'<small>'+g.count+' registros</small></div>').join("")||empty("Sin gastos desglosados autorizados"))+
    '<h3>Resumen diario</h3>'+d.days.slice().reverse().map(v=>'<div class="card">'+pair(esc(v.day),esc(labels[v.status]))+
    pair("Ventas",money(v.sales_minor))+pair("Cobros",money(v.received_minor))+pair("Egresos externos",money(v.external_expenses_minor))+pair("Gastos autorizados",v.expense_detail_available?money(v.confirmed_expenses_minor):"Sin detalle confirmado")+
    pair("Diferencia de corte",v.difference_minor===null?"Pendiente":money(v.difference_minor))+
    link("Ver corte",path("ventas")+"?date="+v.day,"calc","outline")+'</div>').join("");
}
