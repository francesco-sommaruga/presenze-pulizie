const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const today = () => new Date().toLocaleDateString("sv-SE");
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const worked = (v) =>
  ["Presente", "Permesso"].includes(v.status) ? mins(v.end) - mins(v.start) : 0;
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
    ? esc(
        [
          v.day,
          v.site,
          v.status,
          v.start,
          v.end,
          hours(v.planned) + " previste",
          v.holiday,
          v.note,
        ]
          .filter(Boolean)
          .join(" · "),
      )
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
    .entry{display:grid;width:100%;grid-template-columns:95px 1fr 1.25fr 1fr 1fr 18px;gap:8px;align-items:center;text-align:left;border:none;border-bottom:1px solid var(--line);border-radius:0;padding:12px;font-weight:450;background:#211e31;overflow-wrap:anywhere}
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
    @media(max-width:640px){main{padding:14px 10px 60px}.tabs button{padding:12px 8px;font-size:14px}.stats{grid-template-columns:1fr 1fr;padding-left:8px}.entry{grid-template-columns:68px 1fr 1fr 12px;font-size:14px;gap:4px;padding:10px}.entry b{grid-row:1/3}.entry span:nth-child(4),.entry span:nth-child(5){font-size:12px;color:#bdb6d2}.entry span:nth-child(6){grid-column:4;grid-row:1/3}.entry small{font-size:12px}.legend{display:none}header{gap:8px;padding:10px}#status{max-width:45%;text-align:right}nav{gap:6px}nav button,nav input{padding:9px 6px;font-size:14px}nav input{max-width:55%}}
    </style>
    <header><button id="menu" aria-label="Menu">☰</button><span>Cherry 🍒</span><small id="status">Apertura registro…</small></header>
    <main><nav><input id="month" type="month" aria-label="Mese" required><button class="primary" id="add" disabled>＋ Giornata</button></nav>
    <nav class="tabs"><button>Calendario</button><button>Settimane</button><button>Riepilogo</button></nav>
    <p id="error" class="danger" role="alert"></p><div id="list"></div>
    <details hidden><summary>Sincronizzazione NetBird</summary><p id="info"></p><small>La tua chiave pubblica</small><code id="key"></code>
    <label>Chiave pubblica dell’altro nodo<input id="peer" maxlength="64" autocomplete="off"></label>
    <small>Confrontate le chiavi prima di abbinarvi. Si condivide l’intero registro, comprese le revisioni precedenti.</small>
    <footer><button id="off">Scollega</button><button id="pair" class="primary">Abbina</button></footer></details></main>
    <dialog><form><h2></h2><label>Data<input name="day" type="date" required></label>
    <section><label>Sede<input name="site" maxlength="60" list="sites"><datalist id="sites"></datalist></label><label>Stato<select name="status">${states.map((x) => "<option>" + x + "</option>").join("")}</select></label></section>
    <section><label>Entrata<input name="start" type="time"></label><label>Uscita<input name="end" type="time"></label></section>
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
    this.shadowRoot.querySelectorAll(".tabs button").forEach(
      (b, i) =>
        (b.onclick = () => {
          this.tab = i;
          this.draw();
        }),
    );
    const f = q("form").elements;
    f.status.onchange = () => {
      const rest = ["Riposo", "Festività"].includes(f.status.value);
      for (const field of [f.start, f.end, f.site]) field.required = !rest;
      for (const field of [f.start, f.end, f.planned]) field.disabled = rest;
      if (!rest) {
        f.start.value ||= "14:00";
        f.end.value ||= "17:00";
        if (!Number(f.planned.value)) f.planned.value = "3";
      }
    };
    q("form").onsubmit = (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.target));
      v.site = v.site.trim();
      v.planned = Math.round(Number(v.planned || 0) * 60);
      if (f.start.disabled) {
        v.start = v.end = "";
        v.site = "";
      } else if (v.start >= v.end || !v.site) {
        q("form p").textContent = "Verifica sede e orari di entrata e uscita.";
        return;
      }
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
    this.h = h;
    if (this.isConnected && !this.timer) this.start();
  }
  connectedCallback() {
    if (this.h && !this.timer) this.start();
  }
  disconnectedCallback() {
    clearInterval(this.timer);
    this.timer = null;
  }
  start() {
    this.load();
    this.timer = setInterval(() => {
      if (!this.busy && !this.q("dialog").open) this.load();
    }, 12000);
  }
  async load(extra = {}) {
    const q = this.q,
      seq = (this.seq = (this.seq || 0) + 1);
    try {
      const data = await this.h.callWS({
        type: "presenze_pulizie/registro",
        ...extra,
      });
      if (seq !== this.seq) return;
      if (!this.data || this.data.peer !== data.peer)
        q("#peer").value = data.peer;
      this.data = data;
      q("#error").textContent = "";
      q("#add").disabled = false;
      q("details").hidden = false;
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
      this.draw();
      return true;
    } catch (e) {
      q(q("dialog").open ? "form p" : "#error").textContent =
        e.message || "Registro non raggiungibile. Riprova.";
      return false;
    }
  }
  edit(row, versions, value = versions[0]?.value) {
    this.entry = { row, parents: versions.map((x) => x.id) };
    const q = this.q,
      f = q("form");
    f.reset();
    q("form p").textContent = "";
    q("h2").textContent = row ? "Modifica giornata" : "Nuova giornata";
    const v = value || {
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
    f.elements.status.onchange();
    q("#delete").hidden = !row;
    q("dialog").showModal();
  }
  async save(value) {
    if (this.busy) return;
    this.busy = true;
    const entry = this.entry;
    if (await this.load({ save: { ...entry, value } })) {
      if (value) this.q("#month").value = this.month = value.day.slice(0, 7);
      this.q("dialog").close();
      this.draw();
    }
    this.busy = false;
  }
  draw() {
    if (!this.data) return;
    this.shadowRoot
      .querySelectorAll(".tabs button")
      .forEach((b, i) => b.setAttribute("aria-pressed", i === this.tab));
    const list = this.q("#list"),
      all = Object.entries(this.data.rows);
    const rows = all
      .filter(([, a]) => a.length === 1)
      .map(([id, a]) => ({ ...a[0].value, id }))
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
    for (const [id, a] of all.filter(([, a]) => a.length > 1)) {
      const box = document.createElement("article");
      box.className = "alert";
      box.innerHTML = "<b>Conflitto · giornata esclusa dai totali</b>";
      for (const x of a) {
        const line = document.createElement("div");
        line.className = "line";
        line.innerHTML =
          "<div>" + summary(x.value) + "</div><button>Mantieni</button>";
        line.querySelector("button").onclick = () => {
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
    const stats = [
      ["Ore lavorate", hours(t.worked)],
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
      if (!month.length) {
        block.insertAdjacentHTML(
          "beforeend",
          "<p>Nessuna giornata registrata per il mese.</p>",
        );
        return;
      }
      block.insertAdjacentHTML(
        "beforeend",
        '<div class="entry legend"><b>Giorno</b><span>Sede</span><i>Stato</i><span>Orario</span><span>Ore effettive</span></div>',
      );
      for (const v of month) {
        const el = document.createElement("button");
        el.className = "entry" + (v.day === today() ? " today" : "");
        const note = [v.holiday, v.note].filter(Boolean).map(esc).join(" · ");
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
          esc(v.status) +
          "</i><span>" +
          (v.start ? esc(v.start + "–" + v.end) : "—") +
          "</span><span>" +
          hours(worked(v)) +
          "</span><span>›</span>" +
          (note ? "<small>" + note + "</small>" : "");
        el.onclick = () => this.edit(v.id, this.data.rows[v.id]);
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
