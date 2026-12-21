// Solo se carga al abrir Mi jornada o preparar las etiquetas del taller.
import {base, demo, esc, money, cents, field, pair} from "./views.js";

const link=(label,path)=>`<a class="btn outline" data-page href="${base}/${path}">${esc(label)}</a>`;
const card=(title,html)=>`<section class="card"><h3>${esc(title)}</h3>${html}</section>`;
const hint=t=>`<small>${esc(t)}</small>`;
const list=(items,fn,empty="Sin pendientes")=>items.map(fn).join("")||hint(empty);
const input=(name,label,value="",attrs="required")=>field(label,name,value,attrs);
const num=(name,label,value,min=0)=>input(name,label,value,`type="number" min="${min}" required`);
const mx=(name,label,v)=>input(name,label,v==null?"":(v/100).toFixed(2),'inputmode="decimal" required');
const hidden=(name,val)=>`<input type="hidden" name="${name}" value="${esc(val)}">`;
const btn=(label,css="soft")=>`<button class="btn ${css}" type="submit">${esc(label)}</button>`;
const form=(kind,html,label)=>`<form class="stack" data-control="${kind}">${html}${btn(label)}</form>`;
const box=(label,contents)=>`<details class="card"><summary>${esc(label)}</summary>${contents}</details>`;
const amount=rows=>money(rows.reduce((sum,r)=>sum+r.amount_minor,0));
const choices={pending:"Por resolver",refund:"Devolución por verificar",credit:"Aplicación por verificar",retained:"Retención documentada"};
const cashLabels={new:"Por contar",review:"Pendiente de autorización",mismatch:"No cuadra",locked:"Revisión administrativa",approved:"Autorizado"};
const services=d=>`<label class="labelgroup">Servicio<select name="service" required><option value="">Selecciona</option>${d.catalog.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></label>`;

function summary(d) {
  const late=d.plan.tasks.filter(t=>["atrasado","sin cupo"].includes(t.risk)).length;
  const unlinked=d.plan.tasks.reduce((n,t)=>n+t.unlinked,0);
  const alerts=[
    [d.debts.filter(r=>r.state==="delivered").length,"entregados con saldo","cobranza"],
    [d.deposits.filter(r=>!r.resolved).length,"anticipos por resolver","cobranza"],
    [late,"pedidos con riesgo de atraso","taller"],[unlinked,"arreglos sin prenda","taller"],
    [d.plan.estimate_missing,"arreglos sin duración estimada","costos"],
    [d.pickup.length,"pedidos sin recoger","cobranza"],
    [d.links.filter(l=>!l.fingerprint||l.reversed).length,"transferencias por revisar","banco"],
    [d.inventory.filter(r=>r.buy).length,"materiales por comprar","insumos"],
    [d.settings.commitments.filter(c=>c.day<d.day).length,"compromisos vencidos","flujo"],
  ].filter(([n])=>n);
  const c=d.cash;
  return card("Atender primero",list(alerts,([n,label,tab])=>link(n+" "+label,"jornada?seccion="+tab),"Sin excepciones pendientes"))+
    card("Movimiento de hoy",pair("Pedidos",d.daily.new_orders)+pair("Ventas contratadas",money(d.daily.contracted_minor))+
      pair("Cobros netos",money(d.daily.received_minor))+pair("Efectivo",money(c.cash_minor))+pair("Transferencias",money(c.transfer_minor))+
      pair("Gastos del último conteo",money((c.expenses||[]).reduce((s,e)=>s+e.amount_minor,0)))+
      pair("Egresos externos",money(d.book_minor))+pair("Flujo registrado",money(d.net_minor))+
      hint("El flujo descuenta los gastos de caja autorizados y los egresos externos. No representa utilidad."))+
    card("Preparación del corte",pair("Estado",cashLabels[c.status])+pair("Fondo",money(c.opening_minor))+
      pair("Retiros",money(c.withdrawals_minor))+pair("Efectivo esperado",money(c.expected_minor))+
      (c.counted_minor==null?"":pair("Diferencia actual",money(c.counted_minor-c.expected_minor)))+
      (c.late_cash_minor?pair("Después del corte",money(c.late_cash_minor)):"")+
      hint("Cuenta y autoriza el corte en Ventas. Confirma antes que el celular haya subido sus movimientos.")+
      link("Ir al corte de hoy","ventas?date="+d.day))+
    card("Rutina de hoy",list(d.routine,r=>pair(esc(r.time),r.time<=d.at?"<b>"+esc(r.label)+"</b>":esc(r.label)),"Día de descanso")+
      hint("En negritas, los horarios alcanzados. Se actualiza mientras esta vista está abierta."))+
    card("Revisión semanal y mensual",list(d.periods,p=>box(p.title+" · "+money(p.profit_minor),
      hint(p.from+" a "+p.to)+pair("Pedidos",p.new_orders)+pair("Contratado",money(p.contracted_minor))+
      pair("Cobrado",money(p.received_minor))+pair("Gastos registrados",money(p.expense_minor))+pair("Flujo registrado",money(p.profit_minor))+
      link("Reporte y Excel","ventas/reportes?period=custom&from="+p.from+"&to="+p.to))));
}

function collections(d) {
  const delivered=d.debts.filter(r=>r.state==="delivered");
  const ready=d.debts.filter(r=>r.state==="ready");
  return card("Cobranza",pair("Ya entregado",amount(delivered))+pair("Listo para entregar",amount(ready))+
    hint("Primero lo entregado con deuda. El asterisco indica antigüedad aproximada por fecha prometida.")+
    link("Revisar avisos de WhatsApp","avisos")+link("Ver toda la cartera","ventas/saldos"))+
    list(d.debts,r=>card(r.folio+" · "+money(r.amount_minor),
      hint((r.state==="delivered"?"Entregado":"Listo")+" hace "+r.days+" días"+(r.estimated?"*":"")+
        " · Último aviso "+(r.last_contact||"sin registro"))+link("Consultar y cobrar","entregas/"+r.id)))+
    card("Prendas sin recoger",hint("Seguimiento al cumplir 3, 7, 15 y 30 días. Verifica el último contacto antes de escribir.")+
      list(d.pickup,r=>link(`${r.folio} · ${r.days} días${r.estimated?"*":""} · tramo ${r.threshold}${r.last_contact?" · Aviso "+r.last_contact:""}`,"pedidos/"+r.id)))+
    card("Anticipos de folios cancelados",hint("La decisión registra el seguimiento. Confirma el movimiento por separado. Si hubo devolución, verifica el pago original y su reversión.")+
      list(d.deposits,r=>box(r.folio+" · "+money(r.amount_minor)+" · "+choices[r.decision||"pending"],
        link("Ver movimientos","entregas/"+r.id)+form("deposit",hidden("id",r.id)+hidden("order_version",r.version)+
        `<select name="decision">${Object.entries(choices).map(([k,v])=>`<option value="${k}" ${k===r.decision?"selected":""}>${v}</option>`).join("")}</select>`+
        input("reason","Motivo o folio de destino","","required maxlength=250"),"Registrar decisión"))));
}

function workshop(d) {
  return card("Fecha sugerida",hint("Capacidad conjunta del taller en minutos. Se reserva el trabajo por hora prometida, incluyendo atrasos. La sugerencia es al final del día.")+
    form("estimate",num("minutes","Minutos para el nuevo trabajo",d.plan.minutes_requested||30,1),"Buscar espacio")+
    (d.plan.minutes_requested?`<strong>${d.plan.estimate_missing?"Faltan tiempos de servicio":d.plan.suggested||"Sin cupo seguro en 31 días"}</strong>`:"")+
    link("Configurar tiempos","jornada?seccion=costos"))+
    card("Carga prevista",list(d.plan.days.slice(0,7),r=>pair(esc(r.day),`${r.load} min · ${r.capacity} disponibles`)))+
    card("Orden de trabajo",hint("Por fecha, hora y duración. Revisa el responsable y la prenda al abrir un folio.")+
      list(d.plan.tasks,t=>`<a data-page class="card order-link" href="${base}/pedidos/${t.id}"><b>${esc(t.folio)} · ${esc(t.risk)}</b>
      ${esc(t.due.replace("T"," "))} · ${t.minutes} min${t.unknown?" + "+t.unknown+" por estimar":""}
      ${hint(t.workers.join(" · ")||"Falta revisión y ubicación")}${t.unlinked?hint(t.unlinked+" sin prenda asignada"):""}</a>`));
}

function costs(d) {
  return card("Costo estimado por arreglo",hint("Tarifa vigente menos insumos y tiempo al costo por hora del taller. Las ventas abarcan 60 días. Ajusta el costo por hora en Preferencias.")+
    list(d.catalog,c=>box(c.name+" · "+(c.margin_minor==null?"Configurar":money(c.margin_minor)),
      pair("Ventas en unidades",c.quantity)+(c.margin_minor==null?"":pair("Costo estimado",money(c.cost_minor))+
      pair("Margen por hora",money(c.per_hour_minor))+(c.historical_minor==null?"":pair("Margen estimado en 60 días",money(c.historical_minor))))+
      form("cost",hidden("service",c.id)+num("minutes","Duración en minutos",c.cost?.minutes||"",1)+
        mx("parts_minor","Materiales por unidad en pesos",c.cost?.parts_minor),"Guardar costo")),"Sin servicios activos"));
}

function inventory(d) {
  return card("Lista de compra",list(d.inventory.filter(r=>r.buy),r=>pair(esc(r.name),r.buy+" unidades"),"Sin faltantes estimados"))+
    card("Existencias estimadas",hint("Un material por nombre y servicio. Un nuevo conteo sustituye la base anterior. Se descuenta el consumo de los servicios terminados desde ese conteo.")+
      list(d.inventory,r=>box(r.name+" · "+r.left+" restantes",
        hint("Servicio "+(d.catalog.find(c=>c.id===r.service)?.name||"inactivo")+" · "+r.used+" usadas")+
        form("withdraw",hidden("name",r.name),"Dejar de seguir")),"Sin conteos registrados"))+
    card("Conteo físico",form("count",input("name","Material o referencia","","required maxlength=80")+services(d)+num("count","Existencias actuales","")+
      num("use","Unidades por servicio",1,1)+num("minimum","Mínimo",2)+num("target","Reponer hasta",10,1),"Guardar conteo"));
}

function flow(d) {
  return card("Flujo posible",hint("Saldos de pedidos activos por fecha prometida, menos compromisos planeados. No incluye atrasos, dinero disponible ni ventas futuras.")+
    list(d.forecast,r=>box(r.days+" días · "+money(r.net_minor),pair("Cobros posibles",money(r.incoming_minor))+pair("Pagos planeados",money(r.expenses_minor)))))+
    card("Pagos planeados",list(d.settings.commitments,c=>box(c.day+" · "+c.label+" · "+money(c.amount_minor),
      form("settled",hidden("id",c.id),"Retirar de la proyección")))+hint("Registrar o retirar un compromiso solo modifica la proyección.")+
      form("commitment",input("label","Concepto","","required maxlength=90")+input("day","Fecha prevista",d.day,"type=date required")+
      mx("amount_minor","Importe en pesos"),"Agregar compromiso"));
}

function follow(d) {
  const c=d.customers;
  return card("Clientas",pair("Una visita reciente",c.new)+pair("Recurrentes activas",c.returning)+
    pair("Inactivas",c.inactive)+hint("Inactividad desde "+d.settings.inactivity+" días sin pedido. Solo se sugieren contactos con autorización de promociones, sin saldo ni trabajo abierto."))+
    card("Promoción sugerida",hint(d.campaign?d.campaign+" · Tiene ventas, margen estimado positivo y espacio en los próximos siete días.":
      "Sin sugerencia segura. Revisa carga, ventas y costos antes de ofrecer fechas."))+
    card("Seguimiento",hint("Revisa el mensaje y el destinatario en WhatsApp. Marca el contacto únicamente después de enviarlo.")+
      list(c.eligible,r=>box(r.name+" · "+r.days+" días",
        (demo?"":form("whatsapp",hidden("id",r.id),"Abrir WhatsApp"))+
        form("contact",hidden("id",r.id),"Marcar contacto realizado")),"Sin seguimientos sugeridos"))+
    card("Baja de promociones",hint("Si una clienta retira su permiso, confirma un folio y su celular. La baja es permanente para esa clienta y conserva los avisos de sus pedidos.")+
      form("optout",input("folio","Folio del pedido")+input("phone","Celular","","type=tel required"),"Excluir de promociones"));
}

function bank(d) {
  return card("Conciliar transferencias",hint("Excel .xlsx, CSV o columnas pegadas desde Excel. Hasta 300 abonos y 40 KB. Primera hoja con Fecha, Importe y Referencia. Solo coincidencias únicas. El archivo se procesa en la PC y se descarta.")+
    `<form class="stack" data-control="preview">
    <input type="file" name="bankfile" accept=".xlsx,.csv,.tsv,.txt">
    <label class="labelgroup">O pega las tres columnas<textarea rows="4" name="csv" placeholder="Fecha,Importe,Referencia&#10;2026-12-10,300.00,ABC123"></textarea></label>
    ${btn("Comparar abonos")}</form><div id="comparison" class="stack"></div>`)+
    card("Control de transferencias",hint("Pendientes de los últimos 30 días y vínculos registrados. Quitar un vínculo nunca revierte el dinero.")+
      list(d.links,r=>box(r.day+" · "+money(r.amount_minor)+" · "+(r.reversed?"Reversión pendiente de revisar":r.fingerprint?"Conciliada":"Por comparar"),
        link("Consultar folio","pedidos/"+r.order)+(r.fingerprint?form("unlink",hidden("fingerprint",r.fingerprint),"Quitar vínculo"):""))));
}

function prefs(d) {
  const p=d.settings;
  return card("Preferencias del local",hint("Son valores iniciales editables. Registra minutos productivos de todo el equipo, descontando descansos.")+
    form("preferences",num("minutes","Minutos de lunes a viernes",p.minutes,1)+num("saturday","Minutos del sábado",p.saturday)+
      input("hour_minor","Costo por hora en pesos",p.hour_minor==null?"":(p.hour_minor/100).toFixed(2),'inputmode="decimal"')+
      num("inactivity","Días para considerar inactividad",p.inactivity,1)+input("closed","Descansos adicionales",p.closed.join(", "),'placeholder="2026-12-25, 2027-01-01"')+
      input("reminder_regular","Aviso de corte entre semana",p.reminders.regular,"type=time required")+
      input("reminder_saturday","Aviso del sábado",p.reminders.saturday,"type=time required"),"Guardar preferencias"));
}

const tabs={inicio:["Hoy",summary],cobranza:["Cobranza",collections],taller:["Taller",workshop],banco:["Banco",bank],
  flujo:["Flujo",flow],costos:["Costos",costs],insumos:["Insumos",inventory],clientas:["Clientas",follow],ajustes:["Ajustes",prefs]};
export function jornada(s) {
  const tab=Object.hasOwn(tabs,s.query.seccion)?s.query.seccion:"inicio";
  return `<div class="row between"><a data-page href="${base}">‹ Inicio</a><small>${esc(s.data.day)} · ${esc(s.data.at)}</small></div>
    <h2>Mi jornada</h2><nav class="day-nav">${Object.entries(tabs).map(([id,[label]])=>
    `<a class="btn ${id===tab?"dark":"outline"}" data-page href="${base}/jornada?seccion=${id}">${label}</a>`).join("")}</nav>${tabs[tab][1](s.data)}`;
}

// Estado efímero unido al formulario. Si se cambia la pantalla se descarta el extracto.
const previews=new WeakMap();
export async function submitControl(formEl,s,api,load,nav,tell) {
  const f=Object.fromEntries(new FormData(formEl));
  const action=formEl.dataset.control;
  const version=s.data.settings.version;
  if(action==="estimate") return nav(base+"/jornada?seccion=taller&minutes="+encodeURIComponent(f.minutes));
  if(action==="whatsapp" && !demo) {
    const fresh=await api("control");
    if(!formEl.isConnected) return;
    const current=fresh.customers.eligible.find(r=>r.id===Number(f.id));
    const previous=s.data.customers.eligible.find(r=>r.id===Number(f.id));
    if(!current || current.phone!==previous?.phone) throw new Error("Actualiza la lista de seguimiento.");
    const message="Hola, te saludamos de Nancy Couture. ¿Te gustaría conocer nuestra disponibilidad para "+(fresh.campaign||"arreglos de ropa")+"?";
    location.assign("https://wa.me/52"+current.phone+"?text="+encodeURIComponent(message));
    return;
  }
  if(action==="optout" && !confirm("¿Confirmas la baja permanente de promociones para el folio "+f.folio+"?")) return;
  if(action==="preview") {
    const target=document.getElementById("comparison");
    const mark=document.createTextNode("");
    target.replaceChildren(mark);
    const file=f.bankfile;
    const payload={csv:f.csv};
    if(file?.size) {
      if(file.size>40000) throw new Error("Usa un archivo de hasta 40 KB.");
      if(file.name.toLowerCase().endsWith(".xlsx")) {
        delete payload.csv;
        payload.xlsx=btoa(String.fromCharCode(...new Uint8Array(await file.arrayBuffer())));
      } else payload.csv=await file.text();
    }
    if(!mark.isConnected) return;
    const {rows}=await api("control",{action,...payload});
    if(!mark.isConnected) return;
    const links=Object.fromEntries(rows.filter(r=>r.payment).map(r=>[r.fingerprint,r.payment]));
    const n=Object.keys(links).length;
    target.innerHTML=list(rows,(r)=>pair(esc(r.day)+" · "+money(r.amount_minor),esc(r.status)+" "+esc(r.folio)))+
      (n?form("match","",n===1?"Confirmar 1 coincidencia única":"Confirmar "+n+" coincidencias únicas"):"");
    if(n) previews.set(target.querySelector("form"),{...payload,links});
    return;
  }
  if(action==="match" && !previews.has(formEl)) throw new Error("Vuelve a comparar el archivo.");
  for(const [k,v] of Object.entries(f)) {
    if(k.endsWith("_minor")) {
      f[k]=v===""?null:cents(v);
      if(v!=="" && f[k]===null) throw new Error("Revisa los importes en pesos.");
    } else if(["minutes","saturday","inactivity","id","order_version","count","use","minimum","target","service"].includes(k)) {
      f[k]=Number(v);
    } else if(k==="closed") f[k]=v.split(",").map(x=>x.trim()).filter(Boolean);
  }
  if(["match","unlink","withdraw","deposit","count","settled","contact"].includes(action) &&
     !confirm("¿Confirmas el registro? Quedará en la bitácora. Los cobros y gastos se registran por separado.")) return;
  await api("control",{action,version,...f,...previews.get(formEl)});
  if(!formEl.isConnected) return;
  await load();
  tell("Guardado en la oficina.");
}

export async function label(ticket,order,formEl,download) {
  const fields=new FormData(formEl);
  const index=Number(fields.get("number"))-1;
  const garment=order?.id===ticket.order_id && order.garments?.[index];
  if(!garment) throw new Error("Abre la nota desde el detalle del pedido.");
  const {drawQR}=await import("./ticket.js");
  const canvas=document.createElement("canvas"), qr=document.createElement("canvas");
  await drawQR(qr,ticket.token,6);
  canvas.width=720; canvas.height=520;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,720,520);ctx.fillStyle="#392B24";
  ctx.font="bold 32px sans-serif";
  ctx.fillText(`${ticket.folio} · Prenda ${index+1} de ${ticket.garments}`,24,54,672);
  ctx.font="26px sans-serif";ctx.fillText(garment.label,24,100,672);
  ctx.fillText(garment.location||"Sin ubicación",24,142,672);
  ctx.drawImage(qr,24,165);
  const file=fields.get("photo");
  if(file?.size) {
    if(file.size>6000000 || !["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("Usa una foto JPG, PNG o WebP de hasta 6 MB.");
    const img=await createImageBitmap(file);
    const scale=Math.min(320/img.width,290/img.height);
    ctx.drawImage(img,360,165,img.width*scale,img.height*scale);
    img.close();
  }
  ctx.font="20px sans-serif";ctx.fillText("QR del folio completo · Etiqueta interna",24,494);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve));
  if(!blob) throw new Error("No se pudo generar la etiqueta.");
  download(new File([blob],ticket.folio+"-prenda-"+(index+1)+".png",{type:"image/png"}));
}
