const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let calendarZone;
const today = () => new Date().toLocaleDateString("sv-SE",{timeZone:calendarZone});
function isClosed(day, reference=today()) {
  return !!day && day.slice(0,7) < reference.slice(0,7);
}
function blocked(day) {
  if (!isClosed(day)) return false;
  alert("Non è possibile modificare questo mese perché il cedolino è già stato generato.");
  return true;
}
function calendarStatus(v) {
  if(v.status==="Presente")return "Lavorato";
  if(v.status!=="Permesso")return v.status;
  const {leave,range}=leaveInfo(v);
  return leave && range ? "P"+leave+" - "+range.replaceAll(":00","").replaceAll("–","-") : "Permesso";
}
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
// Protocollo 2: entrata e uscita effettive. Il turno standard è 14–17.
// Legge anche i vecchi permessi con intervallo scritto nell'ultima riga.
const timeAt = h => String(h).padStart(2,"0")+":00";
const span = (a,b) => timeAt(a)+"–"+timeAt(b);
function attendance(start,end) {
  const a=Number(start.slice(0,2)), b=Number(end.slice(0,2));
  if(!start || !end || timeAt(a)!==start || timeAt(b)!==end || a<14 || b>17 || a>=b)
    throw Error("Scegli entrata e uscita tra le 14:00 e le 17:00, in ordine.");
  const parts=[];
  if(a>14) parts.push(span(14,a));
  if(b<17) parts.push(span(b,17));
  const leave=3-(b-a), range=parts.join(", ");
  return {start,end,range,leave,label:leave?"Permesso "+range+" ("+leave+" h)":""};
}
function leaveInfo(v) {
  const note=v.note||"";
  const basic={start:v.start,end:v.end,note,leave:0,range:""};
  if(v.status!=="Permesso")return basic;
  const old=/(?:^|\n)Permesso (\d\d):00–(\d\d):00 \((\d+) h\)$/.exec(note);
  if(old && v.start==="14:00" && v.end==="17:00" &&
      +old[1]>=14 && +old[2]<=17 && +old[2]>+old[1] && +old[2]-+old[1]===+old[3]){
    const a=+old[1],b=+old[2];
    return {...basic,start:a===14?timeAt(b):v.start,end:b===17?timeAt(a):v.end,
      range:span(a,b),leave:b-a,note:note.slice(0,old.index),split:a!==14&&b!==17||b-a===3};
  }
  try {
    const actual=attendance(v.start,v.end);
    if(v.planned===180 && actual.leave){
      const suffix=actual.label;
      return {...actual,note:note===suffix?"":note.endsWith("\n"+suffix)?note.slice(0,-suffix.length-1):note};
    }
  } catch { /* Turni storici fuori dalla fascia ordinaria. */ }
  return basic;
}
function worked(v) {
  if(!["Presente","Permesso"].includes(v.status))return 0;
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  const x=leaveInfo(v);
  return x.split ? 180-60*x.leave : minutes(x.end)-minutes(x.start);
}
function leaveMinutes(v) { return leaveInfo(v).leave*60; }
function equivalentDay(heads) {
  if(heads.length===1)return heads[0].value;
  const v=heads[0]?.value;
  if(!v || v.status!=="Permesso")return null;
  const info=leaveInfo(v);
  if(!info.leave)return null;
  const fields=["day","site","status","start","end","planned","holiday"];
  for(const {value:w} of heads.slice(1)){
    if(!w || !fields.every(k=>w[k]===v[k]))return null;
    const other=leaveInfo(w);
    if(other.range!==info.range || other.leave!==info.leave || other.note!==info.note)return null;
  }
  return heads.map(x=>x.value).find(w=>w.note!==info.note)||v;
}
const leaveMarkup='<section data-cherry-leave hidden style="grid-template-columns:1fr 1fr;gap:12px;margin:12px 0"><label>Entrata<select aria-label="Entrata" style="width:100%"></select></label><label>Uscita<select aria-label="Uscita" style="width:100%"></select></label><output style="grid-column:1/-1;font-size:15px;line-height:1.4" aria-live="polite"></output></section>';
function leaveFields(root,status,initial){
  const box=root.querySelector("[data-cherry-leave]");
  const [a,b]=box.querySelectorAll("select"),out=box.querySelector("output");
  a.replaceChildren();
  b.replaceChildren();
  for(const h of [14,15,16])a.add(new Option(timeAt(h),timeAt(h)));
  for(const h of [15,16,17])b.add(new Option(timeAt(h),timeAt(h)));
  a.value=initial.split?"":initial.start||"14:00";
  b.value=initial.split?"":initial.end||"17:00";
  function refresh(){
    const on=status.value==="Permesso";
    box.hidden=!on;
    box.style.display=on?"grid":"none";
    a.required=b.required=on;
    a.disabled=b.disabled=!on;
    if(!on)return;
    for(const opt of b.options)opt.disabled=opt.value<=a.value;
    try{
      const t=attendance(a.value,b.value);
      out.textContent=(3-t.leave)+" h lavorate · "+(t.label||"Nessun permesso, salva come Presente");
    }catch(e){out.textContent=initial.split?"Permesso già registrato: "+initial.range+". Seleziona un turno continuo solo per sostituirlo.":e.message}
  }
  a.onchange=()=>{if(b.value<=a.value)b.value=timeAt(parseInt(a.value,10)+1);refresh()};
  b.onchange=refresh;
  refresh();
  return {refresh,apply(v){
    if(v.status!=="Permesso")return;
    const t=attendance(a.value,b.value);
    Object.assign(v,{start:t.start,end:t.end,planned:180,status:t.leave?"Permesso":"Presente"});
    v.note=[v.note,t.label].filter(Boolean).join("\n");
    if(v.note.length>300){
      const limit=300-t.label.length-1;
      throw Error("Accorcia la nota a un massimo di "+limit+" caratteri per aggiungere il permesso.");
    }
  }};
}
function closeOnBackdrop(dialog) {
  function outside(e) {
    if(e.target!==dialog)return false;
    const r=dialog.getBoundingClientRect();
    return e.clientX<r.left || e.clientX>=r.right || e.clientY<r.top || e.clientY>=r.bottom;
  }
  let pressed=false;
  dialog.onpointerdown=e=>{pressed=outside(e)};
  dialog.onpointercancel=()=>{pressed=false};
  dialog.onclick=e=>{
    if(pressed && outside(e))dialog.close();
    pressed=false;
  };
}

const hours = (m) =>
  Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
const shift = (day, n) => {
  const d = new Date(day + "T12:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = (d) => new Date(d + "T12:00Z").getUTCDay();
const dateLabel = (d) =>
  new Date(d + "T12:00Z").toLocaleDateString("it-IT", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const summary = (v) =>
  v
    ? [
        v.day,
        v.site,
        v.status,
        v.start,
        v.end,
        hours(v.planned) + " previste",
        v.holiday && "Festività: " + v.holiday,
        v.note,
      ].filter(Boolean).join(" · ")
    : "Eliminata";
const states = [
  "Prevista",
  "Presente",
  "Permesso",
  "Ferie",
  "Assente",
  "Festività",
  "Riposo",
];
const totals = (a) => {
  const sum = (f) => a.reduce((n, v) => n + f(v), 0);
  return {
    worked: sum(worked),
    planned: sum((v) => v.planned),
    absent: sum((v) => +(v.status === "Assente")),
    leave: sum((v) => +(v.status === "Ferie")),
  };
};
// Group reads by HA connection so a dashboard full of cards shares one request.
const sources = new WeakMap();
function request(h, extra) {
  const key = h.connection || h;
  const mutation = Object.keys(extra).length > 0;
  const previous = sources.get(key);
  if (!mutation && previous && performance.now() - previous.at < 3000)
    return previous.promise;
  const promise = h.callWS({ type: "presenze_pulizie/registro", ...extra });
  if (!mutation) sources.set(key, { promise, at: performance.now() });
  else sources.delete(key);
  return promise;
}
class Register extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.month = today().slice(0, 7);
    this.shadowRoot.innerHTML = `<style>
    :host{display:block;height:100%;overflow:auto;background:#181624;color:#f7f4ff;font:15px/1.45 system-ui;color-scheme:dark;--line:#393549;font-variant-numeric:tabular-nums}
    *{box-sizing:border-box}header,nav,footer,.line,section{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    header{padding:10px 18px;font-size:19px;border-bottom:1px solid var(--line);font-weight:650}header span{color:#ffabc5}
    main{max-width:980px;margin:auto;padding:22px 20px 70px}
    button,input,textarea,select{font:inherit;color:inherit;background:#262237;border:1px solid #49445f;border-radius:8px;padding:9px 12px;min-width:0;max-width:100%}
    button,summary{cursor:pointer;font-weight:600}button:hover{background:#39324d}button:disabled{opacity:.5}
    button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #ffabc5}
    .primary{color:#251329;background:#ffabc5;border-color:transparent}.primary:hover{background:#ffd3df}
    #menu,.tabs button{background:transparent;border:none}#menu{font-size:20px;padding:3px}
    nav, .line{justify-content:space-between}.tabs{gap:0;justify-content:start;border-bottom:1px solid var(--line);margin:18px 0}
    .tabs button{color:#c3bdd5;border-radius:0;padding:12px 14px;border-bottom:3px solid transparent}
    .tabs button[aria-pressed=true]{color:#ffabc5;border-color:currentColor}
    small,label{display:block;color:#c3bdd5;font-size:14px}small{font-weight:400}
    section{margin:18px 0;gap:24px}strong{display:block;font-size:23px}
    .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}
    .stats strong{font-size:clamp(18px,3vw,26px)}.stats div:first-child strong{color:#ffabc5}
    .entry{display:grid;width:100%;grid-template-columns:95px 1fr 1.25fr 1fr 18px;gap:8px;align-items:center;text-align:left;border:none;border-bottom:1px solid var(--line);border-radius:0;padding:12px;font-weight:450;background:#211e31;overflow-wrap:anywhere}
    .entry:nth-child(odd){background:#252236}.entry:hover{background:#353048}.entry.today{box-shadow:inset 4px 0 #ffabc5}
    .entry small{grid-column:2/-1}.entry b{font-weight:600}.entry span:nth-child(2){color:#aaceff}
    .entry i{font-style:normal;color:#b6b0cc}.entry .s1,.entry .s2{color:#88e6bd}.entry .s3,.entry .s4,.entry .s5,.danger{color:#ffabc5}
    .entry .s0{color:#d9d3ea}.legend{background:#402537!important;font-size:13px;font-weight:600;color:#ffccdd}
    .line,details{padding:15px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
    .line div{flex:1;min-width:140px}details{margin-top:24px}code{overflow-wrap:anywhere;user-select:all}
    dialog{margin:auto;color:inherit;background:#201d30;border-radius:16px;border:1px solid var(--line);width:min(490px,96vw);max-height:94dvh;padding:20px;overflow:auto}dialog::backdrop{background:#0e0b19bb}
    h2{margin:0 0 14px;font-size:21px}p{overflow-wrap:anywhere}label{margin:10px 0}
    input,textarea,select{display:block;width:100%;color:#fff;font-size:16px}input[type=month]{width:auto}
    form section{padding:0;margin:0;gap:10px}section label{flex:1;min-width:120px}footer{margin-top:16px;justify-content:flex-end}
    #status{margin-left:auto;font-size:12px}#status.ok{color:#88e6bd}.alert{border-left:3px solid #ffabc5;padding:12px;margin:12px 0}
    @media(max-width:640px){main{padding:14px 10px 60px}.tabs button{padding:12px 8px;font-size:14px}.stats{grid-template-columns:1fr 1fr;padding-left:8px}.entry{grid-template-columns:68px 1fr 1fr 12px;font-size:14px;gap:4px;padding:10px}.entry b{grid-row:1/3}.entry span:nth-child(4){font-size:12px;color:#bdb6d2}.entry span:nth-child(5){grid-column:4;grid-row:1/3}.entry small{font-size:12px}.legend{display:none}header{gap:8px;padding:10px}#status{max-width:45%;text-align:right}nav{gap:6px}nav button,nav input{padding:9px 6px;font-size:14px}nav input{max-width:55%}}
    :host{container-type:inline-size}
    [hidden]{display:none!important}
    :host([card]){height:auto;overflow:visible;border-radius:var(--ha-card-border-radius,16px)}
    :host([card]) main{padding:14px}
    :host([card]) header{font-size:16px;padding:12px 14px}
    :host([card]) #menu,:host([card]) .tabs{display:none}
    .bar,.modes{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .modes{margin:8px 0 15px}
    .bar button,.modes button{min-height:40px;padding:7px 11px;font-size:14px}
    #prev,#next{font-size:21px;padding:2px 12px}
    #month{width:166px;max-width:100%;padding:7px}
    .modes [aria-pressed=true]{color:#ffcbde;background:#47283d;border-color:#94516b}
    #only{margin-left:auto}
    .cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;text-align:center}
    .cal>small{font-size:12px;padding:4px 0}
    .cell{padding:8px;display:flex;flex-direction:column;align-items:stretch;text-align:left;gap:4px;line-height:1.28;min-height:92px;border:1px solid transparent;background:#262237;color:#f4efff;position:relative}
    .cell b{font-size:16px}.cell span,.cell small{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit}
    .cell small{font-weight:400;font-size:12px}.cell.permission small,.cell.done small{white-space:normal;overflow-wrap:anywhere;font-weight:600}
    .cell.blue{background:#183c50;color:#a6eaff}.cell.gold{background:#51351f;color:#ffdca5}
    .cell.leave{background:#43253a;color:#ffc2dc}.cell.rest,.cell.empty{background:#211e2c;color:#b9b2ca}
    .cell.empty{background:transparent;border:1px dashed #40394e}
    .cell[aria-current=date]{outline:2px solid #fff4f8;outline-offset:-2px}
    .cell:hover{border-color:currentColor}.cell.done b:after{content:" ✓";color:#92efcb}
    .cell.muted{opacity:.42}.cell.muted:hover,.cell.muted:focus{opacity:1}
    .key{margin-top:12px;font-size:12px;color:#cfc7dd}
    .daytile{display:block;width:100%;text-align:left;padding:14px;overflow-wrap:anywhere}
    .daytile strong{color:#ffcbde}
.cal .vacation,.entry.vacation,.book .vacation{background:#562638!important;color:#ffd2dd!important;border-color:#cf667f99!important}.cal .holiday,.entry.holiday,.book .holiday{background:#40191f!important;color:#ffbabb!important;border-color:#b74a5199!important}.cal .permission,.entry.permission,.book .permission{background:#723633!important;color:#ffe1d9!important;border-color:#e7887899!important}.entry.vacation .s3,.entry.holiday .s5,.entry.permission .s2{color:inherit}.cherryDocs{padding:14px 16px;margin:12px 0;border-radius:16px;background:#272338;color:#f9f2fa;font:inherit}.cherryDocs>h3{margin:0 0 14px;font-size:16px;font-weight:600}.cherryDocs p{font-size:15px;line-height:1.4;margin:8px 0}.cherryDocs .files{display:flex;flex-wrap:wrap;gap:8px}.cherryDocs .files a{flex:1;display:grid;place-items:center;min-height:44px;background:#413750;border:1px solid #aa91c866;border-radius:12px;text-align:center;text-decoration:none;padding:0 12px;color:#f8eaff;font-size:15px;font-weight:600}.cherryDocs .files a:first-child{background:#54364b;color:#ffe1ef}
    #error:empty{margin:0}#list{overflow-wrap:anywhere}
    @container(max-width:640px){
      .cal{gap:3px}.cell{min-height:68px;padding:6px 1px;text-align:center;gap:3px;border-radius:6px}
      .cell b{font-size:14px}.cell span{font-size:clamp(9px,2.7cqw,12px)}.cell small{font-size:10px}
      .cell .short{display:block}.cell .long{display:none}
      .stats{grid-template-columns:1fr 1fr}.bar{gap:4px}.bar button{padding:6px}
      #month{width:150px;font-size:14px}#add{font-size:13px}
      .entry{grid-template-columns:68px 1fr 1fr 12px;font-size:14px;gap:4px;padding:10px}.entry b{grid-row:1/3}.entry span:nth-child(4){font-size:12px;color:#bdb6d2}.entry span:nth-child(5){grid-column:4;grid-row:1/3}.entry small{font-size:12px}.legend{display:none}
    }
    @container(min-width:641px){.cell .short{display:none}}
    @container(max-width:355px){.bar #add{display:none}.modes button{padding:5px 7px;font-size:13px}.cell b{font-size:12px}.cell small{font-size:9px}}
    .picker{position:relative;margin:0;color:#ffe1ee;font-size:16px;font-weight:650;cursor:pointer}
    .picker span{display:inline-block}.picker span:first-letter{text-transform:uppercase}
    .picker #month{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;max-width:none}
    .picker #month::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
    .picker:focus-within{outline:2px solid #ffc1dc}
    .bar{justify-content:flex-start}.bar #now{margin-left:auto}
    .bar .picker{min-width:145px;text-align:center}
    .cell.muted span,.cell.muted small{visibility:hidden}
    @container(max-width:640px){
      .bar{justify-content:space-between}.bar #now{margin-left:0}
      .bar .picker{min-width:0;font-size:15px}
      .tabs{margin:8px 0}.tabs button{padding:9px 7px;font-size:14px}
      .modes{margin:10px 0}.modes button{min-height:36px}
      .stats{grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;padding:0;margin:12px 0 0}
      .stats small{font-size:11px}.stats strong{font-size:16px}
      .stats+p{margin:8px 0;font-size:13px}
      .cell{min-height:59px}.cal{gap:3px}
      .stats div{display:flex;flex-direction:column;justify-content:space-between}
    }
    @container(max-width:355px){.bar #add{display:inline-block}.picker{font-size:13px!important}.stats{grid-template-columns:1fr 1fr}}
    </style>
    <header><button id="menu" aria-label="Menu">☰</button><span>Cherry 🍒</span><small id="status">Apertura registro…</small></header>
    <main><nav class="bar"><button id="prev" aria-label="Mese precedente">‹</button><label class="picker"><span></span><input id="month" type="month" aria-label="Mese" required></label><button id="next" aria-label="Mese successivo">›</button><button id="now">Oggi</button><button class="primary" id="add" disabled>＋ Giornata</button></nav>
    <nav class="tabs"><button>Calendario</button><button>Settimane</button><button>Riepilogo</button></nav>
    <div class="modes"><button id="grid">Mese</button><button id="agenda">Elenco</button><button id="only">Solo turni</button></div>
    <p id="error" class="danger" role="alert"></p><div id="list"></div>
    <footer id="tools"><button id="csv">Esporta CSV</button></footer><details hidden><summary>Sincronizzazione NetBird</summary><p id="info"></p><small>La tua chiave pubblica</small><code id="key"></code>
    <label>Chiave pubblica dell’altro nodo<input id="peer" maxlength="64" autocomplete="off"></label>
    <small>Confrontate le chiavi prima di abbinarvi. Si condivide l’intero registro, comprese le revisioni precedenti.</small>
    <footer><button id="off">Scollega</button><button id="pair" class="primary">Abbina</button></footer></details></main>
    <dialog><form><h2></h2><label>Data<input name="day" type="date" required></label>
    <section><label>Sede<input name="site" maxlength="60" list="sites"><datalist id="sites"></datalist></label><label>Stato<select name="status">${states.map((x) => "<option>" + x + "</option>").join("")}</select></label></section>
    <section><label>Entrata<input name="start" type="time"></label><label>Uscita<input name="end" type="time"></label></section>
    ${leaveMarkup}
    <label>Ore previste<input name="planned" type="number" step="any" min="0" max="24" required></label>
    <label>Festività<input name="holiday" maxlength="100"></label>
    <label>Note<textarea name="note" maxlength="300"></textarea></label><p class="danger" role="alert"></p>
    <footer><button type="button" class="danger" id="delete">Elimina</button><button type="button" id="cancel">Annulla</button><button class="primary">Salva</button></footer></form></dialog>`;
    this.q = (s) => this.shadowRoot.querySelector(s);
    const q = this.q;
    q("#menu").onclick = () =>
      this.dispatchEvent(
        new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }),
      );
    q("#month").value = this.month;
    q("#month").onchange = (e) => {
      this.month = /^[0-9]{4}-(0[1-9]|1[012])$/.test(e.target.value)
        ? e.target.value
        : this.month;
      e.target.value = this.month;
      this.draw();
    };
    q("#add").onclick = () => this.edit("", []);
    q("#cancel").onclick = () => q("dialog").close();
    q("#delete").onclick = () => {
      if (confirm("Eliminare questa presenza?")) this.save(null);
    };
    this.tab = 0;
    this.grid = true;
    this.only = false;
    const go = (m) => {
      q("#month").value = this.month = m;
      this.draw();
    };
    q("#prev").onclick = () => go(shift(this.month + "-01", -1).slice(0, 7));
    q("#next").onclick = () => go(shift(this.month + "-28", 4).slice(0, 7));
    q("#now").onclick = () => go(today().slice(0, 7));
    q("#grid").onclick = () => {
      this.grid = true;
      this.draw();
    };
    q("#agenda").onclick = () => {
      this.grid = false;
      this.draw();
    };
    q("#only").onclick = () => {
      this.only = !this.only;
      this.draw();
    };
    q("#csv").onclick = () => this.exportCSV();
    this.shadowRoot.querySelectorAll(".tabs button").forEach(
      (b, i) =>
        (b.onclick = () => {
          this.tab = i;
          this.draw();
        }),
    );
    const f = q("form").elements;
    closeOnBackdrop(q("dialog"));
    f.status.onchange = () => {
      const rest = ["Riposo", "Festività"].includes(f.status.value);
      for (const field of [f.start, f.end, f.site]) field.required = !rest;
      for (const field of [f.start, f.end, f.planned]) field.disabled = rest;
      if (!rest) {
        // Preserve explicit zero hours on existing shifts.
        if (f.planned.value === "" || (!f.start.value && !f.end.value && f.planned.value === "0"))
          f.planned.value = "3";
        f.start.value ||= "14:00";
        f.end.value ||= "17:00";
      }
      const permission=f.status.value==="Permesso";
      for(const field of [f.planned,f.holiday]) {
        field.parentElement.hidden=permission;
        field.parentElement.style.display=permission?'none':'';
      }
      f.start.parentElement.parentElement.hidden=permission;
      f.start.parentElement.parentElement.style.display=permission?"none":"";
      for(const field of [f.start,f.end,f.planned]) field.disabled=rest||permission;
      this.leave?.refresh();
    };
    q("form").onsubmit = (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.target));
      v.site = v.site.trim();
      v.planned = Math.round(Number(v.planned || 0) * 60);
      if (v.status === "Permesso") {
        if(!v.site){q("form p").textContent="Seleziona la sede.";return;}
      } else if (f.start.disabled) {
        v.start = v.end = "";
        v.site = "";
      } else if (v.start >= v.end || !v.site) {
        q("form p").textContent = "Verifica sede e orari di entrata e uscita.";
        return;
      }
      try { this.leave.apply(v); } catch (error) { q("form p").textContent=error.message; return; }
      this.save(v);
    };
    q("#pair").onclick = () => {
      const pair = q("#peer").value.trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(pair) || pair === this.data.public) {
        q("#error").textContent =
          "Verifica la chiave pubblica dell’altro nodo.";
        return;
      }
      if (
        confirm("Condividere tutte le presenze e le revisioni con questo nodo?")
      )
        this.load({ pair });
    };
    q("#off").onclick = () => {
      if (
        confirm(
          "Interrompere gli scambi? Le copie già ricevute rimangono su entrambi i nodi.",
        )
      )
        this.load({ pair: "" });
    };
  }
  set hass(h) {
    calendarZone = h.config?.time_zone;
    this.h = h;
    if (this.isConnected && !this.timer) this.start();
  }
  refresh = (event) => {
    if (event.detail !== this && this.h && !this.busy && !this.q("dialog").open)
      this.load();
  };
  connectedCallback() {
    window.addEventListener("cherry-updated", this.refresh);
    if (this.h && !this.timer) this.start();
  }
  disconnectedCallback() {
    window.removeEventListener("cherry-updated", this.refresh);
    clearInterval(this.timer);
    this.timer = null;
  }
  start() {
    this.load();
    this.timer = setInterval(() => {
      if (!document.hidden && !this.busy && !this.q("dialog").open) this.load();
    }, 12000);
  }
  async load(extra = {}) {
    const q = this.q,
      seq = (this.seq = (this.seq || 0) + 1);
    try {
      const data = await request(this.h, extra);
      if (Object.keys(extra).length) {
        sources.delete(this.h.connection || this.h);
        window.dispatchEvent(
          new CustomEvent("cherry-updated", { detail: this }),
        );
      }
      if (seq !== this.seq) return;
      if (!this.data || this.data.peer !== data.peer)
        q("#peer").value = data.peer;
      const redraw =
        !this.data ||
        this.renderDate !== today() ||
        Object.keys(data.rows).length !== Object.keys(this.data.rows).length ||
        Object.keys(data.rows).some(id => {
          const prev=this.data.rows[id], next=data.rows[id];
          return !prev || prev.length!==next.length || next.some((head,i)=>head.id!==prev[i].id);
        });
      this.data = data;
      if ((!this.kind || this.kind==="calendar") && !q(".cherryDocs")) {
        const folder=data.document_folder || this.h.states?.["sensor.cherry_documenti"]?.state;
        if (/^[A-Za-z0-9_-]{10,100}$/.test(folder||"")) {
          q("#tools").insertAdjacentHTML("beforebegin",'<section class="cherryDocs"><h3>Documenti</h3><div class="files"><a href="FOLDER" target="_blank" rel="noopener noreferrer">Apri cartella Drive ↗</a></div><p>Per aggiungere un documento, scegli Nuovo o + in Drive e carica il file.</p></section>'.replaceAll("FOLDER","https://drive.google.com/drive/folders/"+folder));
        }
      }
      q("#error").textContent = "";
      q("#add").disabled = false;
      q("details:not([data-cr])").hidden =
        !!this.kind && this.kind !== "calendar" && this.kind !== "sync";
      q("#key").textContent = data.public;
      q("#off").hidden = !data.peer;
      q("#info").textContent = "Nodo remoto " + data.ip + " · TCP 18764";
      const last = data.last
        ? new Date(data.last * 1000).toLocaleString("it-IT")
        : "mai";
      q("#status").textContent = data.peer
        ? (data.error ? data.error + " · " : "") +
          "Ultimo scambio confermato: " +
          last
        : "Solo locale";
      q("#status").className =
        data.peer && !data.error && Date.now() - data.last * 1000 < 90000
          ? "ok"
          : "";
      if (redraw) this.draw();
      return true;
    } catch (e) {
      q(q("dialog").open ? "form p" : "#error").textContent =
        e.message || "Registro non raggiungibile. Riprova.";
      return false;
    }
  }
  edit(row, versions, value = versions[0]?.value) {
    if(blocked(value?.day || this.month))return;
    this.entry = { row, parents: versions.map((x) => x.id) };
    const q = this.q,
      f = q("form");
    f.reset();
    q("form p").textContent = "";
    q("h2").textContent = row ? "Modifica giornata" : "Nuova giornata";
    const v = equivalentDay(versions) || value || {
      day: today().startsWith(this.month) ? today() : this.month + "-01",
      status: "Prevista",
      start: "14:00",
      end: "17:00",
      planned: 180,
    };
    for (const k of [
      "day",
      "site",
      "status",
      "start",
      "end",
      "holiday",
      "note",
    ])
      f.elements[k].value = v[k] || "";
    f.elements.day.readOnly = !!row;
    f.elements.planned.value = v.planned / 60;
    const info=leaveInfo(v);
    f.elements.note.value=info.note;
    if(v.status==="Permesso"){
      f.elements.start.value="14:00";
      f.elements.end.value="17:00";
    }
    if(this.data.convalida_automatica && row && versions.length===1 && v.status==="Prevista" && v.day<today() &&
       v.planned>0 && !v.holiday &&
       !this.data.exclusions?.some(p=>p.sede===v.site && p.dal<=v.day && v.day<=p.al))
      f.elements.status.value="Presente";
    this.leave=null;
    f.elements.status.onchange();
    this.leave=leaveFields(f,f.elements.status,info);
    q("#delete").hidden = !row;
    q("dialog").showModal();
  }
  async save(value) {
    if (this.busy) return;
    if (blocked(value?.day) || this.data.rows[this.entry.row]?.some(x=>blocked(x.value?.day))) return;
    this.busy = true;
    const entry = this.entry;
    if (await this.load({ save: { ...entry, value } })) {
      if (value) this.q("#month").value = this.month = value.day.slice(0, 7);
      this.q("dialog").close();
      this.draw();
    }
    this.busy = false;
  }
  openDay(day, v) {
    if(blocked(day))return;
    if (v) this.edit(v.id, this.data.rows[v.id],equivalentDay(this.data.rows[v.id]));
    else if (Object.values(this.data.rows).some(a=>a.length>1&&a.some(h=>h.value?.day===day))) {
      const row = Object.entries(this.data.rows).find(([,a])=>a.some(h=>h.value?.day===day));
      const dlg=this.q("dialog");
      const form=this.q("form");
      const box=document.createElement("section");
      box.style.cssText="display:grid;gap:12px;padding:14px";
      box.textContent="Scegli la versione da modificare. Solo Salva conferma la scelta.";
      form.hidden=true;form.style.display="none";
      const clear=()=>{box.remove();form.hidden=false;form.style.display=""};
      dlg.addEventListener("close",clear,{once:true});
      for (const head of row[1]) {
        const val=head.value;
        if(!val)continue;
        const btn=document.createElement("button");
        btn.textContent=summary(val);
        btn.onclick=()=>{dlg.close();clear();this.edit(row[0],row[1],val)};
        box.append(btn);
      }
      const cancel=document.createElement("button");cancel.textContent="Annulla";
      cancel.onclick=()=>dlg.close();box.append(cancel);
      dlg.append(box);dlg.showModal();
    }
    else {
      this.edit("", []);
      this.q("form").elements.day.value = day;
    }
  }
  calendar(block, month, sites) {
    const cal = document.createElement("div");
    cal.className = "cal";
    cal.innerHTML = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"]
      .map((x) => "<small>" + x + "</small>")
      .join("");
    const start = this.month + "-01",
      map = new Map(month.map((v) => [v.day, v]));
    for (let d = start; d.slice(0, 7) === this.month; d = shift(d, 1)) {
      const v = map.get(d),
        el = document.createElement("button"),
        i = states.indexOf(v?.status),
        job = i >= 0 && i < 3;
      el.className =
        "cell " +
        (!v
          ? "empty"
          : job
            ? sites.indexOf(v.site) % 2
              ? "blue"
              : "gold"
            : i === 6
              ? "rest"
              : "leave");
      if(v?.status==="Permesso")el.classList.add("permission");
      if(v?.status==="Ferie")el.classList.add("vacation");
      if(v?.status==="Festività")el.classList.add("holiday");
      if (this.only && !job) el.classList.add("muted");
      if (i === 1 || i === 2) el.classList.add("done");
      if (d === start)
        el.style.gridColumn = (((weekday(d) + 6) % 7) + 1).toString();
      if (d === today()) el.setAttribute("aria-current", "date");
      el.dataset.day = d;
      const name = job ? v.site : v?.status || "＋",
        label = v
          ? [v.site, calendarStatus(v), v.holiday]
              .filter(Boolean)
              .join(" · ")
          : "Nuova giornata";
      el.title = dateLabel(d) + " · " + label;
      el.setAttribute("aria-label", el.title);
      const short = i===2 ? calendarStatus(v) : ["Prev.", "Lavorato"][i] || "";
      el.innerHTML =
        "<b>" +
        Number(d.slice(-2)) +
        "</b><span>" +
        esc(name) +
        '</span><small class="long">' +
        esc(job ? calendarStatus(v) : v?.holiday || v?.site || "") +
        '</small><small class="short">' +
        esc(short) + "</small>";
      el.onclick = () => this.openDay(d, v);
      cal.append(el);
    }
    block.append(cal);
    const key = document.createElement("p");
    key.className = "key";
    key.textContent =
      "✓ Ore registrate · ＋ Aggiungi giornata" +
      (this.only ? " · Giorni senza turno attenuati" : "");
    block.append(key);
  }
  exportCSV() {
    if (!this.exportRows) return;
    const quote = (s) => {
      let v = String(s);
      if (/^[\s]*[=+@-]/.test(v)) v = "'" + v;
      return '"' + v.replaceAll('"', '""') + '"';
    };
    const lines = this.exportRows.map((v) =>
      [
        v.day.split("-").reverse().join("/"),
        v.site,
        v.status,
        v.start,
        v.end,
        v.planned / 60,
        worked(v) / 60,
        v.holiday,
        v.note,
      ]
        .map(quote)
        .join(";"),
    );
    const url = URL.createObjectURL(
      new Blob(
        [
          "\ufeffData;Sede;Stato;Entrata;Uscita;Ore previste;Ore lavorate;Festività;Note\r\n" +
            lines.join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Cherry-presenze.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  draw() {
    if (!this.data) return;
    this.renderDate = today();
    const q = this.q;
    q(".picker span").textContent = new Date(
      this.month + "-01T12:00Z",
    ).toLocaleDateString("it-IT", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    q(".bar").hidden = ["today", "sync"].includes(this.kind);
    q("#add").hidden = !!this.tab || this.grid;
    q(".modes").hidden = !!this.tab || ["today", "sync"].includes(this.kind);
    q("#grid").setAttribute("aria-pressed", this.grid);
    q("#agenda").setAttribute("aria-pressed", !this.grid);
    q("#only").setAttribute("aria-pressed", this.only);
    q("#tools").hidden = !!this.kind && this.kind !== "calendar";
    this.shadowRoot
      .querySelectorAll(".tabs button")
      .forEach((b, i) => b.setAttribute("aria-pressed", i === this.tab));
    const list = this.q("#list"),
      all = Object.entries(this.data.rows);
    const rows = all
      .filter(([, a]) => equivalentDay(a))
      .map(([id, a]) => ({ ...equivalentDay(a), id }))
      .sort((a, b) => a.day.localeCompare(b.day));
    const sites = [...new Set(rows.map((v) => v.site).filter(Boolean))].sort();
    this.q("#sites").innerHTML = sites
      .map((s) => '<option value="' + esc(s) + '"></option>')
      .join("");
    const year = this.month.slice(0, 4),
      month = rows.filter((v) => v.day.startsWith(this.month)),
      annual = rows.filter((v) => v.day.startsWith(year));
    const scope = this.tab === 2 ? annual : month,
      t = totals(scope);
    list.innerHTML = "";
    this.exportRows = rows;
    if (this.kind === "sync") {
      q("details:not([data-cr])").open = true;
      return;
    }
    for (const [id, a] of all.filter(([, a]) => a.length > 1 && !equivalentDay(a))) {
      const box = document.createElement("article");
      box.className = "alert";
      box.innerHTML = "<b>Conflitto · giornata esclusa dai totali</b>";
      for (const x of a) {
        const line = document.createElement("div");
        line.className = "line";
        line.innerHTML =
          "<div>" + esc(summary(x.value)) + "</div><button>Mantieni</button>";
        line.querySelector("button").onclick = () => {
          if (a.some(head=>blocked(head.value?.day))) return;
          if (confirm("Confermare questa versione?")) {
            this.entry = { row: id, parents: a.map((y) => y.id) };
            this.save(x.value);
          }
        };
        box.append(line);
      }
      list.append(box);
    }
    const block = document.createElement("div");
    list.append(block);
    if (this.kind === "today") {
      const d = today(),
        v = rows.find((v) => v.day === d);
      const el = document.createElement("button");
      el.className = "daytile";
      el.innerHTML =
        "<small>" +
        dateLabel(d) +
        "</small><strong>" +
        esc(v?.site || v?.holiday || v?.status || "Aggiungi giornata") +
        "</strong>" +
        (v
          ? esc(
              [calendarStatus(v), leaveInfo(v).note]
                .filter(Boolean)
                .join(" · "),
            )
          : "");
      el.onclick = () => this.openDay(d, v);
      block.append(el);
      return;
    }
    const stats = [
      ["Ore lavorate", hours(t.worked)],
      ["Ore di permesso", hours(scope.reduce((n,v)=>n+leaveMinutes(v),0))],
      ["Ore previste", hours(t.planned)],
      ["Ferie", t.leave + " gg"],
      ["Assenze", t.absent + " gg"],
    ];
    const split = (a) =>
      sites
        .map(
          (s) =>
            esc(s) +
            " · " +
            hours(totals(a.filter((v) => v.site === s)).worked),
        )
        .join(" &nbsp; / &nbsp; ");
    block.innerHTML =
      (this.tab === 2 ? "<h2>Anno " + esc(year) + "</h2>" : "") +
      '<div class="stats">' +
      stats
        .map(
          ([label, value]) =>
            "<div><small>" +
            label +
            "</small><strong>" +
            value +
            "</strong></div>",
        )
        .join("") +
      "</div><p>" +
      split(scope) +
      "</p>";
    if (!this.tab) {
      if (this.grid) {
        this.calendar(block, month, sites);
        return;
      }
      const visible = month.filter(
        (v) => !this.only || states.indexOf(v.status) < 3,
      );
      if (!visible.length) {
        block.insertAdjacentHTML(
          "beforeend",
          "<p>Nessuna giornata registrata per il mese.</p>",
        );
        return;
      }
      block.insertAdjacentHTML(
        "beforeend",
        '<div class="entry legend"><b>Giorno</b><span>Sede</span><i>Stato</i><span>Ore effettive</span></div>',
      );
      for (const v of visible) {
        const el = document.createElement("button");
        el.className = "entry" + (v.status==="Permesso"?" permission":"") + (v.status==="Ferie"?" vacation":v.status==="Festività"?" holiday":"") + (v.day === today() ? " today" : "");
        const note = [v.holiday, leaveInfo(v).note].filter(Boolean).map(esc).join(" · ");
        el.innerHTML =
          "<b>" +
          ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"][weekday(v.day)] +
          " " +
          esc(v.day.slice(-2)) +
          "</b><span>" +
          esc(v.site || "—") +
          '</span><i class="s' +
          states.indexOf(v.status) +
          '">' +
          esc(calendarStatus(v)) +
          "</i><span>" +
          hours(worked(v)) +
          "</span><span>›</span>" +
          (note ? "<small>" + note + "</small>" : "");
        el.onclick = () => this.openDay(v.day, v);
        block.append(el);
      }
    } else {
      const period = (name, a) => {
        const x = totals(a);
        block.insertAdjacentHTML(
          "beforeend",
          '<div class="line"><div><b>' +
            esc(name) +
            "</b><small>" +
            split(a) +
            "</small></div><div>" +
            hours(x.worked) +
            " su " +
            hours(x.planned) +
            " previste<small>Ferie " +
            x.leave +
            " gg · Assenze " +
            x.absent +
            " gg</small></div></div>",
        );
      };
      if (this.tab === 1) {
        block.insertAdjacentHTML(
          "beforeend",
          "<small>Totali mensili in alto. Ogni settimana comprende anche i giorni registrati nei mesi vicini.</small>",
        );
        const d = this.month + "-01";
        for (
          let start = shift(d, -((weekday(d) + 6) % 7));
          start.slice(0, 7) <= this.month;
          start = shift(start, 7)
        ) {
          const end = shift(start, 6);
          period(
            dateLabel(start) + " – " + dateLabel(end),
            rows.filter((v) => v.day >= start && v.day <= end),
          );
        }
      } else
        for (let i = 1; i <= 12; i++)
          period(
            new Date(2020, i - 1, 1).toLocaleString("it-IT", { month: "long" }),
            annual.filter((v) => Number(v.day.slice(5, 7)) === i),
          );
    }
  }
}
if (!customElements.get("presenze-pulizie"))
  customElements.define("presenze-pulizie", Register);

const cards = [
  ["calendar", "Calendario", "Mese ed elenco modificabili", 0],
  ["week", "Settimane", "Ore settimanali per sede", 1],
  ["summary", "Riepilogo", "Totali annuali e mensili", 2],
  ["today", "Oggi", "Visualizza o modifica la giornata", 0],
  ["sync", "Sincronizzazione", "Abbina i due nodi NetBird", 0],
  ["calendario", "Calendario", "Compatibilità con la dashboard YAML", 0],
];
window.customCards = window.customCards || [];
for (const [suffix, label, description, tab] of cards) {
  const name = "cherry-" + suffix;
  if (customElements.get(name)) continue;
  class CherryCard extends Register {
    static getConfigForm() {
      const schema = [
        { name: "title", label: "Titolo", selector: { text: {} } },
      ];
      if (["calendar", "calendario"].includes(suffix))
        schema.push(
          {
            name: "view",
            label: "Vista iniziale",
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { label: "Mese", value: "month" },
                  { label: "Elenco", value: "list" },
                ],
              },
            },
          },
          {
            name: "only_shifts",
            label: "Solo turni",
            selector: { boolean: {} },
          },
        );
      return { schema };
    }
    static getStubConfig() {
      return { title: label };
    }
    setConfig(config) {
      this.kind = suffix === "calendario" ? "calendar" : suffix;
      this.setAttribute("card", "");
      this.tab = tab;
      this.grid = config.view !== "list";
      this.only = config.only_shifts === true;
      this.q("header span").textContent = config.title ?? label;
      if (this.data)
        this.q("details:not([data-cr])").hidden = !["sync", "calendar"].includes(this.kind);
      this.draw();
    }
    getCardSize() {
      return (
        { calendar: 12, week: 8, summary: 15, today: 3, sync: 6 }[this.kind] ||
        6
      );
    }
    getGridOptions() {
      return { columns: 12, rows: "auto", min_columns: 6 };
    }
  }
  customElements.define(name, CherryCard);
  if (suffix !== "calendario")
    window.customCards.push({
      type: name,
      name: "Cherry · " + label,
      description,
    });
}
