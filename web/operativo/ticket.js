import { demo, localDue, money } from "./views.js";

// Las herramientas de QR (310 KB) se piden la primera vez que hacen falta, no al abrir NC Operativo.
const loading = {};
function load(file, name) {
  if (typeof globalThis[name] === "function") return Promise.resolve();
  return loading[file] ??= new Promise((resolve, reject) => {
    const tag = Object.assign(document.createElement("script"), {src: "/operativo/vendor/" + file});
    tag.onload = resolve;
    tag.onerror = () => { delete loading[file]; tag.remove(); reject(new Error("No se pudo cargar la herramienta de QR. Intenta de nuevo.")); };
    document.head.append(tag);
  });
}

function qrBitmap(token) {
  if (typeof globalThis.qrcode !== "function") throw new Error("No se cargó el generador de QR.");
  const qr = globalThis.qrcode(0, "M");
  qr.addData(token);
  qr.make();
  return qr;
}

export async function drawQR(canvas, token, cell = 5) {
  await load("qrcode.js", "qrcode");
  const qr = qrBitmap(token);
  const size = qr.getModuleCount();
  canvas.width = canvas.height = (size + 8) * cell;
  const paint = canvas.getContext("2d");
  paint.fillStyle = "#fff";
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.fillStyle = "#211b17";
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (qr.isDark(row, col)) paint.fillRect((col + 4) * cell, (row + 4) * cell, cell, cell);
    }
  }
}

export async function ticketFile(ticket, timezone) {
  const canvas = document.createElement("canvas");
  const qr = document.createElement("canvas");
  await drawQR(qr, ticket.token, 4);
  const width = 430;
  const scale = 2;
  const pen = canvas.getContext("2d");
  function wrap(text, max, font) {
    pen.font = font;
    const lines = [];
    let line = "";
    for (const word of String(text).split(/\s+/)) {
      let remaining = word;
      if (line && pen.measureText(line+" "+remaining).width > max) {
        lines.push(line);
        line = "";
      }
      while (pen.measureText(remaining).width > max) {
        let length = 1;
        while (pen.measureText(remaining.slice(0,length+1)).width < max) length++;
        lines.push(remaining.slice(0,length));
        remaining = remaining.slice(length);
      }
      line += (line ? " " : "") + remaining;
    }
    return [...lines, line];
  }
  const client = wrap("Cliente: " + ticket.name, 392, "14px system-ui");
  const entries = ticket.items.map(item => ({
    ...item, lines: [...wrap(item.description, 154, "13px system-ui"),
                     ...(item.notes ? wrap("· "+item.notes, 154, "13px system-ui") : [])],
  }));
  const modes = wrap(ticket.payments.map(p=> (p.method==="cash"?"Efectivo ":"Transferencia ")+money(p.amount_minor)).join(" · "),392,"12px system-ui");
  // Aviso de privacidad simplificado: el integral está en docs/aviso-de-privacidad-nc.md y en el taller.
  const privacy = wrap("Usamos tu nombre y celular solo para tu pedido, tus avisos y tus cobros. Consulta el aviso de privacidad completo en el taller.",392,"11px system-ui");
  const height = 505 + privacy.length*14 + 22 + qr.height + client.length*18 + entries.reduce((sum, line)=>sum+line.lines.length*18+7,0) + (ticket.payments.length?modes.length*16:0);
  canvas.width = width * scale;
  canvas.height = height * scale;
  pen.scale(scale,scale);
  pen.fillStyle = "#FFFDFA";
  pen.fillRect(0,0,width,height);
  pen.strokeStyle="#C5AC81";
  pen.beginPath();
  pen.roundRect(1,1,width-2,height-2,12);
  pen.stroke();
  let y=35;
  function line(text,x=16,font="14px system-ui",color="#392B24",align="left") {
    pen.font=font; pen.fillStyle=color; pen.textAlign=align; pen.fillText(text,x,y);
  }
  function divider() {
    pen.strokeStyle="#EAE0CE"; pen.beginPath(); pen.moveTo(16,y); pen.lineTo(width-16,y); pen.stroke(); y+=18;
  }
  function pair(label,value) { line(label); line(value,width-16,"600 14px system-ui","#392B24","right"); y+=24; }
  line("✂",width/2,"24px Georgia","#94764E","center"); y+=32;
  line("Nancy Couture",width/2,"italic bold 26px Georgia","#392B24","center"); y+=21;
  line("D E S D E  1 9 9 6",width/2,"11px system-ui","#94764E","center"); y+=24;
  const title = ticket.kind==="payment"?"COMPROBANTE DE COBRO":"NOTA DE SERVICIO";
  line(demo?"DEMO · "+title:title,width/2,"bold 14px system-ui","#392B24","center"); y+=22;
  line("Folio "+ticket.folio+" · V"+ticket.version,width/2,"12px system-ui","#8C7861","center"); y+=12;
  divider();
  for (const entry of client) { line(entry); y+=18; }
  line("Celular: "+ticket.phone); y+=22;
  const received = new Intl.DateTimeFormat("es-MX",{timeZone:timezone,dateStyle:"short"}).format(new Date(ticket.received_at));
  line("Recepción: "+received+" · "+ticket.garments+" prendas"); y+=13; divider();
  line("Cant.",16,"bold 13px system-ui"); line("Servicio",72,"bold 13px system-ui");
  line("P.U.",313,"bold 13px system-ui","#392B24","right");
  line("Total",width-16,"bold 13px system-ui","#392B24","right"); y+=25;
  for (const entry of entries) {
    line(String(entry.quantity),16,"13px system-ui");
    line(money(entry.unit_minor),313,"13px system-ui","#392B24","right");
    line(money(entry.unit_minor*entry.quantity),width-16,"13px system-ui","#392B24","right");
    for (const description of entry.lines) { line(description,72,"13px system-ui"); y+=18; }
    y+=7;
  }
  y-=8; divider();
  pair("Total",money(ticket.total_minor)); pair("Pagado",money(ticket.paid_minor));
  if (ticket.payments.length) {
    for (const mode of modes) { line(mode,16,"12px system-ui","#8C7861"); y+=16; }
  }
  pair("Saldo pendiente",money(ticket.balance_minor));
  pen.fillStyle="#EAE0CE"; pen.beginPath(); pen.roundRect(16,y-7,width-32,67,10); pen.fill(); y+=13;
  line("FECHA DE ENTREGA",width/2,"11px system-ui","#8C7861","center"); y+=25;
  line(localDue(ticket.due_local),width/2,"bold 15px system-ui","#392B24","center"); y+=44;
  pen.drawImage(qr,(width-qr.width)/2,y); y+=qr.height+16;
  line("Presenta tu código al recoger tus prendas.",width/2,"12px system-ui","#8C7861","center"); y+=20;
  line("La garantía es que el cliente salga satisfecho.",width/2,"italic 13px Georgia","#392B24","center"); y+=19;
  line("Comprobante no fiscal",width/2,"12px system-ui","#8C7861","center"); y+=22;
  for (const note of privacy) { line(note,width/2,"11px system-ui","#8C7861","center"); y+=14; }
  const png = await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
  if (!png) throw new Error("El navegador no pudo generar el PNG.");
  return new File([png], (demo?"DEMO-":"")+"Nancy-Couture-"+ticket.folio+"-v"+ticket.version+".png", {type:"image/png"});
}

let stream = null;
let frame = 0;
let scanning = false;
let generation=0;
const imageCanvas = document.createElement("canvas");
const context = imageCanvas.getContext("2d",{willReadFrequently:true});

function decode(source, width, height) {
  if (typeof globalThis.jsQR !== "function") throw new Error("No se cargó el lector de QR.");
  const scale = Math.min(1,1280/Math.max(width,height));
  imageCanvas.width = Math.round(width*scale);
  imageCanvas.height = Math.round(height*scale);
  context.drawImage(source,0,0,imageCanvas.width,imageCanvas.height);
  return globalThis.jsQR(context.getImageData(0,0,imageCanvas.width,imageCanvas.height).data,imageCanvas.width,imageCanvas.height)?.data;
}

export function stopScanner() {
  generation++;
  scanning=false;
  if (frame) clearTimeout(frame);
  if (stream) for (const track of stream.getTracks()) track.stop();
  stream=null;
}

export async function startScanner(video, button, torch, onResult) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("La cámara requiere una conexión segura. Usa la galería o busca por folio.");
  await load("jsQR.js", "jsQR");
  stopScanner();
  const run = generation;
  const incoming = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
  if (run!==generation) {
    incoming.getTracks().forEach(track=>track.stop());
    return;
  }
  stream=incoming;
  video.srcObject=stream;
  video.hidden=false;
  try { await video.play(); } catch (error) { stopScanner(); throw error; }
  button.hidden=true;
  torch.disabled=!stream.getVideoTracks()[0].getCapabilities?.()?.torch;
  scanning=true;
  function step() {
    if (!scanning || run!==generation || !video.isConnected) return;
    if (video.readyState>=2 && video.videoWidth) {
      const token=decode(video,video.videoWidth,video.videoHeight);
      if (token) { stopScanner(); onResult(token); return; }
    }
    frame=setTimeout(step,180);
  }
  step();
}

export async function toggleTorch(button) {
  const track=stream?.getVideoTracks()[0];
  if (!track?.getCapabilities?.()?.torch) return;
  const active = button.getAttribute("aria-pressed")!=="true";
  await track.applyConstraints({advanced:[{torch:active}]});
  button.setAttribute("aria-pressed",String(active));
}

export async function readImage(file) {
  if (file.size>12_000_000) throw new Error("Selecciona una imagen de 12 MB o menos.");
  await load("jsQR.js", "jsQR");
  const image=await createImageBitmap(file);
  try { return decode(image,image.width,image.height); }
  finally { image.close(); }
}
