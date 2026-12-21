const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const today = () => new Date().toLocaleDateString("sv-SE");
const euro = (c) =>
  (c / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" });
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const duration = (v) => mins(v.end) - mins(v.start);
const hours = (m) =>
  Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") + " min";
const cost = (v) => Math.round((duration(v) * v.rate) / 60);
const day = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const summary = (v) =>
  v
    ? esc(
        day(v.day) +
          " · " +
          v.start +
          " – " +
          v.end +
          " · " +
          euro(v.rate) +
          "/h · " +
          (v.paid ? "Pagato" : "Da saldare") +
          " " +
          v.note,
      )
    : "Eliminata";
class Register extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.month = today().slice(0, 7);
    this.shadowRoot.innerHTML = `<style>
    :host{display:block;height:100%;overflow:auto;background:var(--primary-background-color,#f3f6f7);color:var(--primary-text-color,#182924);font:15px/1.5 system-ui;--accent:#116b60;--line:var(--divider-color,#d7e2df)}
    *{box-sizing:border-box}header,section,nav,footer,.line{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    header{padding:10px 16px;background:var(--app-header-background-color,#116b60);color:var(--app-header-text-color,white);font-size:19px}
    main{max-width:920px;margin:auto;padding:20px 16px 70px}
    button,input,textarea{font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:9px;padding:9px 12px;min-width:0}
    button{cursor:pointer;font-weight:550}button:hover{filter:brightness(.92);box-shadow:0 0 0 1px currentColor}button:disabled{opacity:.5}
    header button{border:0;font-size:20px;padding:3px 8px}
    .primary{background:var(--accent);color:white;border-color:transparent}
    section,article,details,dialog{background:var(--card-background-color,white);border-radius:15px;padding:18px;border:1px solid var(--line);margin:16px 0}
    section{justify-content:space-between}strong{font-size:clamp(18px,3vw,26px);display:block;font-variant-numeric:tabular-nums}
    small,label{display:block;font-size:14px}small{color:var(--secondary-text-color,#556964)}nav,.line{justify-content:space-between}
    .line{padding:14px 0;overflow-wrap:anywhere}.line+.line{border-top:1px solid var(--line)}.line div{flex:1;min-width:130px}
    h2{margin:0 0 14px;font-size:21px}p{overflow-wrap:anywhere}summary{cursor:pointer;font-weight:600}
    dialog{margin:auto;color:inherit;width:min(460px,95vw);max-height:92dvh;overflow:auto}dialog::backdrop{background:#102b3277}
    label{margin:10px 0}input:not([type=checkbox]),textarea{width:100%;display:block}input[type=month]{width:auto;max-width:100%}
    form section{padding:0;border:0;margin:0}section label{flex:1;min-width:115px}footer{margin-top:16px;justify-content:flex-end}
    .danger{color:var(--error-color,#b33124)}.alert{border-left:4px solid #d88c27}code{overflow-wrap:anywhere;user-select:all}
    #status{margin-bottom:18px}#status:before{content:'●';color:#ca932f;margin-right:8px}#status.ok:before{color:#279974}
    </style>
    <header><button id="menu" aria-label="Menu">☰</button>Presenze pulizie</header>
    <main><small id="status">Apertura registro…</small><nav><input id="month" type="month" aria-label="Mese" required><button class="primary" id="add" disabled>＋ Nuova presenza</button></nav>
    <p id="error" class="danger" role="alert"></p><div id="list"></div>
    <details hidden><summary>Sincronizzazione NetBird</summary><p id="info"></p><small>La tua chiave pubblica</small><code id="key"></code>
    <label>Chiave pubblica dell’altro nodo<input id="peer" maxlength="64" autocomplete="off"></label>
    <small>Confrontate le chiavi prima di abbinarvi. Si condivide l’intero registro, comprese le revisioni precedenti.</small>
    <footer><button id="off">Scollega</button><button id="pair" class="primary">Abbina</button></footer></details></main>
    <dialog><form><h2></h2><label>Data<input name="day" type="date" required></label>
    <section><label>Ingresso<input type="time" name="start" required></label><label>Uscita<input type="time" name="end" required></label></section>
    <label>Tariffa oraria (€)<input type="number" step="0.01" min="0" max="9999.99" name="rate" required></label>
    <label>Note<textarea name="note" maxlength="300"></textarea></label>
    <label><input type="checkbox" name="paid"> Pagato</label><p class="danger" role="alert"></p>
    <footer><button type="button" class="danger" id="delete">Elimina</button><button type="button" id="cancel">Annulla</button><button class="primary">Salva</button></footer></form></dialog>`;
    this.q = (s) => this.shadowRoot.querySelector(s);
    const q = this.q;
    q("#menu").onclick = () =>
      this.dispatchEvent(
        new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }),
      );
    q("#month").value = this.month;
    q("#month").onchange = (e) => {
      this.month = e.target.value || this.month;
      e.target.value = this.month;
      this.draw();
    };
    q("#add").onclick = () => this.edit("", []);
    q("#cancel").onclick = () => q("dialog").close();
    q("#delete").onclick = () => {
      if (confirm("Eliminare questa presenza?")) this.save(null);
    };
    q("form").onsubmit = (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.target));
      v.rate = Math.round(Number(v.rate) * 100);
      v.paid = !!v.paid;
      if (v.start >= v.end) {
        q("form p").textContent =
          "L’uscita deve essere successiva all’ingresso nello stesso giorno.";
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
        : "Solo locale · Nessun nodo abbinato";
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
    q("h2").textContent = row ? "Modifica presenza" : "Nuova presenza";
    const v = value || {
      day: today().startsWith(this.month) ? today() : this.month + "-01",
    };
    for (const k of ["day", "start", "end", "note"])
      f.elements[k].value = v[k] || "";
    f.elements.rate.value = value ? v.rate / 100 : "";
    f.elements.paid.checked = !!v.paid;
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
    const list = this.q("#list"),
      all = Object.entries(this.data.rows),
      rows = all.filter(
        ([, a]) => a.length === 1 && a[0].value.day.startsWith(this.month),
      );
    rows.sort((a, b) => {
      const key = (x) => x[1][0].value.day + x[1][0].value.start;
      return key(b).localeCompare(key(a));
    });
    const sum = (fn) => rows.reduce((t, [, a]) => t + fn(a[0].value), 0);
    list.innerHTML = `<section><div><small>Ore lavorate</small><strong>${hours(sum(duration))}</strong></div><div><small>Totale</small><strong>${euro(sum(cost))}</strong></div><div><small>Da saldare</small><strong>${euro(sum((v) => (v.paid ? 0 : cost(v))))}</strong></div></section>`;
    for (const [id, a] of all.filter(([, a]) => a.length > 1)) {
      const box = document.createElement("article");
      box.className = "alert";
      box.innerHTML =
        "<b>Modifiche in conflitto</b><p>Seleziona la versione da mantenere. La presenza è esclusa dai totali fino alla scelta.</p>";
      for (const x of a) {
        const line = document.createElement("div");
        line.className = "line";
        line.innerHTML = `<div>${x.local ? "Qui" : "Altro nodo"} · ${summary(x.value)}</div><button>Mantieni</button>`;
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
    const box = document.createElement("article");
    box.innerHTML = rows.length
      ? "<b>Presenze del mese · " + rows.length + "</b>"
      : "Nessuna presenza registrata per questo mese.";
    for (const [id, a] of rows) {
      const v = a[0].value,
        line = document.createElement("div");
      line.className = "line";
      line.innerHTML = `<div><b>${esc(day(v.day))}</b><small>${esc(v.start)} – ${esc(v.end)} · ${hours(duration(v))}</small><small>${esc(v.note)}</small></div><div>${euro(cost(v))}<small>${v.paid ? "Pagato" : "Da saldare"}</small></div><button>Modifica</button>`;
      line.querySelector("button").onclick = () => this.edit(id, a);
      box.append(line);
    }
    list.append(box);
  }
}
if (!customElements.get("presenze-pulizie"))
  customElements.define("presenze-pulizie", Register);
