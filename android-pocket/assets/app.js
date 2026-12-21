"use strict";

const $ = selector => document.querySelector(selector);
const device = window.AndroidPocket;
const configured = location.hostname !== "pocket.invalid";
const businesses = {nancy:"Nancy Couture", lafra:"LAFRA"};
const depts = ["Ventas", "Marketing", "Propuestas"];
const lanes = ["Infraestructura Actual", "Proyectos Pendientes", "Cosas por Modificar", "Cosas por Añadir"];
const editorFields = ["title","swimlane","priority","due_date","assignee"];
const contactFields = ["phone","email","notes"];
const api = "/api/operativo/";
const shapes = {
  home:"M3 10 12 3l9 7v10H3z M9 20v-7h6v7",
  board:"M3 4h18v16H3z M9 4v16m6-16v16M5 8h2m4 3h2m4-3h2",
  calendar:"M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h2m4 0h2m-8 3h2",
  plus:"M12 4v16M4 12h16", back:"m14 5-7 7 7 7", next:"m9 5 7 7-7 7",
  close:"M5 5l14 14M5 19 19 5", pc:"M3 4h18v12H3zM8 20h8m-4-4v4",
  refresh:"M20 11a8 8 0 1 0-2 7m2-14v7h-7", phone:"M6 2h12v20H6zM11 19h2",
  box:"m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M8 4l9 5",
  check:"m4 13 5 5L20 6", send:"m3 3 19 9-19 9 3-9zM6 12h16",
  list:"M9 5h11M9 12h11M9 19h11M3 5h1M3 12h1M3 19h1",
  person:"M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 6 0 0 1 16 0v2",
  bag:"M4 7h16l1 14H3zM8 10V6a4 4 0 0 1 8 0v4",
  wallet:"M20 8V4H4v16h17V8H4m17 4h-7v4h7",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
  up:"M12 20V4M5 11l7-7 7 7", pin:"M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  lock:"M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3",
};
const icon = id => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${shapes[id]}"/></svg>`;
const mark = `<svg aria-hidden="true" class="mark" viewBox="0 0 32 32" fill="none">
  <path fill="#C5AC81" d="M3 8h26v21H3zM1 28h30v3H1zM8 4h16v4H8zM13 1h6v3h-6z"/>
  <path fill="#FFFDFA" d="M5 9h22v18H5z"/>
  <path fill="#392B24" d="M8 11h3v4H8zM14 11h4v4h-4zM21 11h3v4h-3zM7 21h5v5H7zM14 21h4v7h-4zM20 21h5v5h-5z"/>
  <path fill="#C5AC81" d="M5 16h22l3 4H2z"/></svg>`;
const esc = x => String(x ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateISO = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
const dateText = day => day ? new Date(day+"T12:00").toLocaleDateString("es-MX", {day:"numeric",month:"short",year:"numeric"}) : "Sin fecha";
const money = n => (n/100).toLocaleString("es-MX",{style:"currency",currency:"MXN"});
const desk = (b,d) => b==="lafra" && d==="Ventas" ? "Cartera" : d;
const statePath = b => "/api/state" + (b==="lafra" ? "?business=lafra" : "");
const options = (pairs,selected) => pairs.map(([val,name])=>`<option value="${esc(val)}" ${val===selected?"selected":""}>${esc(name)}</option>`).join("");
const field = (name,label,value="",attrs="") => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select = (name,label,pairs,selected,disabled=false) => `<label>${label}<select name="${name}" ${disabled?"disabled":""}>${options(pairs,selected)}</select></label>`;
const btn = (action,html,cls="",attrs="") => `<button type="button" data-do="${action}" class="${cls}" ${attrs}>${html}</button>`;
const errorBox = '<p class="error" role="alert" hidden></p>';
let drafts = JSON.parse(device.read());
let current = "home", biz = "nancy", filter = "", search = "", priority = "", lane = "", scope = "";
let user = null, csrf = "", states = {}, summary = null, notice = "", stamp = "";
let loading = false, editing = null, timer, pending = false, lastCheck = 0;
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("");
const can = name => !!user?.permissions?.[name];
const admin = () => can("office.admin");
const localItems = () => drafts.map(x=>({...x, local:true}));
function cards() {
  const list = localItems();
  for (const [b,state] of Object.entries(states)) {
    for (const d of depts) for (const card of state.departments[d].cards)
      list.push({...card,b,d,local:false});
  }
  return list;
}
function sorted(list) {
  return list.sort((a,b) => Number(!!a.done)-Number(!!b.done)
    || Number(b.priority==="urgent")-Number(a.priority==="urgent")
    || (a.due_date||"9999").localeCompare(b.due_date||"9999"));
}
function toast(msg) {
  clearTimeout(timer);
  $("#toast").textContent=msg;
  $("#toast").hidden=false;
  timer=setTimeout(()=>$("#toast").hidden=true,3000);
}
function showError(msg) {
  const out = $("#sheet .error") || $("#content .error");
  if (!out) return toast(msg);
  out.textContent=msg;
  out.hidden=false;
  out.scrollIntoView({block:"nearest"});
}
function store(next) {
  if (!device.write(JSON.stringify(next))) throw new Error("No se pudo guardar en el teléfono. Revisa el espacio disponible.");
  drafts=next;
}
function resetSession() {
  user=null; csrf=""; states={}; summary=null; stamp="";
}
async function request(url,body) {
  const ctl = new AbortController();
  const cancel = setTimeout(()=>ctl.abort(),12000);
  try {
    const init={signal:ctl.signal,cache:"no-store",redirect:"error",credentials:"same-origin"};
    if (body) Object.assign(init,{method:"POST",headers:{"Content-Type":"application/json","X-NC-CSRF":csrf},body:JSON.stringify(body)});
    const res=await fetch(url,init);
    const data=await res.json();
    if (!res.ok) {
      if (res.status===401 && user) {
        resetSession();
        notice="Tu sesión venció. Vuelve a entrar.";
        render();
      }
      const failure = new Error(data.error || "Revisa tu cuenta y vuelve a intentar.");
      failure.status=res.status;
      throw failure;
    }
    return data;
  } catch(e) {
    if (e.status) throw e;
    throw new Error(body ? "La PC no confirmó la operación. Revisa la conexión y vuelve a consultar antes de repetirla." :
      "No pude conectar. Revisa la red privada, el certificado y que la PC esté encendida.");
  } finally { clearTimeout(cancel); }
}
async function connect(credentials) {
  if (loading || !configured) return;
  loading=true; notice="";
  if (!credentials) render();
  try {
    const session=await request(api+(credentials?"login":"me"),credentials);
    resetSession();
    user=session.user || null;
    csrf=session.csrf || "";
    if (admin()) {
      const [nc,lf,stats]=await Promise.all([request(statePath("nancy")),request(statePath("lafra")),request("/api/stations")]);
      if (nc.project!=="Nancy Couture" || lf.project!=="LAFRA") throw new Error("Revisa la versión de Office 8-Bit en la PC.");
      states={nancy:nc,lafra:lf}; summary=stats;
    }
    if (user) {
      lastCheck=Date.now();
      stamp=new Date().toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"});
      if (credentials) current=admin()?"home":"operativo";
    } else if (session.setup) notice="Crea primero la cuenta de administración en la PC.";
  } catch(e) {
    resetSession(); notice=e.message;
  } finally {
    loading=false;
    if (!editing) render();
  }
}
window.refreshPocket = () => { if (!editing && !pending) connect(); };
function go(page) {
  current=page;
  search=filter=priority=lane=scope="";
  render();
  $("#content").scrollTop=0;
}
function title(name,sub,extra="") {
  return `<div class="heading"><div><div class="eyebrow">${esc(sub)}</div><h1>${esc(name)}</h1></div>${extra}</div>`;
}
function row(action,picture,name,detail,attrs="") {
  return btn(action,`<span class="tile">${icon(picture)}</span><span class="grow"><b>${esc(name)}</b><small>${esc(detail)}</small></span>${icon("next")}`,"row",attrs);
}
function cardButton(x) {
  const late=x.due_date && x.due_date<dateISO() && !x.done;
  const urgency=x.priority==="urgent" && !x.done;
  return btn("edit",`<span class="tile ${urgency?"hot":""}">${icon(x.done?"check":x.local?"phone":"pc")}</span>
    <span class="grow"><small class="origin">${x.b==="nancy"?"NC":"LAFRA"} · ${desk(x.b,x.d)} · ${x.local?"Celular":"PC"}</small>
    <b>${esc(x.title)}</b>
    <small class="${late||urgency?"danger":""}">${x.done?"Terminada":(urgency?"Urgente · ":"")+(late?"Venció el ":"")+dateText(x.due_date)}${x.assignee?" · "+esc(x.assignee):""}</small>
    ${current==="board"?`<small>${esc(x.swimlane)}</small>`:""}</span>${icon("next")}`,"row card",
    `data-id="${esc(x.id)}" data-local="${x.local}" data-b="${x.b}"`);
}
function empty(heading,blurb,create=true) {
  return `<div class="empty"><b>${heading}</b><small>${blurb}</small>${create?btn("new",icon("plus")+" Crear tarjeta","secondary"):""}</div>`;
}
function home() {
  const active=sorted(cards().filter(x=>!x.done));
  const day=new Date().toLocaleDateString("es-MX",{weekday:"long",day:"numeric",month:"long"});
  const count=b=>active.filter(x=>x.b===b).length;
  const building=(b,src)=>btn("room",`<img alt="" src="interior-${src}.png"><span><b>${businesses[b]}</b><small>${count(b)} ${count(b)===1?"tarjeta":"tarjetas"} ${icon("next")}</small></span>`,"building "+b,`data-b="${b}"`);
  return title("Mi oficina",day,admin()?btn("refresh",icon("refresh"),"round",'aria-label="Actualizar"'):"")+
    `<div class="map">
      <img src="mapa-lafra.jpg" alt="Mapa de los dos negocios">
      ${btn("room","LAFRA","pin lf",'data-b="lafra"')}
      ${btn("room","Nancy Couture","pin nc",'data-b="nancy"')}
    </div>
    <div class="section"><h2>Mis negocios</h2></div><div class="duo">${building("nancy","nc")}${building("lafra","lafra")}</div>
    <div class="rows highlight">${row("operativo","bag","NC Operativo", summary?
      `${summary.operativo.stats.in_process} en taller · ${summary.recepcion.stats.ready} listos`:"Pedidos, ventas y entregas")}</div>
    <div class="section"><h2>Mis pendientes</h2>${btn("agenda","Ver todos "+icon("next"),"link")}</div>
    ${active.length?`<div class="rows">${active.slice(0,3).map(cardButton).join("")}</div>`:empty("Todo al día","Usa + para anotar tu primer pendiente.",false)}`;
}
function room() {
  const items=cards().filter(x=>x.b===biz && !x.done);
  let stats="";
  if (biz==="nancy" && summary) {
    const op=summary.operativo.stats, cash=summary.admin;
    stats=`<div class="section"><h2>En el taller</h2><small>${esc(stamp)}</small></div>
      <div class="metrics">${[[op.in_process,"En proceso"],[op.due_today,"Para hoy"],[op.late,"Atrasados"]].map(([v,t])=>`<div><b>${v}</b><small>${t}</small></div>`).join("")}</div>`;
    if (cash) stats+=`<div class="section"><h2>Administración</h2><small>${esc(cash.month)}</small></div>
      <div class="money">${[["Ventas",cash.sales_minor],["Cobrado",cash.received_minor],["Gastos",cash.expenses_minor],["Neto registrado",cash.net_minor]].map(([n,v])=>`<div>${n}<b>${money(v)}</b></div>`).join("")}</div>`;
  }
  return title(businesses[biz],"Mi negocio",btn("new",icon("plus"),"round",'aria-label="Crear tarjeta"'))+
    `<img class="interior" src="interior-${biz==="nancy"?"nc":"lafra"}.png" alt="">
    <div class="section"><h2>Tableros</h2></div>
    <div class="rows">${depts.map((d,i)=>row("dept",["person","send","list"][i],desk(biz,d),
      `${items.filter(x=>x.d===d).length} pendientes`,`data-d="${d}"`)).join("")}</div>
    ${biz==="nancy"?`<div class="rows highlight">${row("operativo","bag","NC Operativo","Recepción y taller")}</div>`:""}
    ${stats}`;
}
function operative() {
  const entries=[
    ["orders.read","pedidos","box","Pedidos","Consultar trabajos y entregas"],
    ["orders.create","ventas/nueva","plus","Nueva venta","Registrar prendas y anticipos"],
    ["agenda.read","agenda","calendar","Agenda de entregas","Ver los próximos compromisos"],
    ["orders.read","listos","check","Listos para recoger","Entregar y cobrar saldos"],
    ["sales.read","ventas","wallet","Ventas del día","Ventas y cobros registrados"],
    ["reports.read","admin","person","Administración","Reportes de Nancy Couture"],
    ["office.admin","finanzas","wallet","Finanzas","Ingresos y gastos"],
  ];
  const launch=(p,i,n,d)=>row("launch",i,n,d,`data-path="/operativo${p?"/"+p:""}"`);
  return title("NC Operativo","Nancy Couture")+(user?
    `<div class="rows">${launch("","home","Inicio de NC","Abrir la oficina en la PC")}${entries.filter(x=>can(x[0])).map(x=>launch(...x.slice(1))).join("")}${row("browser","up","Abrir en navegador","Para cámara y descargas. Requiere iniciar sesión en el navegador.")}</div>`:
    `<div class="rows">${row("settings","lock","Entrar a la oficina","Usa la cuenta de NC y la red privada.")}</div>`);
}
function board() {
  const agenda=current==="agenda";
  return title(agenda?"Agenda":"Tableros",agenda?"Los dos negocios":"Mis tarjetas",
    btn("new",icon("plus"),"round",'aria-label="Crear tarjeta"'))+
    (agenda?"":`<div class="segment">${Object.entries(businesses).map(([b,n])=>btn("switch",n,b===biz?"active":"",`data-b="${b}"`)).join("")}</div>`)+
    `<div class="search">${icon("search")}<input type="search" aria-label="Buscar" id="search" placeholder="Buscar tarjeta o responsable" value="${esc(search)}"></div>
    <div class="filters">
    ${select("filter","Área",[["","Todas"],...depts.map(d=>[d,agenda && d==="Ventas"?"Ventas / Cartera":desk(biz,d)])],filter)}
    ${select("priority","Mostrar",[["","Activas"],["today","Para hoy"],["late","Vencidas"],["urgent","Urgentes"],["done","Terminadas"]],priority)}
    ${select("scope","Origen",[["","Todos"],["local","Celular"],["pc","PC"]],scope)}
    </div>
    ${agenda?"":select("lane","Carril",[["","Todos los carriles"],...lanes.map(l=>[l,l])],lane)}
    <div id="results"></div>`;
}
function results() {
  const fold=s=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const matches=sorted(cards().filter(x=>
    (current==="agenda" || x.b===biz) && (!filter || x.d===filter)
    && (!scope || x.local===(scope==="local")) && (!lane || lane===x.swimlane)
    && (priority==="done"? x.done : !x.done && (!priority || (priority==="urgent" && x.priority==="urgent")
      || (priority==="today" && x.due_date===dateISO()) || (priority==="late" && x.due_date && x.due_date<dateISO())))
    && fold([x.title,x.assignee,x.phone,x.email,x.notes].join(" ")).includes(fold(search.trim()))));
  if (current==="agenda") matches.sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"));
  $("#results").innerHTML=`<div class="section"><h2>${matches.length} ${matches.length===1?"tarjeta":"tarjetas"}</h2>${btn("clear","Quitar filtros","link")}</div>`+
    (matches.length?`<div class="rows">${matches.map(cardButton).join("")}</div>`:
      scope==="pc"&&!admin()?row("settings","lock","Acceso a la PC","Entra con una cuenta de administración."):
      empty("Sin tarjetas a la vista","Cambia los filtros o crea una nueva."));
}
function settings() {
  let box="";
  if (user) {
    box=`<div class="rows">${row("refresh","refresh","Actualizar desde la PC","Última consulta a las "+stamp)}
      ${row("operativo","bag","NC Operativo",admin()?"Administración y operación":"Según los permisos de tu cuenta")}</div>
      ${btn("logout","Cerrar sesión","secondary wide")}`;
  } else if (configured) {
    box=`<form id="login" autocomplete="off">
      ${field("username","Usuario","","required autocapitalize=none spellcheck=false maxlength=40")}
      ${field("password","Contraseña","","type=password required autocomplete=off")}
      <button class="primary" ${loading?"disabled":""}>${loading?"Conectando…":"Iniciar sesión"}</button></form>
      ${btn("forget","Desvincular esta dirección","link wide")}`;
  } else {
    box=`<p>Activa Tailscale o la red privada de la oficina. Pega la dirección HTTPS de NC Operativo y comprueba que sea la de tu PC.</p>
      <form id="server">
      ${field("url","Dirección de la PC","","type=url required autocapitalize=none spellcheck=false placeholder=https://100.64.0.20:8443")}
      <button class="primary">${icon("pc")} Vincular PC</button></form>
      <small>${device.ncTrust()?"Esta APK ya incluye el certificado público de NC. Usa la dirección de tu oficina y su puerto.":"Se acepta IP privada, Tailscale y nombres .local. Android debe reconocer el certificado de la PC."}</small>`;
  }
  return title("Mi conexión","Office 8-Bit Pocket")+
    `<div class="panel"><div class="identity">${icon(user?"check":"pc")}<div><b>${esc(user?.name || (configured?"Oficina privada":"Vincular la oficina"))}</b>
    <small>${configured?esc(location.origin):"Acceso por HTTPS"}</small></div></div>
    ${errorBox}${box}</div>
    <div class="section"><h2>En este celular</h2></div>
    <div class="rows">${row("local","phone","Mis tarjetas locales",drafts.length+" guardadas en el dispositivo")}</div>
    <p>Las tarjetas locales siguen aquí al cerrar sesión. Solo se envían cuando eliges “Enviar a la PC”. Si desinstalas Pocket o borras sus datos, se perderán.</p>
    <small>Office 8-Bit Pocket · 1.0.0</small>`;
}
function render() {
  document.documentElement.dataset.biz=["board","room"].includes(current)?biz:"nancy";
  $("#top").innerHTML=(current==="home"?mark:btn("back",icon("back"),"back",'aria-label="Volver"'))+
    `<div class="wordmark">OFFICE 8-BIT<span>POCKET</span></div>`+
    btn("settings",icon("pc")+(loading?"Conectando":user?"En línea":configured?"Entrar":"Conectar PC"),"status"+(user?" on":""));
  $("#nav").innerHTML=[["home","home","Inicio"],["board","board","Tableros"],["new","plus","Nueva"],["agenda","calendar","Agenda"],["settings","pc","Mi PC"]].map(
    ([action,i,t])=>btn(action,icon(i)+`<span>${t}</span>`,action==="new"?"add":current===action?"chosen":"")).join("");
  $("#content").innerHTML=`<div class="wrap">${notice?btn("settings",esc(notice),"alert"):""}${({home,room,board,agenda:board,settings,operativo:operative})[current]()}</div>`;
  if ($("#results")) results();
}
function modal(html) {
  $("#sheet").innerHTML=html;
  $("#sheet").scrollTop=0;
  $("#shade").hidden=false;
  for (const el of [$("#top"),$("#content"),$("#nav")]) el.inert=true;
}
function closeSheet() {
  editing=null;
  $("#shade").hidden=true;
  $("#sheet").replaceChildren();
  for (const el of [$("#top"),$("#content"),$("#nav")]) el.inert=false;
}
function contacts(form) {
  const visible=form.elements.b.value==="lafra" && form.elements.d.value==="Ventas";
  $("#contact").hidden=!visible;
  $("#contact").disabled=!visible;
}
function edit(x) {
  const fresh=!x;
  if (!x) x={id:newId(), b:["room","board"].includes(current)?biz:"nancy", d:filter||"Ventas",
    priority:priority==="urgent"?"urgent":"normal",swimlane:lane||lanes[1],local:true,
    due_date:priority==="today"?dateISO():""};
  editing={x,fresh};
  const label=x.local?"En este celular":"En la PC";
  modal(`<div class="heading"><div><div class="eyebrow">${label}</div><h2 id="modalTitle">${fresh?"Nueva tarjeta":"Editar tarjeta"}</h2></div>
    ${btn("cancel",icon("close"),"round",'aria-label="Cerrar"')}</div>
    <form id="editor">
      ${field("title","Título",x.title,'required placeholder="¿Qué necesitas hacer?"')}
      <div class="duo">${select("b","Negocio",Object.entries(businesses),x.b,!x.local)}
      ${select("d","Área",depts.map(d=>[d,desk(x.b,d)]),x.d,!x.local)}</div>
      ${select("swimlane","Carril",lanes.map(l=>[l,l]),x.swimlane)}
      <div class="duo">${field("due_date","Fecha límite",x.due_date,'type=date max="9999-12-31"')}
      ${select("priority","Prioridad",[["normal","Normal"],["urgent","Urgente"]],x.priority||"normal")}</div>
      ${field("assignee","Responsable",x.assignee,"maxlength=80")}
      <fieldset id="contact">${field("phone","Teléfono",x.phone,"type=tel maxlength=64")}
      ${field("email","Correo",x.email,"type=email maxlength=254")}
      <label>Notas<textarea name="notes" maxlength="1000">${esc(x.notes)}</textarea></label></fieldset>
      ${errorBox}
      <button class="primary">${icon("check")} ${x.local?"Guardar en el celular":"Guardar cambios en PC"}</button>
      ${x.local && !x.done && admin()?btn("send",icon("send")+" Enviar a la PC","secondary wide"):""}
      ${x.local && !fresh?btn("done",x.done?"Reabrir tarjeta":"Marcar terminada","secondary wide")+btn("remove","Eliminar del celular","remove wide"):""}
    </form>`);
  contacts($("#editor"));
}
function readForm() {
  const form=$("#editor");
  if (!form.reportValidity()) return null;
  const x=editing.x, b=form.elements.b.value, d=form.elements.d.value;
  const data={};
  const contact=b==="lafra" && d==="Ventas";
  if (!contact && contactFields.some(k=>x[k]) && !confirm("Cambiar de área quitará los datos de contacto. ¿Continuar?")) return null;
  for (const k of [...editorFields,...(contact?contactFields:[])]) data[k]=form.elements[k].value.trim();
  if (!data.title) throw new Error("Escribe el título de la tarjeta.");
  return {data,b,d};
}
function putLocal(x) { store([x,...drafts.filter(o=>o.id!==x.id)]); }
function finishEdit(msg) {
  closeSheet();
  if (["agenda","board"].includes(current)) {
    search=filter=priority=scope=lane="";
  }
  render();
  toast(msg);
}
async function save(mode) {
  const x=editing.x;
  const next=readForm();
  if (!next) return;
  const {data,b,d}=next;
  if (x.local) {
    const draft={...data,b,d,id:x.id,done:mode==="done"?!x.done:!!x.done};
    if (mode!=="send") {
      putLocal(draft);
      biz=b;
      finishEdit(draft.done?"Tarjeta terminada":"Guardada en este celular");
      return;
    }
    if (!admin()) throw new Error("Entra con una cuenta de administración.");
    if (!confirm("¿Enviar esta tarjeta a "+businesses[b]+" · "+desk(b,d)+"? Al confirmarla la PC se retirará la copia local.")) return;
    // Primero se guarda con ID estable para recuperarla si se corta la conexión.
    putLocal(draft);
    editing.fresh=false;
    const target=statePath(b);
    let state=await request(target);
    const found=depts.flatMap(k=>state.departments[k].cards.map(c=>({...c,d:k}))).find(c=>c.id===x.id);
    if (!found) state=await request(target,{action:"create",id:x.id,department:d,...data});
    else if (found.d!==d || Object.keys(data).some(k=>found[k]!==data[k]))
      throw new Error("La PC ya recibió otra versión. Conservé la tarjeta local para que compares ambas.");
    if (!state.departments[d].cards.some(c=>c.id===x.id)) throw new Error("La PC no confirmó la tarjeta.");
    states[b]=state;
    store(drafts.filter(o=>o.id!==x.id));
  } else {
    if (!admin()) throw new Error("Vuelve a iniciar sesión antes de guardar.");
    const change={action:"update",id:x.id,department:d,expected:{}};
    for (const [k,value] of Object.entries(data)) {
      if (value===(x[k]??(k==="priority"?"normal":""))) continue;
      change[k]=value;
      change.expected[k]=x[k]??null;
    }
    if (Object.keys(change.expected).length) states[b]=await request(statePath(b),change);
  }
  biz=b;
  finishEdit("Guardada en la PC");
}
function back() {
  if (pending) return;
  if (editing) {
    closeSheet();
    render();
  }
  else if (current!=="home") go("home");
  else device.exit();
}
window.pocketBack=back;
async function run(task) {
  if (pending) return;
  pending=true;
  document.body.classList.add("busy");
  try { await task(); }
  catch(e) { showError(e.message); }
  finally { pending=false; document.body.classList.remove("busy"); }
}
document.addEventListener("submit",e=>{
  e.preventDefault();
  const f=e.target;
  run(async()=>{
    if (f.id==="editor") return save("save");
    if (f.id==="server" && !device.connect(f.elements.url.value.trim()))
      showError("Usa la dirección HTTPS privada de tu PC, sin usuario ni contraseña.");
    if (f.id==="login") {
      const data=Object.fromEntries(new FormData(f));
      f.elements.password.value="";
      await connect(data);
    }
  });
});
document.addEventListener("change",e=>{
  const el=e.target;
  if (editing) {
    if (el.name==="b") $("#editor").elements.d.options[0].textContent=desk(el.value,"Ventas");
    contacts($("#editor"));
  } else if (el.tagName==="SELECT" && $("#results")) {
    if (el.name==="filter") filter=el.value;
    if (el.name==="priority") priority=el.value;
    if (el.name==="scope") scope=el.value;
    if (el.name==="lane") lane=el.value;
    results();
  }
});
document.addEventListener("input",e=>{ if (e.target.id==="search") { search=e.target.value; results(); } });
document.addEventListener("click",e=>{
  const button=e.target.closest("[data-do]");
  if (!button || pending) return;
  const a=button.dataset, key=a.do;
  if (["home","agenda","board","settings","operativo"].includes(key)) return go(key);
  if (key==="back" || key==="cancel") return back();
  if (key==="room" || key==="switch") { biz=a.b; go(key==="room"?"room":"board"); }
  if (key==="dept") { go("board"); filter=a.d; render(); }
  if (key==="clear") go(current);
  if (key==="local") { go("agenda"); scope="local"; render(); }
  if (key==="new") edit();
  if (key==="edit") edit(cards().find(x=>x.id===a.id && x.b===a.b && String(x.local)===a.local));
  if (key==="launch") device.operativo(a.path);
  if (key==="browser") device.browserNC();
  if (key==="refresh") connect();
  if (key==="send" || key==="done") run(()=>save(key));
  if (key==="remove" && confirm("¿Eliminar esta tarjeta del celular?")) run(()=>{
    store(drafts.filter(x=>x.id!==editing.x.id));
    finishEdit("Tarjeta local eliminada");
  });
  if (key==="logout") run(async()=>{
    await request(api+"logout",{});
    resetSession();
    go("settings");
  });
  if (key==="forget" && confirm("¿Olvidar la dirección y la sesión en este teléfono? Se conservan tus tarjetas locales.")) device.connect("");
});
document.addEventListener("visibilitychange",()=>{
  if (!document.hidden && user && Date.now()-lastCheck>60000) window.refreshPocket();
});
render();
if (configured) connect();
