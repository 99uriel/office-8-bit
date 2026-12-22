import * as view from "./views.js";
import { drawQR, readImage, startScanner, stopScanner, ticketFile, toggleTorch } from "./ticket.js";

const { base, apiBase, demo, operativoBase } = view;
if (view.officeLogin) document.title = "Office 8-Bit";
const screen = document.querySelector("#screen");
const banner = document.querySelector("#app-message");
const outer = document.querySelector("#operativo");
document.querySelector("#demo-banner").hidden = !demo;
const state = {session:null,data:null,config:null,query:{},draft:null,people:null,ticket:null,account:null};
let loadCycle = 0, suggestionTimer, lookupCycle=0, searchTimer, searchCycle=0, saving=false;
let clientHits = [];
let pollingReady = false;
const requestKeys = new Map();

function tell(message = "", bad = false) {
  banner.hidden = !message;
  banner.classList.toggle("error", bad);
  banner.replaceChildren();
  banner.textContent = message;
  if (bad) banner.scrollIntoView({block:"nearest"});
}
const can = permission=>view.can(state,permission);
const params = values => new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined && value!=="")).toString();
const requestSalesPeriod = ({period,date,from,to}) => api("sales/period?"+params({period,date,from,to}));

async function api(endpoint, body) {
  const options = {cache:"no-store"};
  if (body !== undefined) {
    options.method="POST";
    options.headers={"Content-Type":"application/json","X-NC-CSRF":state.session?.csrf??""};
    options.body=JSON.stringify(body);
  }
  let response;
  try { response=await fetch(apiBase+endpoint,options); }
  catch { throw new Error("No hay conexión con la oficina. Conservé los datos que capturaste en esta pantalla."); }
  const data=await response.json().catch(()=>({}));
  if (!response.ok) {
    const error=new Error(data.error || `La oficina respondió con un error (${response.status}).`);
    error.status=response.status;
    if (response.status===401 && state.session?.user && endpoint!=="login") {
      state.session={...state.session,user:null,csrf:null};
      state.draft=null;
      requestKeys.clear();
      stopScanner();
      render();
    }
    throw error;
  }
  return data;
}

function route() {
  const current=location.pathname.slice(base.length).replace(/^\/|\/$/g,"");
  const order=current.match(/^(pedidos|entregas)\/(\d+)$/);
  if (order) return {page:order[1]==="pedidos"?"detail":"delivery",id:Number(order[2])};
  return {page:({"ventas/nueva":"sale",pedidos:"orderList",escanear:"scan",agenda:"agenda",ventas:"sales",
     "ventas/reportes":"salesReports","ventas/saldos":"salesBalances",servicios:"services",notificaciones:"notices",perfil:"profile",admin:"admin","admin/bitacora":"audit",listos:"ready",avisos:"messages",finanzas:"finance",jornada:"jornada"})[current]||"home"};
}

function nav(path, replace = false, preserve = false) {
  const url=new URL(path,location.href);
  if (url.origin!==location.origin || !url.pathname.startsWith(base)) return;
  if (!preserve) state.account=null;
  state.ticket=null;
  searchCycle++;
  clearTimeout(searchTimer);
  if (url.pathname!==location.pathname || url.search!==location.search)
    history[replace?"replaceState":"pushState"]({}, "", url.pathname+url.search);
  return load();
}

function initDraft() {
  return {client_id:null,client_name:"",client_phone:"",
          confirm_new:false,lines:[{d:"",q:"1",p:"",n:""}],
          kind:"advance",method:"cash",advance:"",due_date:state.session.day,due_time:"",
          location_id:"",garment_count:"1",garments:"",reference:"",notes:"",schedule_reason:""};
}

function monday(day) {
  return view.calendarDay(day, -((new Date(day+"T12:00:00Z").getUTCDay()+6)%7));
}

let jornada;
let painted=""; // lo último que se dibujó, para no repetirlo en cada consulta
function render() {
  const {page}=route();
  outer.classList.toggle("wide", page==="sale" || Boolean(state.ticket));
  outer.classList.toggle("pickup-screen", page==="ready" && Boolean(state.session?.user));
  if (!state.session?.user) {
    const old=screen.querySelector("form");
    if (old && !state.session) return;
    screen.innerHTML=state.session ? view.auth(state.session) : "<p class='empty'>Cargando la oficina…</p>";
    return;
  }
  if (state.ticket) {
    screen.innerHTML=view.ticket(state.ticket,state);
    drawQR(document.querySelector("#ticket-qr"),state.ticket.token,5).catch(error=>tell(error.message,true));
    return;
  }
  screen.innerHTML=painted=page==="jornada"?jornada.jornada(state):view[page](state);
}

function showLoadError(error) {
  painted=""; // al volver la conexión se dibuja aunque los datos sean los mismos
  screen.innerHTML=`<h2>No se pudo abrir esta vista</h2><button class="btn outline" type="button" data-do="retry">Reintentar</button><a class="btn ghost" href="${base}" data-page>Volver al inicio</a>`;
  tell(error.message,true);
}

async function load() {
  const id=++loadCycle;
  const {page,id:orderId}=route();
  stopScanner();
  clearTimeout(suggestionTimer);
  lookupCycle++;
  tell();
  if (!state.session?.user) { render(); return; }
  state.query=Object.fromEntries(new URLSearchParams(location.search));
  const date=state.query.date??state.session.day;
  screen.setAttribute("aria-busy","true");
  screen.innerHTML="<p class='empty' role='status'>Cargando…</p>";
  try {
    const queries = {
      home:()=>api("home"),
      ready:()=>api("ready"),
      messages:()=>api("messages"),
      sale:()=>api("config"),
      orderList:()=>api("orders?"+params(state.query)),
      detail:()=>Promise.all([api("orders/"+orderId),api("config")]),
      delivery:()=>api("orders/"+orderId),
      scan:()=>null,
      agenda:()=>{
        state.selectedDay=state.query.day??state.session.day;
        state.week=monday(state.selectedDay);
        return api("agenda?"+params({from:state.week,to:view.calendarDay(state.week,7)}));
      },
      sales:()=>api("sales?"+params({date})),
      salesReports:()=>requestSalesPeriod(state.query),
      salesBalances:()=>api("sales/balances"),
      services:()=>Promise.all([api("services?"+params({date,worker:state.query.worker})),api("config")]),
      notices:()=>api("notifications"),
      audit:()=>api("audit?"+params({page:state.query.page??"1"})),
      profile:()=>Promise.all([api("config?all=1"),can("users.manage")?api("users"):null]),
      jornada:async()=>{
        jornada??=await import("./jornada.js");
        return api("control?"+params({minutes:state.query.minutes}));
      },
      finance:()=>api("finance?"+params({date,from:state.query.from})),
      admin:()=>Promise.all([api("sales?"+params({date})),api("admin"),
        state.query.q?api("clients/search?"+params({q:state.query.q})):[],state.account?api("clients/"+state.account):null])
    };
    const result=await queries[page]();
    if (id!==loadCycle) return;
    if (page==="sale") {
      state.config=result;
      state.draft??=initDraft();
    } else if (page==="detail" || page==="services") {
      [state.data,state.config]=result;
    } else if (page==="profile") {
      [state.config,state.people]=result;
    } else if (page==="admin") {
      state.data={...result[0], history:result[1], clients:result[2], account:result[3]};
    } else {
      state.data=result;
    }
    render();
    window.scrollTo(0,0);
  } catch (error) {
    if (id!==loadCycle || !state.session.user) return;
    showLoadError(error);
  } finally {
    if (id===loadCycle) screen.removeAttribute("aria-busy");
  }
}

function applyOrder(data) {
  state.data=data;
  render();
}

function preserveDraft(input) {
  const {name,value}=input;
  const match=name.match(/^line_(\d+)_(q|p|d|n|r|g)$/);
  const draft=state.draft;
  if (match) {
    const index=Number(match[1]), line=draft.lines[index];
    const previous=state.config.catalog.find(c=>c.name===line.d.trim());
    line[match[2]]=value;
    if(match[2]==="d") {
      const entry=state.config.catalog.find(c=>c.name===value.trim());
      if(!line.custom && entry?.unit_minor!=null) {
        line.p=(entry.unit_minor/100).toFixed(2);
        const price=screen.querySelector('[name="line_'+index+'_p"]');
        if(price) price.value=line.p;
      } else if(!line.custom && previous?.unit_minor!=null) {
        line.p="";
        const price=screen.querySelector('[name="line_'+index+'_p"]');
        if(price) price.value="";
      }
    }
  } else if (name in draft) {
    draft[name]=input.type==="checkbox"?input.checked:value;
  }
  if ((name==="client_name" || name==="client_phone") && draft.client_id!==null) {
    Object.assign(draft,{client_id:null,confirm_new:false});
    document.querySelector('[name="confirm_new"]').checked=false;
    document.querySelector("#client-selection").hidden=true;
  }
}

function amounts() {
  const d=state.draft;
  let sum=0;
  d.lines.forEach((line,index)=>{
    const result=(view.cents(line.p)??0)*(Number(line.q)||0);
    sum+=result;
    document.querySelector("#line-total-"+index).textContent=view.money(result);
  });
  const paid=d.kind==="complete"?sum:d.kind==="advance"?(view.cents(d.advance)??0):0;
  document.querySelector("#sale-total").textContent=view.money(sum)+" MXN";
  document.querySelector("#sale-paid").textContent=view.money(paid);
  document.querySelector("#sale-balance").textContent=view.money(sum-paid);
}

function suggest(input) {
  clearTimeout(suggestionTimer);
  const early=++lookupCycle;
  const target=input.name.endsWith("name") ? "name" : "phone";
  document.querySelector("#suggest-"+(target==="name"?"phone":"name")).replaceChildren();
  const box=document.querySelector("#suggest-"+target);
  box.replaceChildren();
  const term=input.value.trim();
  if (term.length < (target==="name"?2:3)) return;
  suggestionTimer=setTimeout(async ()=>{
    try {
      const hits=await api("clients/search?"+params({q:term}));
      if (early!==lookupCycle || !box.isConnected) return;
      clientHits=hits;
      box.innerHTML=hits.map((client,index)=>`<button type="button" class="select-result" data-do="pick-client" data-id="${index}">
        <strong>${view.esc(client.name)}</strong><br><small>${view.esc(client.phone)}</small></button>`).join("")
        || "<small>Sin coincidencias · Cliente nuevo</small>";
    } catch(error) { if (early===lookupCycle && box.isConnected) tell(error.message,true); }
  },300);
}

function setQuery(parsed, push=false) {
  const uri=location.pathname+"?"+params(parsed);
  state.query=parsed;
  history[push?"pushState":"replaceState"]({}, "", uri);
}

async function searchOrders(change) {
  const run=++searchCycle;
  const query={...state.query,...change};
  setQuery(query);
  try {
    const found=await api("orders?"+params(query));
    if (run!==searchCycle || route().page!=="orderList") return;
    state.data=found;
    const results=document.querySelector("#order-results");
    if (results) results.innerHTML=view.orderCards(state);
    for (const button of screen.querySelectorAll('[data-do="orders-filter"]')) {
      const selected=button.dataset.filter===(query.state??"all");
      button.classList.toggle("active",selected);
      button.setAttribute("aria-pressed",String(selected));
    }
  } catch(error) { if(run===searchCycle) tell(error.message,true); }
}

function withKey(action,payload) {
  const signature=JSON.stringify(payload);
  if (requestKeys.get(action)?.signature!==signature)
    requestKeys.set(action,{signature,key:crypto.randomUUID()});
  return {...payload,request_key:requestKeys.get(action).key};
}

async function save(task, button) {
  if (saving) return;
  saving=true;
  tell();
  if (button) button.disabled=true;
  try { await task(); }
  catch (error) { tell(error.message,true); }
  finally {
    saving=false;
    if (button?.isConnected) button.disabled=false;
  }
}

function positiveAmount(value, label) {
  const parsed=view.cents(value);
  if (parsed===null || parsed<1) throw new Error("Revisa "+label+". Escribe un importe con hasta dos decimales.");
  return parsed;
}

async function register() {
  const d=state.draft, count=Number(d.garment_count);
  const labels=d.garments.split("\n").map(label=>label.trim()).filter(Boolean);
  if (!Number.isInteger(count) || count<1 || count>100 || labels.length>count)
    throw new Error("Verifica el número de prendas y las descripciones.");
  const items=d.lines.map(line=>{
    const entry=state.config.catalog.find(c=>c.name===line.d.trim());
    if(!line.custom && entry?.unit_minor==null) throw new Error("Selecciona un servicio con tarifa o pulsa Personalizar precio.");
    const amount=view.cents(line.p);
    if (amount===null) throw new Error("Revisa el precio unitario de los servicios.");
    if(entry?.unit_minor!=null && amount!==entry.unit_minor && !line.r?.trim()) throw new Error("Indica el motivo del ajuste de precio.");
    return {description:line.d.trim(),quantity:Number(line.q),unit_minor:amount,notes:(line.n??"").trim(),price_reason:line.r??"",
            catalog_id:state.config.catalog.find(c=>c.name===line.d.trim())?.id??null};
  });
  const total=items.reduce((sum,item)=>sum+item.quantity*item.unit_minor,0);
  const paid=d.kind==="complete"?total:d.kind==="advance"?positiveAmount(d.advance,"el anticipo"):0;
  const quantity=items.reduce((sum,i)=>sum+i.quantity,0);
  let garment_numbers;
  if (d.lines.some(line=>line.g?.trim()) || (count>1 && quantity!==count)) {
    garment_numbers=d.lines.flatMap((line,i)=>{
      const numbers=(line.g||"").split(",").map(n=>Number(n.trim()));
      if (numbers.length!==items[i].quantity || numbers.some(n=>!Number.isInteger(n)||n<1||n>count))
        throw new Error("Servicio "+(i+1)+". Escribe el número de prenda de cada arreglo, separado por comas.");
      return numbers;
    });
  }
  const payload=withKey("new-order",{
    garment_numbers,
    client:{id:d.client_id,name:d.client_name,phone:d.client_phone,confirm_new:d.confirm_new},
    items,garments:Array.from({length:count},(_,i)=>labels[i]??"Prenda "+(i+1)),
    due_local:d.due_date+"T"+d.due_time,notes:d.notes,schedule_reason:d.schedule_reason,
    location_id:d.location_id?Number(d.location_id):null,
    payment:{kind:d.kind,method:d.method,amount_minor:paid,reference:d.method==="transfer"?d.reference:""},
  });
  let confirmed;
  try {
    confirmed=await api("orders",payload);
  } catch (error) {
    if (error.status===409 && error.message.startsWith("Ya hay un cliente")) {
      d.duplicate=true;
      render();
    }
    throw error;
  }
  state.draft=null;
  requestKeys.delete("new-order");
  await nav(`${base}/pedidos/${confirmed.id}`);
  if (can("tickets.issue")) {
    try { await showTicket(confirmed.id,"order"); }
    catch { tell(`Pedido ${confirmed.folio} guardado. Abre «Ver ticket» para reintentar la emisión.`,true); return; }
  }
  tell(`Pedido ${confirmed.folio} guardado.`);
}

function surveyDone(id, message) {
  requestKeys.delete("survey-"+id); requestKeys.delete("survey-decline-"+id);
  if (state.data?.id===id) state.data.survey_due=false;
  render(); tell(message);
}

async function showTicket(orderId, kind) {
  state.ticket=await api("orders/"+orderId+"/tickets",{kind});
  render();
  window.scrollTo(0,0);
}

async function updateOrder(action,data={}) {
  const current=state.data;
  applyOrder(await api(`orders/${current.id}/${action}`,{version:current.version,...data}));
}

async function collectPayment(fields, partial) {
  const o=state.data;
  const amount=partial?positiveAmount(fields.amount,"el cobro"):o.balance_minor;
  const payload=withKey("payment-"+o.id,{
    version:o.version,method:fields.method,kind:amount===o.balance_minor?"settlement":"partial",
    amount_minor:amount,reference:fields.reference??"",
  });
  applyOrder(await api(`orders/${o.id}/payment`,payload));
  requestKeys.delete("payment-"+o.id);
  tell("Cobro registrado.");
}

function download(file) {
  const url=URL.createObjectURL(file);
  const trigger=document.createElement("a");
  trigger.href=url;
  trigger.download=file.name;
  trigger.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

async function resolveQR(token) {
  const found=await api("qr",{token});
  await nav(`${base}/${can("deliveries.confirm")||can("payments.create")?"entregas":"pedidos"}/${found.id}`);
}

screen.addEventListener("input",event=>{
  const input=event.target;
  const key=input.name||"";
  const page=route().page;
  if(input.closest('[data-control="preview"]')) document.querySelector("#comparison")?.replaceChildren();
  if (page==="sale" && state.draft) {
    preserveDraft(input);
    if (key==="client_name" || key==="client_phone") suggest(input);
    if (key==="advance" || key.startsWith("line_")) amounts();
    if (key.startsWith("line_")) document.querySelector("#capacity-result").textContent="";
  }
  if (page==="orderList" && key==="q") {
    clearTimeout(searchTimer);
    searchCycle++;
    searchTimer=setTimeout(()=>searchOrders({q:input.value,page:"1"}),250);
  }
});

screen.addEventListener("change",event=>{
  const input=event.target;
  if (input.name==="period" && input.form?.dataset.action==="filter-sales") {
    const active=input.value==="custom"?"custom":"anchor";
    for (const fields of input.form.querySelectorAll("[data-report-period]"))
      fields.hidden=fields.disabled=fields.dataset.reportPeriod!==active;
    return;
  }
  if(input.closest('[data-control="preview"]')) document.querySelector("#comparison")?.replaceChildren();
  if (input.id==="qr-image") {
    const file=input.files[0];
    if (!file) return;
    save(async()=>{
      stopScanner();
      const token=await readImage(file);
      if (!token) throw new Error("No encontré un QR en esa imagen. Puedes buscar por folio.");
      await resolveQR(token);
    });
    input.value="";
    return;
  }
  if (route().page==="sale" && ["method","kind"].includes(input.name)) {
    preserveDraft(input);
    render();
    return;
  }
  if (input.name==="view_date" || input.name==="worker_filter") {
    setQuery({...state.query,[input.name==="view_date"?"date":"worker"]:input.value},true);
    load();
  }
  if (input.dataset.unit || input.hasAttribute("data-quality")) {
    const current=input.checked;
    input.checked=!current;
    save(async()=>{
      if (input.hasAttribute("data-quality")) await updateOrder("status",{state:"review"});
      else await updateOrder("unit/"+input.dataset.unit,{action:current?"complete":"reopen"});
    },input);
  }
});

screen.addEventListener("submit",event=>{
  const form=event.target;
  if (form.dataset.control || form.hasAttribute("data-label")) {
    event.preventDefault();
    save(async()=>{
      jornada??=await import("./jornada.js");
      if(form.hasAttribute("data-label")) await jornada.label(state.ticket,state.data,form,download);
      else await jornada.submitControl(form,state,api,load,nav,tell);
    },event.submitter);
    return;
  }
  if (!form.dataset.action) return;
  event.preventDefault();
  const fields=Object.fromEntries(new FormData(form).entries());
  const action=form.dataset.action;
  if(action==="search-orders") { searchOrders({q:fields.q,page:"1"}); return; }
  const tasks={
    setup: async()=>{state.session=await api("setup",fields); await afterSignIn();},
    login: async()=>{state.session=await api("login",fields); await afterSignIn();},
    "start-demo":async()=>{state.session=await api("start",{}); await load();},
    sale:register,
    stage:()=>updateOrder("status",{state:fields.state}),
    ready:()=>updateOrder("status",{state:"ready",location_id:fields.location_id?Number(fields.location_id):null,confirm_location:Boolean(fields.confirm_location)}),
    move:()=>updateOrder("move",{location_id:Number(fields.location_id),garment_id:fields.garment_id?Number(fields.garment_id):null}),
    assign:()=>updateOrder("unit/"+fields.unit_id,{action:"assign",user_id:fields.user_id?Number(fields.user_id):null,garment_id:fields.garment_id?Number(fields.garment_id):null}),
    schedule:()=>updateOrder("schedule",{due_local:fields.due_local,reason:fields.reason,exception:Boolean(fields.exception)}),
    cancel:()=>updateOrder("cancel",{reason:fields.reason}),
    payment:()=>collectPayment(fields,false),
    partial:()=>collectPayment(fields,true),
    reverse:()=>updateOrder("reverse/"+fields.payment_id,{reason:fields.reason}),
    "delivery-override":()=>updateOrder("delivery",{reason:fields.reason}),
    "close-cash": async()=>{
      const counted=view.cents(fields.counted);
      if (counted===null) throw new Error("Indica el efectivo contado.");
      const expenses=Object.keys(fields).filter(k=>k.startsWith("expense_")).flatMap(k=>{
        const concept=fields[k].trim(), raw=fields["amount_"+k.slice(8)];
        if(!concept&&!raw)return [];
        const amount=view.cents(raw);
        if(!concept||amount===null||amount<=0)throw new Error("Completa concepto y monto de cada gasto.");
        return [{concept,amount_minor:amount}];
      });
      await api("cash",{day:state.data.day,counted_minor:counted,notes:fields.notes,expenses});
      await load();tell("Corte recibido.");
    },
    survey:async()=>{
      const id=Number(fields.order_id), answers={channel:fields.channel,reason:fields.reason,promotions:fields.promotions==="yes"};
      await api("surveys",withKey("survey-"+id,{order_id:id,status:"answered",...answers}));
      surveyDone(id,"Gracias. Respuestas guardadas.");
    },
    "survey-decline":async()=>{
      const id=Number(fields.order_id);
      await api("surveys",withKey("survey-decline-"+id,{order_id:id,status:"declined"}));
      surveyDone(id,"Listo. No se volverá a preguntar a esta clienta.");
    },
    "message-sent":async()=>{
      await api("messages",withKey("message-sent-"+fields.order_id+"-"+fields.kind,{order_id:Number(fields.order_id),kind:fields.kind}));
      requestKeys.delete("message-sent-"+fields.order_id+"-"+fields.kind);
      await load();tell("Aviso registrado.");
    },
    "filter-sales":async()=>{
      if (fields.period==="custom" && fields.to<fields.from)
        throw new Error("La fecha final debe coincidir con la inicial o ser posterior.");
      const cycle=loadCycle, report=await requestSalesPeriod(fields);
      if (cycle!==loadCycle) return;
      setQuery(fields,true);
      state.data=report;
      render();
      screen.querySelector('[name="period"]').focus();
    },
    "register-expense":async()=>{
      if (!fields.category) throw new Error("Elige la categoría del gasto.");
      if (!fields.method) throw new Error("Elige la forma de pago del gasto.");
      const cycle=loadCycle;
      const payload=withKey("register-expense",{
        category:fields.category,method:fields.method,concept:fields.concept.trim(),date:fields.date,
        amount_minor:positiveAmount(fields.amount,"el monto del gasto")
      });
      await api("sales/expenses",payload);
      requestKeys.delete("register-expense");
      if (cycle!==loadCycle) return;
      form.reset();
      let report;
      try { report=await requestSalesPeriod(state.query); }
      catch {
        if (cycle===loadCycle) tell("Gasto registrado. Aplica los filtros para actualizar el reporte.",true);
        return;
      }
      if (cycle!==loadCycle) return;
      state.data=report;
      render();
      screen.querySelector("#expense-entry summary")?.focus();
      tell(fields.date<report.from || fields.date>report.to?"Gasto registrado fuera del periodo mostrado.":"Gasto registrado.");
    },
    "reverse-expense":async()=>{
      await api("sales/expenses/reverse",{id:Number(fields.expense_id),reason:fields.reason});
      state.data=await requestSalesPeriod(state.query);
      render();
      tell("Gasto anulado. Queda en la bitácora con su motivo.");
    },
    "cash-configure":async()=>{await api("cash/configure",{day:state.data.day,opening_minor:view.cents(fields.opening),withdrawals_minor:view.cents(fields.withdrawals)});await load();},
    "cash-approve":async()=>{await api("cash/approve",{day:state.data.day,attempt_id:Number(fields.attempt_id),expected_minor:Number(fields.expected_minor),reason:fields.reason});await load();tell("Corte autorizado.");},
    "finance-range":()=>{setQuery({from:fields.from,date:fields.date});return load();},
    "admin-search":()=>{state.account=null;setQuery({...state.query,q:fields.client_term}); return load();},
    "edit-client":async()=>{
      await api("clients/"+fields.id,{name:fields.name,phone:fields.phone,updated_at:fields.updated_at});
      await load();tell("Cliente actualizado.");
    },
    preferences:async()=>{state.session.user=await api("preferences",{notices:Boolean(fields.notices)}); render();tell("Preferencia guardada.");},
    "finance-budget":async()=>{const parse=v=>{const n=view.cents(v);if(n===null||n<0)throw new Error("Revisa los importes del presupuesto.");return n;};const categories=Object.fromEntries(Object.keys(state.data.expense_categories).map(k=>[k,parse(fields["budget_"+k])]));await api("finance/budget",{month:fields.month,version:Number(fields.version),sales_minor:parse(fields.budget_sales),cash_expenses_minor:parse(fields.budget_cash),book_categories:categories});await load();tell("Presupuesto guardado.");},
    password:async()=>{await api("password",fields); render();tell("Contraseña actualizada.");},
    "review-url":async()=>{await api("settings/review",{url:fields.url??""});await load();tell(fields.url?.trim()?"Enlace de reseñas guardado.":"Ya no se pedirán reseñas.");},
    config:async()=>{const payload={...fields,active:Boolean(fields.active)};if(fields.group==="catalog"&&"unit_price" in fields){const price=view.cents(fields.unit_price);if(fields.unit_price.trim()&&price===null)throw new Error("Revisa el precio sugerido.");payload.unit_minor=fields.unit_price.trim()?price:null;}await api(fields.group+(fields.id?"/"+fields.id:""),payload);await load();tell("Configuración guardada.");},
    user:async()=>{
      const overrides=Object.fromEntries(Object.entries(fields).filter(([key,val])=>key.startsWith("perm:") && val).map(([key,val])=>[key.slice(5),val==="yes"]));
      await api("users"+(fields.id?"/"+fields.id:""),{name:fields.name,username:fields.username,role:fields.role,active:Boolean(fields.active),password:fields.password,overrides});
      await load();tell("Usuario guardado.");
    },
  };
  if (tasks[action]) {
    const paid=state.data?.paid_minor||0, refund=paid?`\n\nEste pedido tiene ${view.money(paid)} cobrados. Cancelar no devuelve el dinero: si se lo regresas a la clienta, revierte también el cobro.`:"";
    if (action==="cancel" && !window.confirm("¿Confirmar la cancelación de este pedido?"+refund)) return;
    if (action==="reverse" && !window.confirm("¿Confirmar la reversión de este cobro?")) return;
    if (action==="reverse-expense" && !window.confirm("¿Confirmar la anulación de este gasto?")) return;
    save(tasks[action],event.submitter);
  }
});

screen.addEventListener("click",event=>{
  const element=event.target.closest("[data-page],[data-do]");
  if (!element) return;
  if (element.hasAttribute("data-page")) {
    if (event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0) return;
    event.preventDefault();nav(element.href);return;
  }
  const actions={
    retry:()=>load(),
    capacity:async()=>{
      const box=document.querySelector("#capacity-result");
      const items=()=>state.draft.lines.map(l=>({id:state.config.catalog.find(c=>c.name===l.d.trim())?.id,quantity:Number(l.q)}));
      const input=items();
      if(input.some(i=>!i.id)) throw new Error("Selecciona servicios de catálogo para consultar el cupo.");
      const result=await api("capacity",{items:input});
      if(!box.isConnected || JSON.stringify(input)!==JSON.stringify(items())) return;
      box.textContent=result.missing?"Faltan tiempos de servicio. Consulta con el taller.":
        result.day?"Se estiman "+result.minutes+" minutos. Hay espacio para entregar al cierre del "+result.day+". Confirma la fecha y hora.":
        "Sin cupo seguro en los próximos 31 días. Revisa la agenda con el taller.";
    },
    "add-line":()=>{if(state.draft.lines.length<50) state.draft.lines.push({q:"1",d:"",p:"",n:""});render();},
    "remove-line":()=>{state.draft.lines.splice(Number(element.dataset.id),1);render();},
    "toggle-price":()=>{const line=state.draft.lines[Number(element.dataset.id)];if(!line)return;line.custom=!line.custom;if(!line.custom){const entry=state.config.catalog.find(c=>c.name===line.d.trim());line.p=entry?.unit_minor==null?"":(entry.unit_minor/100).toFixed(2);line.r="";}render();},
    half:()=>{
      const sum=state.draft.lines.reduce((value,line)=>value+(Number(line.q)||0)*(view.cents(line.p)??0),0);
      state.draft.advance=(Math.floor(sum/2)/100).toFixed(2); render();
    },
    "pick-client":async()=>{
      const client=clientHits[Number(element.dataset.id)], draft=state.draft;
      if (!client) return;
      lookupCycle++;
      Object.assign(draft,{client_id:client.id,client_name:client.name,client_phone:client.phone,
        confirm_new:false,duplicate:false});
      render();
    },
    "orders-filter":()=>{clearTimeout(searchTimer);return searchOrders({state:element.dataset.filter,page:"1",q:screen.querySelector("[name=q]").value});},
    "orders-page":()=>searchOrders({page:element.dataset.pageNumber}),
    "confirm-delivery":()=>updateOrder("delivery"),
    "finance-export":()=>{const d=state.data;if(route().page!=="finance"||state.session.user.role!=="admin"||!d?.csv)return;download(new File(["\uFEFF",d.csv],"NC-finanzas-"+d.days[0].day+"_"+d.days[d.days.length-1].day+".csv",{type:"text/csv;charset=utf-8"}));},
    "cash-add-expense":()=>{const el=document.querySelector("#cash-expenses");const i=el.querySelectorAll('input[name^="expense_"]').length;if(i<50)el.insertAdjacentHTML("beforeend",view.field("Concepto","expense_"+i,"","maxlength=150")+view.field("Monto","amount_"+i,"","inputmode=decimal"));},
    "agenda-day":()=>{state.selectedDay=element.dataset.day;setQuery({day:state.selectedDay});render();},
    week:()=>{setQuery({day:view.calendarDay(state.selectedDay,Number(element.dataset.id))});return load();},
    ticket:()=>showTicket(state.data.id,"order"),
    "payment-ticket":()=>showTicket(state.data.id,"payment"),
    "download-ticket":async()=>download(await ticketFile(state.ticket,state.session.timezone)),
    "share-ticket":async()=>{
      if (demo) return;
      const ticket=state.ticket;
      if (!window.confirm("¿Preparar el ticket para el celular "+ticket.phone+"?")) return;
      const file=await ticketFile(ticket,state.session.timezone);
      if (navigator.canShare?.({files:[file]})) {
        try { await navigator.share({files:[file],title:"Nancy Couture · "+ticket.folio}); return; }
        catch (error) { if (error.name==="AbortError") return; }
      }
      download(file);
      tell("Ticket descargado. Abre WhatsApp para adjuntar el archivo.");
      const link=document.createElement("a");
      link.href="https://wa.me/52"+ticket.phone+"?text="+encodeURIComponent("Nancy Couture · Ticket "+ticket.folio);
      link.target="_blank";link.rel="noopener noreferrer";link.className="btn ghost";
      link.textContent="Abrir WhatsApp";
      banner.append(link);
    },
    camera:()=>startScanner(document.querySelector("#camera-video"),element,document.querySelector("#torch-control"),
      token=>resolveQR(token).catch(error=>{
        tell(error.message,true);element.hidden=false;document.querySelector("#torch-control").disabled=true;
      })),
    torch:()=>toggleTorch(element),
    gallery:()=>document.querySelector("#qr-image").click(),
    "open-notice":async()=>{await api("notifications/"+element.dataset.id+"/read",{});await nav(`${base}/pedidos/${element.dataset.order}`);},
    "read-notice":async()=>{await api("notifications/"+element.dataset.id+"/read",{});await load();},
    "client-account":()=>{state.account=element.dataset.id;return load();},
    logout:async()=>{state.session=await api("logout",{});state.draft=null;state.ticket=null;requestKeys.clear();await nav(base,true);},
  };
  if (actions[element.dataset.do]) save(actions[element.dataset.do],element);
});

async function afterSignIn() {
  if (!demo && new URLSearchParams(location.search).get("panel")==="oficina" && can("office.admin")) {
    location.replace("/");
    return;
  }
  await load();
}

window.addEventListener("popstate",()=>{state.ticket=null;state.account=null;load();});
window.addEventListener("pagehide", stopScanner);
window.addEventListener("offline",()=>tell("Sin conexión. Las operaciones se confirman cuando responde la oficina.",true));
document.addEventListener("visibilitychange",()=>{
  if(document.hidden) stopScanner();
  else if(!saving && state.session?.user && route().page==="home") load();
  else refreshReady();
});
// Repintar solo si algo cambió: reemplazar la pantalla a medio toque hace que el toque se pierda.
function refresh(fresh) {
  state.data=fresh;
  if (view[route().page](state)!==painted) render();
}
// Solo actualizar el resumen, sin reemplazar formularios o secciones abiertas.
setInterval(async()=>{
  if (document.hidden || saving || state.session?.user?.role!=="admin" || route().page!=="jornada"
      || state.query.seccion && state.query.seccion!=="inicio" || !jornada || screen.querySelector("details[open]")) return;
  const cycle=loadCycle;
  try {
    const fresh=await api("control");
    if(cycle!==loadCycle || saving || screen.querySelector("details[open]") || screen.contains(document.activeElement)) return;
    state.data=fresh;render();
  } catch(error) { if(cycle===loadCycle) tell(error.message,true); }
},60000);
// Un importe escrito y sin guardar detiene el refresco de Ventas.
const unsaved=()=>[...screen.querySelectorAll("input,textarea")].some(i=>i.value!==i.defaultValue);
setInterval(async()=>{
  if (document.hidden || saving || state.session?.user?.role!=="admin" || route().page!=="sales" || unsaved() || screen.contains(document.activeElement) && document.activeElement.matches("input,textarea,button")) return;
  const cycle=loadCycle;
  try {const fresh=await api("sales?"+params({date:state.data.day}));if(cycle===loadCycle && !saving && !unsaved() && !screen.contains(document.activeElement)) refresh(fresh);}catch(error){if(cycle===loadCycle)tell(error.message,true);}
},5000);
setInterval(async()=>{
  if (document.hidden || saving || !state.session?.user || route().page!=="home") return;
  const cycle=loadCycle;
  try {const fresh=await api("home"); if(cycle===loadCycle && !saving) refresh(fresh);}
  catch(error){if(cycle===loadCycle)tell(error.message,true);}
},45000);

async function refreshReady() {
  if (document.hidden || !state.session?.user || route().page!=="ready"
      || screen.hasAttribute("aria-busy") || pollingReady) return;
  const cycle=loadCycle;
  pollingReady=true;
  try {
    const fresh=await api("ready");
    if (cycle!==loadCycle || !state.session?.user) return;
    const list=screen.querySelector("#ready-orders");
    const changed=JSON.stringify(fresh.orders)!==JSON.stringify(state.data?.orders);
    state.data=fresh;
    if (!list) render();
    else if (changed) list.innerHTML=view.readyOrders(fresh.orders);
    tell();
  } catch(error) {
    if (cycle===loadCycle && state.session?.user) {
      if (error.status===403) showLoadError(error);
      else tell("No se pudo actualizar. "+error.message,true);
    }
  } finally {
    pollingReady=false;
  }
}
setInterval(refreshReady,5000);

try {
  state.session=await api("me");
  if (state.session.user) await afterSignIn();
  else render();
  if (window.isSecureContext && "serviceWorker" in navigator) {
    navigator.serviceWorker.register(operativoBase+"/service-worker.js",{scope:operativoBase}).catch(()=>{});
  }
} catch(error) {
  state.session={};
  render();
  tell(error.message,true);
}
