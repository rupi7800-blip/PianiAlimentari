/* Piani alimentari — sito di sola consultazione. I dati stanno in dati/ (vedi docs/SCHEMA.md). */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = n => new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }).format(n);
const euro = n => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n);
const data = d => new Date(d + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" });
const MEMO = (() => { try { localStorage.setItem("_t", "1"); localStorage.removeItem("_t"); return localStorage; } catch { return null; } })();
const salva = (k, v) => { try { MEMO && MEMO.setItem(k, JSON.stringify(v)); } catch {} };
const leggi = (k, d) => { try { const v = MEMO && MEMO.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };

const ICONE = {
  piano: '<path d="M4 5h16v15H4zM4 10h16M9 3v4M15 3v4"/>',
  spesa: '<path d="M4 5h2l2 10h10l2-7H7"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
  famiglia: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M15 14.5c3 0 6 1.5 6 5.5"/>',
  dispensa: '<path d="M12 21c-4 0-7-3-7-7 0-5 5-8 7-11 2 3 7 6 7 11 0 4-3 7-7 7z"/><path d="M12 21V11"/>',
  regole: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>',
  archivio: '<path d="M3 7h18v4H3zM5 11v9h14v-9M10 15h4"/>',
  carica: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>'
};
const SEZIONI = [["piano", "Piano"], ["spesa", "Spesa"], ["famiglia", "Famiglia"], ["dispensa", "Dispensa"], ["regole", "Regole"], ["archivio", "Archivio"], ["carica", "Carica"]];
const PASTI = ["colazione", "spuntino", "pranzo", "merenda", "cena"];
const CFG = { repo: null, ramo: "main" };
const S = { alimenti: {}, dispensa: { cerca: "", form: null, mod: {}, msg: "" }, famiglia: { persone: [] }, pref: pulisciPref({}), editaPref: false, edita: null, indice: null, piano: null, persona: null, giorno: 0, modo: leggi("modo", "giorno"), scope: leggi("scope", "persona") };

/* ---------- caricamento ---------- */
async function json(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url + " → " + r.status);
  return r.json();
}
async function avvia() {
  document.documentElement.dataset.tema = leggi("tema", "") || "";
  $("#menu").innerHTML = SEZIONI.map(([id, nome]) => `<a href="#/${id}" data-id="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONE[id] || ICONE.piano}</svg><span>${nome}</span></a>`).join("");
  $("#ric").onclick = async () => {  // anche nell'app installata, dove non c'è il tasto del browser: cerca la versione nuova del sito e ricarica
    const b = $("#ric"); b.disabled = true; b.classList.add("gira");
    try { const reg = await navigator.serviceWorker?.getRegistration(); await Promise.race([reg?.update(), attendi(4000)]); } catch {}
    location.reload();
  };
  $("#tema").onclick = () => {
    const scuro = getComputedStyle(document.documentElement).colorScheme === "dark";
    const t = scuro ? "chiaro" : "scuro"; document.documentElement.dataset.tema = t; salva("tema", t);
  };
  window.addEventListener("hashchange", () => { if (location.hash.startsWith("#/") || !location.hash) disegna(); });
  document.querySelector(".salta").addEventListener("click", e => { e.preventDefault(); $("#contenuto").focus(); });
  try { Object.assign(CFG, await json("dati/config.json")); } catch {}
  try { S.famiglia = { persone: pulisciFamiglia((await json("dati/famiglia.json")).persone) }; } catch {}
  try { S.pref = pulisciPref(await json("dati/preferenze.json")); } catch {}
  try { S.alimenti = (await json("dati/alimenti.json")).alimenti || {}; aggiornaOpzFreq(); } catch {}
  try { S.indice = await json("dati/index.json"); }
  catch (e) { S.indice = { piani: [] }; S.msg = `<div class="vuoto"><h3>Non riesco a leggere i piani</h3><p>${esc(e.message)}</p><p class="piccolo">Se apri il file direttamente dal computer, usa l'indirizzo online del sito.</p></div>`; return disegna(); }
  const lista = S.indice.piani;
  if (!lista.length) { S.msg = `<div class="vuoto"><h3>Ancora nessun piano</h3><p>Crealo con <a href="#/nuovo">Nuovo piano</a> o caricalo dalla scheda <a href="#/carica">Carica</a>.</p></div>`; return disegna(); }
  $("#sel-piano").innerHTML = lista.map(p => `<option value="${esc(p.id)}">${esc(p.titolo)}${p.esempio ? " (esempio)" : ""}</option>`).join("");
  $("#sel-piano").onchange = e => caricaPiano(e.target.value);
  const voluto = new URLSearchParams(location.search).get("p");
  await caricaPiano(lista.find(p => p.id === voluto)?.id || lista.find(p => !p.esempio)?.id || lista[0].id);
}
async function caricaPiano(id) {
  const voce = S.indice.piani.find(p => p.id === id);
  try { S.piano = await json(voce.file); } catch (e) { S.piano = null; S.msg = `<div class="vuoto"><h3>Piano non leggibile</h3><p>${esc(e.message)}</p></div>`; return disegna(); }
  S.voce = voce; $("#sel-piano").value = id;
  S.persona = S.piano.persone.find(p => p.id === S.persona)?.id || S.piano.persone[0]?.id;
  const oggi = oggiLocale(), g = S.piano.persone[0]?.giorni || [];
  const i = g.findIndex(x => x.data === oggi); S.giorno = i >= 0 ? i : 0;
  $("#sottotitolo").textContent = `${data(S.piano.dal)} – ${data(S.piano.al)}`;
  const av = $("#avviso-esempio");
  av.hidden = !S.piano.esempio;
  if (S.piano.esempio) av.innerHTML = "<b>Piano di esempio.</b> I dati non sono i vostri: servono a vedere come si presenta il sito. I piani veri li pubblica il progetto Claude.";
  disegna();
}

/* ---------- dispositivi di supporto ---------- */
const persona = () => S.piano.persone.find(p => p.id === S.persona) || S.piano.persone[0];
const mostra = h => { $("#vista").innerHTML = h; };
function sezione() { const h = (location.hash || "#/piano").slice(2); return h === "nuovo" || SEZIONI.some(s => s[0] === h) ? h : "piano"; }
const colore = t => `style="--cp:var(--c-${PASTI.includes(t) ? t : "x"},var(--ac))"`;
const oggiLocale = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const iniz = n => n.split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();
function totaleGiorno(g) { return g.pasti.reduce((a, p) => ({ kcal: a.kcal + (p.kcal || 0), proteine: a.proteine + (p.proteine || 0), carboidrati: a.carboidrati + (p.carboidrati || 0), grassi: a.grassi + (p.grassi || 0) }), { kcal: 0, proteine: 0, carboidrati: 0, grassi: 0 }); }

function disegna() {
  const sez = sezione();
  if (!S.piano) {  // nessun piano: la scheda Carica funziona lo stesso
    document.querySelectorAll("#menu a").forEach(a => a.dataset.id === sez ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    $("#scelta-persona").hidden = true; $("#avviso-esempio").hidden = true;
    const v = { carica: vCarica, famiglia: vFamiglia, archivio: vArchivio, regole: vRegole, dispensa: vDispensa, nuovo: vNuovo }[sez];
    return v ? v() : mostra(S.msg || '<p class="caricamento">Carico i piani…</p>');
  }
  document.querySelectorAll("#menu a").forEach(a => a.dataset.id === sez ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  // nella scheda Regole si scelgono anche le persone create nella Famiglia che non sono (ancora) nel piano
  const inRegole = sez === "regole";
  const scelte = inRegole ? [...S.famiglia.persone.map(f => ({ id: f.id, nome: f.nome })), ...S.piano.persone.filter(x => !S.famiglia.persone.some(f => f.id === x.id)).map(x => ({ id: x.id, nome: x.nome }))] : S.piano.persone;
  const conPersona = ["piano", "spesa", "regole"].includes(sez) && scelte.length > 1 && !(sez === "spesa" && S.scope === "famiglia");
  const sp = $("#scelta-persona"); sp.hidden = !conPersona;
  if (conPersona) {
    const attiva = inRegole ? (scelte.find(x => x.id === S.persona) || scelte[0]).id : persona().id;
    sp.innerHTML = scelte.map(p => `<button class="pillola" type="button" data-p="${esc(p.id)}" aria-pressed="${p.id === attiva}"><span class="ini">${esc(iniz(p.nome))}</span>${esc(p.nome)}</button>`).join("");
    sp.querySelectorAll("button").forEach(b => b.onclick = () => { S.persona = b.dataset.p; disegna(); });
  }
  ({ piano: vPiano, spesa: vSpesa, famiglia: vFamiglia, dispensa: vDispensa, regole: vRegole, archivio: vArchivio, carica: vCarica, nuovo: vNuovo })[sez]();
}

/* ---------- Piano ---------- */
function vPiano() {
  const pe = persona(), g = pe.giorni[S.giorno] || pe.giorni[0], t = totaleGiorno(g), ob = pe.obiettivi || {}, m = ob.macro_g || {};
  const oggi = oggiLocale();
  const giorni = pe.giorni.map((x, i) => `<button class="giorno ${x.data === oggi ? "oggi" : ""}" type="button" data-g="${i}" aria-pressed="${i === S.giorno}" aria-label="${esc(x.giorno)} ${x.data ? data(x.data) : ""}"><small>${esc(x.giorno.slice(0, 3))}</small><b>${x.data ? new Date(x.data + "T12:00").getDate() : i + 1}</b></button>`).join("");
  const perc = ob.kcal ? Math.min(100, Math.round(t.kcal / ob.kcal * 100)) : 0, sopra = ob.kcal && t.kcal > ob.kcal * 1.05;
  const riga = (n, v, o) => `<div class="riga"><span>${n}</span><div class="barra"><i style="width:${o ? Math.min(100, v / o * 100) : 0}%"></i></div><em>${num(v)}${o ? " / " + num(o) : ""} g</em></div>`;
  const giorno = `
    <div class="intest"><div><h2><span style="text-transform:capitalize">${esc(g.giorno)}</span>${g.data ? ` <span class="mu" style="font-weight:400">${data(g.data)}</span>` : ""}</h2></div></div>
    <div class="scheda sommario">
      <div class="anello ${sopra ? "sopra" : ""}" style="--p:${perc}" role="img" aria-label="${esc(num(t.kcal))} kcal su ${esc(ob.kcal || "?")}"><div><b>${num(t.kcal)}</b><span>${ob.kcal ? "di " + num(ob.kcal) : "kcal"}</span></div></div>
      <div class="macro">${riga("Proteine", t.proteine, m.proteine)}${riga("Carboidrati", t.carboidrati, m.carboidrati)}${riga("Grassi", t.grassi, m.grassi)}</div>
    </div>
    <div class="pasti">${[...g.pasti].sort((a, b) => PASTI.indexOf(a.tipo) - PASTI.indexOf(b.tipo)).map(pasto).join("")}</div>`;
  const ordine = PASTI.filter(p => pe.giorni.some(x => x.pasti.some(q => q.tipo === p)));
  const sett = `<div class="intest"><h2>Settimana di ${esc(pe.nome)}</h2></div><div class="sc"><table class="sett"><thead><tr><th></th>${ordine.map(o => `<th>${o}</th>`).join("")}<th>kcal</th></tr></thead><tbody>${pe.giorni.map(x => `<tr><th>${esc(x.giorno)}</th>${ordine.map(o => { const q = x.pasti.find(z => z.tipo === o); return `<td>${q ? `${esc(q.piatto)}<small>${num(q.kcal)} kcal</small>` : "—"}</td>`; }).join("")}<td><b>${num(totaleGiorno(x).kcal)}</b></td></tr>`).join("")}</tbody></table></div>`;
  mostra(`<div class="segmenti" role="group" aria-label="Vista"><button type="button" data-m="giorno" aria-pressed="${S.modo === "giorno"}">Giorno</button><button type="button" data-m="settimana" aria-pressed="${S.modo === "settimana"}">Settimana</button></div>
    ${S.modo === "giorno" ? `<div class="giorni" role="group" aria-label="Giorni">${giorni}</div>${giorno}` : sett}
    <div class="azioni"><a class="tasto pieno" href="#/nuovo">Nuovo piano</a><button class="tasto" type="button" onclick="print()">Stampa</button></div>${schedaEsporta("piano")}`);
  leghiEsporta();
  document.querySelectorAll(".giorno").forEach(b => b.onclick = () => { S.giorno = +b.dataset.g; vPiano(); });
  document.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { S.modo = b.dataset.m; salva("modo", S.modo); vPiano(); });
}
function pasto(p) {
  const tag = (p.tag || []).map(t => `<span class="etic t">${esc(t)}</span>`).join("");
  return `<article class="pasto" ${colore(p.tipo)}><div class="tipo">${esc(p.tipo)}</div><h3>${esc(p.piatto)}</h3>
    <div class="meta"><span class="etic k">${num(p.kcal)} kcal</span>${[["P", p.proteine], ["C", p.carboidrati], ["G", p.grassi]].filter(x => x[1] != null).map(x => `<span class="etic">${x[0]} ${esc(num(x[1]))}</span>`).join("")}${p.minuti ? `<span class="etic">${esc(p.minuti)} min</span>` : ""}${tag}</div>
    <ul>${p.ingredienti.map(i => `<li><span>${esc(i.nome)}</span><b>${num(i.quantita)} ${esc(i.unita)}</b></li>`).join("")}</ul>${p.nota ? `<p class="nota">${esc(p.nota)}</p>` : ""}</article>`;
}

/* ---------- Esporta (PDF, Excel, Word, Markdown, JSON) ---------- */
function schedaEsporta(cosa) {
  const pers = S.piano.persone, molte = pers.length > 1, chi = cosa === "spesa" && S.scope === "famiglia" && molte ? "famiglia" : persona().id;
  return `<details class="scheda esporta" id="esporta" ${S.esportaAperto ? "open" : ""}><summary>Esporta il piano e la spesa</summary>
    <div class="griglia-campi"><label class="campo">Cosa<select id="e-cosa">${[["piano", "Il piano"], ["spesa", "La lista della spesa"], ["tutto", "Piano e lista della spesa"]].map(([v, n]) => `<option value="${v}" ${v === cosa ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <label class="campo">Per chi<select id="e-chi">${pers.map(x => `<option value="${esc(x.id)}" ${x.id === chi ? "selected" : ""}>${esc(x.nome)}</option>`).join("")}${molte ? `<option value="famiglia" ${chi === "famiglia" ? "selected" : ""}>Tutta la famiglia</option>` : ""}</select></label></div>
    <div class="azioni">${Object.entries(Esporta.FORMATI).map(([f, [n]]) => `<button class="tasto" type="button" data-e="${f}">${n}</button>`).join("")}</div>
    <p class="piccolo" id="e-ris" role="status"></p></details>`;
}
function leghiEsporta() {
  const det = $("#esporta"); if (!det) return;
  det.addEventListener("toggle", () => { S.esportaAperto = det.open; });
  det.querySelectorAll("[data-e]").forEach(b => b.onclick = () => {
    const ris = $("#e-ris");
    try {
      const f = Esporta.crea(b.dataset.e, Esporta.modello(S.piano, { cosa: $("#e-cosa").value, chi: $("#e-chi").value }));
      Esporta.scarica(f); ris.className = "piccolo ok"; ris.textContent = `Scaricato: ${f.nome}`;
    } catch (e) { ris.className = "piccolo ko"; ris.textContent = "Esportazione non riuscita: " + e.message; }
  });
}

/* ---------- Spesa ---------- */
function aggrega(persone) {
  const mappa = new Map();
  persone.forEach(pe => pe.giorni.forEach(g => g.pasti.forEach(p => p.ingredienti.forEach(i => {
    const k = i.nome + "|" + i.unita, v = mappa.get(k) || { nome: i.nome, unita: i.unita, quantita: 0, reparto: i.reparto || "Altro", costo: 0 };
    v.quantita += i.quantita; v.costo += i.costo || 0; mappa.set(k, v);
  }))));
  return [...mappa.values()];
}
function vSpesa() {
  const fam = S.scope === "famiglia" && S.piano.persone.length > 1;
  const voci = fam && S.piano.spesa?.length ? S.piano.spesa : aggrega(fam ? S.piano.persone : [persona()]);
  const casa = (S.piano.preferenze?.in_casa || []).map(x => x.toLowerCase());
  const chiave = `spesa:${S.piano.id}:${fam ? "famiglia" : persona().id}`, presi = new Set(leggi(chiave, []));
  const reparti = {}; voci.forEach(v => (reparti[v.reparto || "Altro"] ||= []).push(v));
  const incasa = v => casa.includes(v.nome.toLowerCase());
  const costo = voci.filter(v => !incasa(v)).reduce((a, v) => a + (v.costo || 0), 0), bud = fam || S.piano.persone.length === 1 ? S.piano.preferenze?.budget_settimanale : null;
  const haCosti = voci.some(v => v.costo);
  const bloccoBudget = haCosti ? `<div class="scheda budget"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>Spesa stimata ${euro(costo)}</b>${bud ? `<span class="mu">budget ${euro(bud)}</span>` : ""}</div>${bud ? `<div class="barra ${costo > bud ? "sopra" : ""}"><i style="width:${Math.min(100, costo / bud * 100)}%"></i></div><span class="piccolo ${costo > bud ? "ko" : "ok"}">${costo > bud ? `${euro(costo - bud)} oltre il budget` : `${euro(bud - costo)} sotto il budget`}</span>` : ""}</div>` : "";
  mostra(`<div class="intest"><h2>Lista della spesa</h2><span class="mu">${voci.length} prodotti</span></div>
    ${S.piano.persone.length > 1 ? `<div class="segmenti" role="group" aria-label="Per chi"><button type="button" data-s="persona" aria-pressed="${!fam}">${esc(persona().nome)}</button><button type="button" data-s="famiglia" aria-pressed="${fam}">Tutta la famiglia</button></div>` : ""}
    ${bloccoBudget}
    ${Object.keys(reparti).sort().map(r => `<section class="reparto"><h3>${esc(r)} <small>${reparti[r].length}</small></h3>${reparti[r].sort((a, b) => a.nome.localeCompare(b.nome, "it")).map(v => {
      const k = v.nome + "|" + v.unita, on = presi.has(k);
      return `<label class="voce ${on ? "preso" : ""} ${incasa(v) ? "casa" : ""}"><input type="checkbox" data-k="${esc(k)}" ${on ? "checked" : ""}><span class="n">${esc(v.nome)}</span><span class="q">${num(v.quantita)} ${esc(v.unita)}</span>${v.costo ? `<span class="e">${euro(v.costo)}</span>` : ""}</label>`;
    }).join("")}</section>`).join("")}
    <div class="azioni"><button class="tasto" id="copia" type="button">Copia la lista</button><button class="tasto" type="button" onclick="print()">Stampa</button><button class="tasto" id="azzera" type="button">Togli le spunte</button></div><p class="mu piccolo" id="esito" role="status"></p>${schedaEsporta("spesa")}`);
  leghiEsporta();
  document.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { S.scope = b.dataset.s; salva("scope", S.scope); disegna(); });
  document.querySelectorAll(".voce input").forEach(c => c.onchange = () => { c.checked ? presi.add(c.dataset.k) : presi.delete(c.dataset.k); salva(chiave, [...presi]); c.closest(".voce").classList.toggle("preso", c.checked); });
  $("#azzera").onclick = () => { salva(chiave, []); vSpesa(); };
  $("#copia").onclick = async () => {
    const t = Object.keys(reparti).sort().map(r => r.toUpperCase() + "\n" + reparti[r].map(v => `- ${v.nome}: ${num(v.quantita)} ${v.unita}`).join("\n")).join("\n\n");
    try { await navigator.clipboard.writeText(t); $("#esito").textContent = "Lista copiata."; } catch { $("#esito").textContent = "Copia non riuscita: usa Stampa."; }
  };
}

/* ---------- Famiglia ---------- */
const SALUTE = ["celiachia", "intolleranza-lattosio", "diabete", "ipertensione", "colesterolo-alto", "insufficienza-renale"];
const ATTIVITA = ["sedentario", "leggera", "moderata", "intensa", "molto-intensa"];
const OBIETTIVI = ["dimagrire", "mantenere", "aumentare"];
const DIETE = ["mediterranea", "vegetariana", "vegana", "low-carb", "chetogenica", "sportiva", "iperproteica"];
/* stessa formula di tools/calcola.py (Mifflin-St Jeor): tienile allineate */
const FATT = { sedentario: 1.2, leggera: 1.375, moderata: 1.55, intensa: 1.725, "molto-intensa": 1.9 }, OBM = { dimagrire: 0.85, mantenere: 1, aumentare: 1.1 };
const SESSO = { uomo: 5, maschio: 5, m: 5, donna: -161, femmina: -161, f: -161 };
function fabbisogno(pr) {
  const sx = SESSO[String(pr.sesso ?? "").trim().toLowerCase()], ob = pr.obiettivo || "mantenere";
  if (![pr.peso_kg, pr.altezza_cm, pr.eta].every(Number.isFinite) || !Object.hasOwn(FATT, pr.attivita) || !Object.hasOwn(OBM, ob) || sx === undefined) return null;
  return Math.floor((10 * pr.peso_kg + 6.25 * pr.altezza_cm - 5 * pr.eta + sx) * FATT[pr.attivita] * OBM[ob] / 50 + 0.5) * 50;
}
/* Percentuali dei macronutrienti sulle calorie (proteine, carboidrati, grassi): le stesse di tools/calcola.py, tienile allineate */
const MACRO_DIETA = { mediterranea: [18, 52, 30], vegetariana: [16, 56, 28], vegana: [15, 58, 27], "low-carb": [25, 35, 40], chetogenica: [20, 5, 75], sportiva: [20, 55, 25], iperproteica: [28, 42, 30] };
const macroDieta = d => MACRO_DIETA[d] || MACRO_DIETA[String(d || "").toLowerCase().replace(/\s+/g, "-")] || MACRO_DIETA.mediterranea;
function macroPerc(pr) {  // {p, c, g, mano}: quelle scelte (se valide) oppure quelle dell'alimentazione
  const m = pr?.macro_percentuali, v = m && typeof m === "object" ? [m.proteine, m.carboidrati, m.grassi].map(Number) : null;
  if (v && v.every(x => Number.isFinite(x) && x >= 0) && Math.abs(v[0] + v[1] + v[2] - 100) <= 1) return { p: v[0], c: v[1], g: v[2], mano: true };
  const d = macroDieta(pr?.alimentazione); return { p: d[0], c: d[1], g: d[2], mano: false };
}
const macroGrammi = (kcal, m) => kcal ? { proteine: Math.round(kcal * m.p / 400), carboidrati: Math.round(kcal * m.c / 400), grassi: Math.round(kcal * m.g / 900) } : null;
/* il file può essere scritto a mano: si rimette in forma prima di usarlo */
function pulisciFamiglia(l) {
  return (Array.isArray(l) ? l : []).filter(x => x && typeof x === "object" && (typeof x.id === "string" || typeof x.id === "number") && String(x.id)).map(x => {
    const pr = x.profilo && typeof x.profilo === "object" ? x.profilo : {};
    return { ...x, id: String(x.id), nome: String(x.nome || x.id), profilo: { ...pr, salute: Array.isArray(pr.salute) ? pr.salute.map(String) : [], evita: Array.isArray(pr.evita) ? pr.evita.map(String) : [] } };
  });
}
const slug = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const elenco = s => s.split(/[,;\n]/).map(x => x.trim()).filter(Boolean);
async function modificaFamiglia(cambia, messaggio) {
  const via = "dati/famiglia.json", ramo = CFG.ramo;
  if (!leggi("gh_token", "") || !CFG.repo) return { ok: false, testo: "Per salvare serve il token di GitHub: salvalo nella scheda Carica." };
  const cur = await gh("GET", `contents/${via}?ref=${ramo}`);
  let lista = [];
  if (cur.stato === 200) { try { lista = pulisciFamiglia(JSON.parse(unb64(cur.dati.content)).persone); } catch { return { ok: false, testo: "Il file dei profili su GitHub non è leggibile." }; } }
  else if (cur.stato !== 404) return { ok: false, testo: cur.stato === 401 ? "Token non valido o scaduto." : `GitHub ha risposto ${cur.stato}.` };
  let nuova;
  try { nuova = cambia(lista); } catch (e) { return { ok: false, testo: e.message }; }  // si applica alla versione di GitHub, non a quella vista sul telefono
  const r = await gh("PUT", `contents/${via}`, { message: messaggio, content: b64(JSON.stringify({ persone: nuova }, null, 1) + "\n"), branch: ramo, ...(cur.stato === 200 ? { sha: cur.dati.sha } : {}) });
  if (r.stato === 200 || r.stato === 201) return { ok: true, lista: nuova };
  if (r.stato === 403 || r.stato === 404) return { ok: false, testo: "Il token non può scrivere in questo repository (serve «Contents: Read and write»)." };
  if (r.stato === 409 || r.stato === 422) return { ok: false, testo: "Nel frattempo il file è cambiato: riprova." };
  return { ok: false, testo: `GitHub ha risposto ${r.stato}: ${r.dati?.message || "errore"}` };
}
function vFamiglia() {
  const fam = S.famiglia.persone, ed = S.edita, haToken = !!leggi("gh_token", "");
  const scheda = pe => {
    const pr = pe.profilo || {}, kc = pe.obiettivi?.kcal || fabbisogno(pr);
    const dl = [["Sesso", pr.sesso], ["Età", pr.eta && pr.eta + " anni"], ["Peso", pr.peso_kg && num(pr.peso_kg) + " kg"], ["Altezza", pr.altezza_cm && pr.altezza_cm + " cm"], ["Attività", pr.attivita], ["Obiettivo", pr.obiettivo], ["Alimentazione", pr.alimentazione]].filter(x => x[1]);
    return `<article class="scheda"><div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><span class="pillola" style="padding:0;border:0;background:none"><span class="ini" style="width:46px;height:46px;font-size:1.1rem">${esc(iniz(pe.nome))}</span></span><div style="flex:1"><h3>${esc(pe.nome)}</h3><span class="mu piccolo">${kc ? num(kc) + " kcal al giorno" + (pe.obiettivi?.kcal ? " (decise da te)" : " (calcolate)") : "dati incompleti"}</span></div><button class="tasto" type="button" data-mod="${esc(pe.id)}">Modifica</button></div>
      <dl class="dati">${dl.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join("")}</dl>
      ${(() => { const m = macroPerc(pr), g = macroGrammi(kc, m); return `<p class="mu piccolo" style="margin:12px 0 4px">Macronutrienti ${m.mano ? "(scelti da te)" : "(secondo l'alimentazione)"}</p><div class="chips"><span class="chip">Proteine ${num(m.p)}%</span><span class="chip">Carboidrati ${num(m.c)}%</span><span class="chip">Grassi ${num(m.g)}%</span></div>${g ? `<p class="mu piccolo" style="margin:6px 0 0">≈ ${g.proteine} g · ${g.carboidrati} g · ${g.grassi} g al giorno</p>` : ""}`; })()}
      ${pr.salute?.length ? `<p class="mu piccolo" style="margin:12px 0 4px">Salute</p><div class="chips">${pr.salute.map(x => `<span class="chip neutro">${esc(x)}</span>`).join("")}</div>` : ""}
      ${pr.evita?.length ? `<p class="mu piccolo" style="margin:12px 0 4px">Non voglio mangiare</p><div class="chips">${pr.evita.map(x => `<span class="chip no">${esc(x)}</span>`).join("")}</div>` : ""}</article>`;
  };
  const opz = (v, a) => a.map(x => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("");
  let form = "";
  if (ed) {
    const pe = ed === "nuovo" ? { profilo: {} } : fam.find(x => x.id === ed) || { profilo: {} }, pr = pe.profilo || {}, altre = (pr.salute || []).filter(x => !SALUTE.includes(x));
    form = `<form class="scheda" id="fp" style="border-color:var(--ac);border-width:2px" novalidate><h3>${ed === "nuovo" ? "Nuova persona" : "Modifica " + esc(pe.nome)}</h3>
      <div class="griglia-campi">
        <label class="campo">Nome<input id="f-nome" maxlength="30" value="${esc(pe.nome || "")}" required></label>
        <label class="campo">Sesso<select id="f-sesso">${opz(pr.sesso || "uomo", ["uomo", "donna"])}</select></label>
        <label class="campo">Età (anni)<input id="f-eta" type="number" inputmode="numeric" min="14" max="99" value="${esc(pr.eta ?? "")}"></label>
        <label class="campo">Peso (kg)<input id="f-peso" type="number" inputmode="decimal" step="0.1" min="30" max="250" value="${esc(pr.peso_kg ?? "")}"></label>
        <label class="campo">Altezza (cm)<input id="f-alt" type="number" inputmode="numeric" min="120" max="230" value="${esc(pr.altezza_cm ?? "")}"></label>
        <label class="campo">Attività<select id="f-att">${opz(pr.attivita || "moderata", ATTIVITA)}</select></label>
        <label class="campo">Obiettivo<select id="f-obi">${opz(pr.obiettivo || "mantenere", OBIETTIVI)}</select></label>
        <label class="campo">Alimentazione<select id="f-dieta">${opz(pr.alimentazione || "mediterranea", DIETE)}</select></label>
      </div>
      <label class="campo">Calorie decise da te (vuoto = calcolo automatico)<input id="f-kcal" type="number" inputmode="numeric" min="1000" max="5000" step="50" value="${esc(pe.obiettivi?.kcal ?? "")}"></label>
      <p class="piccolo ok" id="f-prev" aria-live="polite"></p>
      <div class="campo"><span>Percentuali dei macronutrienti sulle calorie</span>
        <select id="f-mpre" aria-label="Scelta delle percentuali"><option value="auto">Automatiche (secondo l'alimentazione)</option>${Object.entries(MACRO_DIETA).map(([k, v]) => `<option value="${k}">${esc(k)} · ${v.join(" / ")}</option>`).join("")}<option value="pers">Personalizzate</option></select></div>
      <div class="griglia-campi" style="grid-template-columns:repeat(3,1fr)">
        <label class="campo">Proteine %<input id="f-mp" type="number" inputmode="numeric" min="0" max="100" step="1"></label>
        <label class="campo">Carboidrati %<input id="f-mc" type="number" inputmode="numeric" min="0" max="100" step="1"></label>
        <label class="campo">Grassi %<input id="f-mg" type="number" inputmode="numeric" min="0" max="100" step="1"></label></div>
      <p class="piccolo" id="f-mtot" aria-live="polite"></p>
      <p class="mu piccolo" style="margin:8px 0 4px">Condizioni di salute</p>
      <div class="chips" id="f-salute">${SALUTE.map(s => `<label class="chip neutro" style="cursor:pointer"><input type="checkbox" value="${esc(s)}" ${(pr.salute || []).includes(s) ? "checked" : ""}> ${esc(s)}</label>`).join("")}</div>
      <label class="campo">Altre condizioni o allergie (separate da virgola, es. «allergia alle uova»)<input id="f-altre" value="${esc(altre.join(", "))}"></label>
      <label class="campo">Cosa non vuole mangiare (separato da virgola)<input id="f-evita" value="${esc((pr.evita || []).join(", "))}" placeholder="es. broccoli, pesce"></label>
      <p class="av-err" id="f-err" role="alert"></p>
      <div class="azioni"><button class="tasto pieno" type="submit" id="f-salva">Salva su GitHub</button><button class="tasto" type="button" id="f-annulla">Annulla</button>${ed !== "nuovo" ? '<button class="tasto" type="button" id="f-elimina" style="color:var(--terra)">Elimina</button>' : ""}</div></form>`;
  }
  const nelPiano = S.piano ? `<h3 style="margin:24px 0 10px">Nel piano «${esc(S.piano.titolo)}»</h3><div class="griglia">${S.piano.persone.map(pe => {
    const pr = pe.profilo || {}, ob = pe.obiettivi || {}, m = ob.macro_g || {};
    return `<article class="scheda"><h3>${esc(pe.nome)}</h3><span class="mu piccolo">${num(ob.kcal)} kcal al giorno</span>
      ${m.proteine ? `<div class="chips" style="margin-top:10px">${[["P", m.proteine], ["C", m.carboidrati], ["G", m.grassi]].filter(x => x[1] != null).map(x => `<span class="chip">${x[0]} ${esc(num(x[1]))} g</span>`).join("")}</div>` : ""}
      ${(pe.avvisi || []).map(a => `<div class="avviso ${esc(a.livello || "")}" style="margin-top:10px">${esc(a.testo)}</div>`).join("")}</article>`;
  }).join("")}</div>` : "";
  mostra(`<div class="intest"><h2>Famiglia</h2><div class="azioni" style="margin:0"><button class="tasto pieno" type="button" id="agg" ${ed ? "disabled" : ""}>Aggiungi una persona</button></div></div>
    ${!haToken ? '<div class="avviso attenzione">Per salvare le modifiche serve il token di GitHub: salvalo una volta nella scheda <a href="#/carica">Carica</a>.</div>' : ""}
    <p class="mu piccolo">Qui si modificano i profili: ogni salvataggio aggiorna direttamente il repository. L'assistente e il calcolatore li usano per i piani nuovi.</p>
    ${form}${fam.length ? `<div class="griglia">${fam.map(scheda).join("")}</div>` : (ed ? "" : '<div class="vuoto"><h3>Nessuna persona</h3><p>Aggiungi la prima persona: serviranno nome, età, peso, altezza e attività.</p></div>')}
    ${nelPiano}`);
  $("#agg").onclick = () => { S.edita = "nuovo"; vFamiglia(); $("#f-nome")?.focus(); };
  document.querySelectorAll("[data-mod]").forEach(b => b.onclick = () => { S.edita = b.dataset.mod; vFamiglia(); $("#fp").scrollIntoView({ block: "start" }); });
  if (!ed) return;
  const pe0 = ed === "nuovo" ? null : fam.find(x => x.id === ed) || null;
  const leggiForm = () => ({ nome: $("#f-nome").value.trim(), sesso: $("#f-sesso").value, eta: parseInt($("#f-eta").value, 10), peso_kg: parseFloat($("#f-peso").value), altezza_cm: parseInt($("#f-alt").value, 10), attivita: $("#f-att").value, obiettivo: $("#f-obi").value, alimentazione: $("#f-dieta").value });
  const anteprima = () => { const f = leggiForm(), k = fabbisogno(f), v = parseInt($("#f-kcal").value, 10); $("#f-prev").textContent = v ? `Userai ${v} kcal al giorno.` : k ? `Calcolo automatico: circa ${k} kcal al giorno.` : ""; };
  $("#fp").addEventListener("input", anteprima); anteprima();
  /* percentuali dei macronutrienti */
  const iniz0 = macroPerc(pe0?.profilo), preMatch = Object.entries(MACRO_DIETA).find(([, v]) => v[0] === iniz0.p && v[1] === iniz0.c && v[2] === iniz0.g)?.[0];
  const MP = ["#f-mp", "#f-mc", "#f-mg"], valMacro = () => MP.map(s => $(s).value.trim() === "" ? NaN : +$(s).value);
  const mostraMacro = () => {
    const v = valMacro(), tot = v.reduce((a, x) => a + (Number.isFinite(x) ? x : 0), 0), kcal = parseInt($("#f-kcal").value, 10) || fabbisogno(leggiForm()), el = $("#f-mtot");
    const g = kcal && v.every(Number.isFinite) ? macroGrammi(kcal, { p: v[0], c: v[1], g: v[2] }) : null;
    el.className = "piccolo " + (tot === 100 ? "ok" : "ko");
    el.textContent = tot === 100 ? `Totale 100 %${g ? ` · circa ${g.proteine} g di proteine, ${g.carboidrati} g di carboidrati, ${g.grassi} g di grassi al giorno` : ""}.` : `Totale ${tot} %: ${tot < 100 ? "mancano " + (100 - tot) : "sono " + (tot - 100) + " in più"} per arrivare a 100.`;
  };
  const applicaPre = () => {
    const sel = $("#f-mpre").value, auto = sel === "auto", v = auto ? macroDieta($("#f-dieta").value) : MACRO_DIETA[sel];
    if (v) MP.forEach((s, i) => { $(s).value = v[i]; });
    MP.forEach(s => { $(s).readOnly = sel !== "pers"; });   // le impostazioni predefinite non si scrivono: per cambiarle si sceglie «Personalizzate»
    mostraMacro();
  };
  $("#f-mpre").value = !iniz0.mano ? "auto" : (preMatch || "pers"); applicaPre();
  $("#f-mpre").addEventListener("change", applicaPre);
  $("#f-dieta").addEventListener("change", () => { if ($("#f-mpre").value === "auto") applicaPre(); });
  $("#f-kcal").addEventListener("input", mostraMacro); ["#f-eta", "#f-peso", "#f-alt", "#f-sesso", "#f-att", "#f-obi"].forEach(s => $(s).addEventListener("input", mostraMacro));
  MP.forEach(s => $(s).addEventListener("input", mostraMacro));
  $("#f-annulla").onclick = () => { S.edita = null; vFamiglia(); };
  const fine = async (cambia, msg, annulla) => {
    const btn = $("#f-salva"); btn.disabled = true; $("#f-err").textContent = "Salvo su GitHub…";
    let r; try { r = await modificaFamiglia(cambia, msg); } catch (e) { r = { ok: false, testo: "Errore di rete: " + e.message }; }
    if (!r.ok) { btn.disabled = false; $("#f-err").textContent = r.testo; return; }
    S.famiglia.persone = r.lista; S.edita = null; vFamiglia();
    const e = document.createElement("div"); e.className = "avviso"; e.style.background = "var(--ac-soft)"; e.textContent = annulla || "Salvato su GitHub. Il sito online si aggiorna entro un minuto."; $("#vista").prepend(e);
  };
  $("#f-elimina")?.addEventListener("click", () => { if (confirm("Eliminare questa persona dai profili? I piani già pubblicati non cambiano.")) fine(l => l.filter(x => x.id !== ed), `Rimuove ${ed} dai profili`, "Persona eliminata."); });
  $("#fp").addEventListener("submit", ev => {
    ev.preventDefault(); const f = leggiForm(), err = [], kc = parseInt($("#f-kcal").value, 10);
    if (!f.nome) err.push("Scrivi il nome.");
    if (!(f.eta >= 14 && f.eta <= 99)) err.push("Età tra 14 e 99 anni (sotto i 14 chiedi al pediatra).");
    if (!(f.peso_kg >= 30 && f.peso_kg <= 250)) err.push("Peso tra 30 e 250 kg.");
    if (!(f.altezza_cm >= 120 && f.altezza_cm <= 230)) err.push("Altezza tra 120 e 230 cm.");
    if ($("#f-kcal").value && !(kc >= 1000 && kc <= 5000)) err.push("Calorie tra 1000 e 5000.");
    const id = ed === "nuovo" ? (slug(f.nome) || "persona") : ed;
    if (ed === "nuovo" && S.famiglia.persone.some(x => x.id === id)) err.push("Esiste già una persona con questo nome: aggiungi un cognome o un'iniziale.");
    const modoMacro = $("#f-mpre").value, mv = valMacro();
    if (modoMacro !== "auto") {
      if (!mv.every(x => Number.isInteger(x) && x >= 0)) err.push("Le percentuali dei macronutrienti sono numeri interi.");
      else {
        if (mv[0] + mv[1] + mv[2] !== 100) err.push(`Le percentuali dei macronutrienti devono fare 100 (ora ${mv[0] + mv[1] + mv[2]}).`);
        if (mv[0] < 10 || mv[0] > 40) err.push("Le proteine vanno dal 10% al 40% delle calorie.");
        if (mv[1] > 75) err.push("I carboidrati non possono superare il 75% delle calorie.");
        if (mv[2] < 15 || mv[2] > 80) err.push("I grassi vanno dal 15% all'80% delle calorie.");
      }
    }
    if (err.length) return ($("#f-err").textContent = err.join(" "));
    const { nome, ...profilo } = f;
    const macroScelte = modoMacro === "auto" ? null : { proteine: mv[0], carboidrati: mv[1], grassi: mv[2] };
    if (macroScelte) profilo.macro_percentuali = macroScelte;
    profilo.salute = [...document.querySelectorAll("#f-salute input:checked")].map(c => c.value).concat(elenco($("#f-altre").value));
    profilo.evita = elenco($("#f-evita").value);
    const kcalScelte = $("#f-kcal").value ? kc : null;
    const cambia = l => {
      if (ed === "nuovo") {
        if (l.some(x => x.id === id)) throw new Error("Su GitHub esiste già una persona con questo nome (forse aggiunta da un altro dispositivo): ricarica la pagina o cambia nome.");
        return [...l, { id, nome, profilo, ...(kcalScelte ? { obiettivi: { kcal: kcalScelte } } : {}) }];
      }
      if (!l.some(x => x.id === id)) throw new Error("Questa persona non esiste più su GitHub (eliminata altrove): ricarica la pagina.");
      return l.map(x => { if (x.id !== id) return x;  // si tengono i campi che il modulo non conosce (es. macro decise a mano)
        const ob = { ...(x.obiettivi || {}) }; if (kcalScelte) ob.kcal = kcalScelte; else delete ob.kcal;
        const { obiettivi, ...resto } = x, pf = { ...(x.profilo || {}), ...profilo }; if (!macroScelte) delete pf.macro_percentuali;  // «automatiche»: si toglie la scelta
        return { ...resto, nome, profilo: pf, ...(Object.keys(ob).length ? { obiettivi: ob } : {}) }; });
    };
    fine(cambia, ed === "nuovo" ? `Aggiunge ${nome} ai profili` : `Aggiorna il profilo di ${nome}`);
  });
}

/* ---------- Dispensa ---------- */
/* ---------- Dispensa: alimenti, prezzi al kg e quali usare nei piani (dati/alimenti.json) ---------- */
const REPARTI = ["Frutta e verdura", "Carne e pesce", "Latticini e uova", "Dispensa", "Panetteria", "Surgelati"];
const CATEGORIE = ["vegetale", "cereali", "legumi", "carne", "pesce", "latticini", "uova", "animale", "altro"];
const ALLERGENI = ["glutine", "lattosio", "uova", "frutta a guscio", "pesce", "crostacei", "soia", "arachidi"];
const usabile = v => v && v.usabile !== false;
const virgola = n => String(n).replace(".", ",");
const leggiNum = s => { s = String(s ?? "").trim().replace(",", "."); return s !== "" && /^\d+(\.\d+)?$/.test(s) ? +s : NaN; };
function aggiornaOpzFreq() {
  const a = Object.entries(S.alimenti).filter(([, v]) => usabile(v));
  S.opzFreq = [...new Set([...a.flatMap(([, v]) => v.tag || []), ...a.map(([k]) => k)])].sort((x, y) => x.localeCompare(y, "it"));
}
/* Applica la modifica alla versione di GitHub (non a quella vista sul telefono): cambia(alimenti) cambia l'oggetto o lancia un errore */
async function modificaAlimenti(cambia, messaggio) {
  const via = "dati/alimenti.json", ramo = CFG.ramo;
  if (!leggi("gh_token", "") || !CFG.repo) return { ok: false, testo: "Per salvare serve il token di GitHub: salvalo nella scheda Carica." };
  const cur = await gh("GET", `contents/${via}?ref=${ramo}`);
  if (cur.stato === 401) return { ok: false, testo: "Token non valido o scaduto." };
  if (cur.stato !== 200) return { ok: false, testo: `Non riesco a leggere gli alimenti su GitHub (${cur.stato}).` };
  let file; try { file = JSON.parse(unb64(cur.dati.content)); } catch { return { ok: false, testo: "Il file degli alimenti su GitHub non è leggibile." }; }
  if (!file || typeof file !== "object" || !file.alimenti || typeof file.alimenti !== "object") return { ok: false, testo: "Il file degli alimenti su GitHub non è nel formato atteso." };
  try { cambia(file.alimenti); } catch (e) { return { ok: false, testo: e.message }; }
  const r = await gh("PUT", `contents/${via}`, { message: messaggio, content: b64(JSON.stringify(file, null, 1) + "\n"), branch: ramo, sha: cur.dati.sha });
  if (r.stato === 200 || r.stato === 201) return { ok: true, alimenti: file.alimenti };
  if (r.stato === 403 || r.stato === 404) return { ok: false, testo: "Il token non può scrivere in questo repository (serve «Contents: Read and write»)." };
  if (r.stato === 409 || r.stato === 422) return { ok: false, testo: "Nel frattempo il file è cambiato: riprova." };
  return { ok: false, testo: `GitHub ha risposto ${r.stato}: ${r.dati?.message || "errore"}` };
}
const trovaNome = (alim, nome, tranne = "") => Object.entries(alim).find(([k, v]) => k !== tranne && [k, ...(v.alias || [])].some(x => nrm(x) === nrm(nome)));
function leggiFormAlimento(nuovo, nomeOrig) {
  const err = [], nome = $("#a-nome").value.trim().toLowerCase().replace(/\s+/g, " ");
  if (!nome) err.push("Scrivi il nome dell'alimento."); else if (nome.length > 60) err.push("Il nome è troppo lungo.");
  const euro_kg = leggiNum($("#a-prezzo").value), kcal = leggiNum($("#a-kcal").value), p = leggiNum($("#a-p").value), c = leggiNum($("#a-c").value), g = leggiNum($("#a-g").value), pz = $("#a-pz").value.trim() ? leggiNum($("#a-pz").value) : null;
  if (!(euro_kg >= 0 && euro_kg <= 500)) err.push("Il prezzo al kg è un numero da 0 a 500 (per i liquidi, al litro).");
  if (!(kcal >= 0 && kcal <= 900)) err.push("Le kcal per 100 g vanno da 0 a 900.");
  if (![p, c, g].every(x => x >= 0 && x <= 100)) err.push("Proteine, carboidrati e grassi per 100 g vanno da 0 a 100.");
  else if (p + c + g > 101) err.push("Proteine, carboidrati e grassi insieme non possono superare 100 g su 100 g.");
  if (pz !== null && !(pz > 0 && pz <= 5000)) err.push("Il peso di un pezzo è in grammi (da 1 a 5000), oppure lascialo vuoto.");
  const alias = elenco($("#a-alias").value).map(x => x.toLowerCase()), tag = elenco($("#a-tag").value).map(x => x.toLowerCase());
  const voce = { kcal, p, c, g, euro_kg, reparto: $("#a-rep").value, categoria: $("#a-cat").value };
  const contiene = [...document.querySelectorAll("#a-all input:checked")].map(x => x.value);
  if (contiene.length) voce.contiene = contiene; if (tag.length) voce.tag = tag; if (alias.length) voce.alias = alias; if (pz) voce.peso_pz = pz;
  if (!$("#a-usa").checked) voce.usabile = false;
  return { err, nome, voce, alias };
}
/* Ricerca dei valori nutrizionali su Open Food Facts (banca dati pubblica, senza chiave; si legge direttamente dal browser) */
const ALLERGENI_OFF = { "en:gluten": "glutine", "en:milk": "lattosio", "en:eggs": "uova", "en:nuts": "frutta a guscio", "en:fish": "pesce", "en:crustaceans": "crostacei", "en:soybeans": "soia", "en:peanuts": "arachidi" };
const nv = x => typeof x === "number" ? x : typeof x === "string" && x.trim() !== "" ? parseFloat(x) : NaN;
const r1 = n => Math.round(n * 10) / 10;
async function cercaValori(nome, segnale) {
  const url = "https://it.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=30&fields=product_name,brands,quantity,nutriments,allergens_tags&search_terms=" + encodeURIComponent(nome);
  const r = await fetch(url, { signal: segnale, headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("risposta " + r.status);
  const j = await r.json(), visti = new Set(), ok = [];
  for (const pr of j.products || []) {
    const n = pr.nutriments || {}; let kcal = nv(n["energy-kcal_100g"]); if (!Number.isFinite(kcal)) { const kj = nv(n.energy_100g); kcal = Number.isFinite(kj) ? kj / 4.184 : NaN; }
    const v = { kcal: r1(kcal), p: r1(nv(n.proteins_100g)), c: r1(nv(n.carbohydrates_100g)), g: r1(nv(n.fat_100g)) };
    if (!Object.values(v).every(Number.isFinite) || v.kcal < 0 || v.kcal > 900 || [v.p, v.c, v.g].some(x => x < 0 || x > 100) || v.p + v.c + v.g > 101) continue;
    const nomeP = String(pr.product_name || "").trim(); if (!nomeP) continue;
    const chiave = nrm(nomeP) + "|" + v.kcal + "|" + v.p + "|" + v.c + "|" + v.g; if (visti.has(chiave)) continue; visti.add(chiave);
    ok.push({ nome: nomeP, marca: String(pr.brands || "").split(",")[0].trim(), ...v, contiene: [...new Set((pr.allergens_tags || []).map(a => ALLERGENI_OFF[a]).filter(Boolean))] });
    if (ok.length >= 8) break;
  }
  return ok;
}
const CAMPI_FORM = ["contiene", "tag", "alias", "peso_pz", "usabile"];  // campi che il modulo gestisce da solo: si tolgono prima di rimettere quelli nuovi
function vDispensa() {
  const p = S.piano || {}, pr = p.preferenze || {}, D = S.dispensa, haToken = !!leggi("gh_token", ""), ed = D.form;
  const lista = (t, a, cl = "") => `<article class="scheda"><h3>${t}</h3>${a?.length ? `<div class="chips">${a.map(x => `<span class="chip ${cl}">${esc(x)}</span>`).join("")}</div>` : `<p class="mu">Niente da mostrare.</p>`}</article>`;
  const nomi = Object.keys(S.alimenti), nUsa = nomi.filter(k => usabile(S.alimenti[k])).length;
  const v0 = ed && ed !== "nuovo" ? S.alimenti[ed] : null, vv = v0 || {};
  const opz = (a, sel) => a.map(x => `<option ${x === sel ? "selected" : ""}>${esc(x)}</option>`).join("");
  const form = !ed ? "" : `<form class="scheda" id="fa" style="border-color:var(--ac);border-width:2px" novalidate><h3>${v0 ? "Modifica " + esc(ed) : "Nuovo alimento"}</h3>
    <label class="campo">Nome<input id="a-nome" value="${esc(v0 ? ed : "")}" autocomplete="off" placeholder="es. petto di tacchino" maxlength="60"></label>
    <div class="azioni" style="margin:0 0 6px"><button class="tasto" type="button" id="a-cerca-val">Cerca i valori nutrizionali</button></div>
    <div id="a-ris-val" role="status" aria-live="polite"></div>
    <p class="mu piccolo" style="margin:0 0 10px">Cerca il nome nella banca dati pubblica Open Food Facts (solo il nome viene inviato) e compila i valori per 100 g: sono prodotti confezionati, scegli quello più simile e controlla.</p>
    <div class="griglia-campi"><label class="campo">Prezzo al kg (€)<input id="a-prezzo" inputmode="decimal" value="${esc(vv.euro_kg != null ? virgola(vv.euro_kg) : "")}" placeholder="es. 9,50"></label>
      <label class="campo">Reparto<select id="a-rep">${opz([...new Set([...REPARTI, vv.reparto].filter(Boolean))], vv.reparto || "Dispensa")}</select></label></div>
    <p class="mu piccolo" style="margin:0 0 4px">Valori nutrizionali per 100 g (dall'etichetta): servono per calcolare le calorie dei piani.</p>
    <div class="griglia-campi"><label class="campo">kcal<input id="a-kcal" inputmode="decimal" value="${esc(vv.kcal != null ? virgola(vv.kcal) : "")}"></label><label class="campo">Proteine (g)<input id="a-p" inputmode="decimal" value="${esc(vv.p != null ? virgola(vv.p) : "")}"></label>
      <label class="campo">Carboidrati (g)<input id="a-c" inputmode="decimal" value="${esc(vv.c != null ? virgola(vv.c) : "")}"></label><label class="campo">Grassi (g)<input id="a-g" inputmode="decimal" value="${esc(vv.g != null ? virgola(vv.g) : "")}"></label></div>
    <div class="griglia-campi"><label class="campo">Categoria<select id="a-cat">${opz([...new Set([...CATEGORIE, vv.categoria].filter(Boolean))], vv.categoria || "altro")}</select></label>
      <label class="campo">Peso di un pezzo (g, facoltativo)<input id="a-pz" inputmode="decimal" value="${esc(vv.peso_pz != null ? virgola(vv.peso_pz) : "")}" placeholder="per usarlo a pezzi"></label></div>
    <p class="mu piccolo" style="margin:0 0 4px">Contiene (allergeni)</p><div class="chips" id="a-all">${[...new Set([...ALLERGENI, ...(vv.contiene || [])])].map(x => `<label class="chip neutro" style="cursor:pointer"><input type="checkbox" value="${esc(x)}" ${(vv.contiene || []).includes(x) ? "checked" : ""}> ${esc(x)}</label>`).join("")}</div>
    <label class="campo">Gruppo per le frequenze (separati da virgola, facoltativo)<input id="a-tag" list="dl-fre" value="${esc((vv.tag || []).join(", "))}" placeholder="es. pesce, legumi, carne bianca"></label>
    <datalist id="dl-fre">${(S.opzFreq || []).map(x => `<option value="${esc(x)}">`).join("")}</datalist>
    <label class="campo">Altri nomi (facoltativo)<input id="a-alias" value="${esc((vv.alias || []).join(", "))}" placeholder="es. tacchino"></label>
    <div class="chips"><label class="chip neutro" style="cursor:pointer"><input type="checkbox" id="a-usa" ${usabile(vv) ? "checked" : ""}> usabile nei piani</label></div>
    <p class="av-err" id="a-err" role="alert"></p>
    <div class="azioni"><button class="tasto pieno" type="submit" id="a-salva">Salva su GitHub</button><button class="tasto" type="button" id="a-annulla">Annulla</button>${v0 && v0.personale ? '<button class="tasto" type="button" id="a-elimina">Elimina</button>' : ""}</div></form>`;
  mostra(`<div class="intest"><h2>Dispensa e stagione</h2><span class="mu" style="text-transform:capitalize">${esc(p.stagione || "")}${p.zona ? " · " + esc(p.zona) : ""}</span></div>
    <div class="griglia">${lista("Di stagione adesso", p.di_stagione)}${lista("Già in casa", pr.in_casa, "neutro")}</div>
    <div class="intest" style="margin-top:28px"><h2>Alimenti</h2><div class="azioni" style="margin:0"><button class="tasto pieno" type="button" id="a-nuovo" ${ed ? "disabled" : ""}>Aggiungi</button></div></div>
    ${!haToken ? '<div class="avviso attenzione">Per salvare serve il token di GitHub: salvalo una volta nella scheda <a href="#/carica">Carica</a>.</div>' : ""}
    <p class="mu piccolo">Gli alimenti con la spunta si possono usare nei piani; il prezzo al kg serve per stimare la spesa. Le modifiche vanno su GitHub e finiscono nel pacchetto per l'IA. <b>${nUsa}</b> usabili su ${nomi.length}.</p>
    ${form}<p class="piccolo ok" id="a-msg" role="status">${esc(D.msg)}</p>
    <details class="scheda esporta" id="a-esp" ${D.espAperto ? "open" : ""}><summary>Esporta gli alimenti</summary>
      <label class="campo">Quali<select id="a-esp-quali"><option value="tutti">Tutti (${nomi.length})</option><option value="usabili">Solo quelli usabili nei piani (${nUsa})</option></select></label>
      <div class="azioni">${Object.entries(Esporta.FORMATI).map(([f, [n]]) => `<button class="tasto" type="button" data-ea="${f}">${n}</button>`).join("")}</div>
      <p class="piccolo" id="a-esp-ris" role="status"></p></details>
    <label class="campo"><input id="a-cerca" type="search" placeholder="Cerca un alimento…" value="${esc(D.cerca)}" aria-label="Cerca un alimento"></label>
    <div id="a-barra"></div><div id="a-elenco"></div>`);
  D.msg = "";
  const disegnaElenco = () => {
    const q = nrm($("#a-cerca").value), rep = {};
    nomi.filter(k => !q || [k, ...(S.alimenti[k].alias || []), ...(S.alimenti[k].tag || [])].some(x => nrm(x).includes(q))).forEach(k => (rep[S.alimenti[k].reparto || "Altro"] ||= []).push(k));
    const prima = Object.keys(D.mod).length, attiva = k => k in D.mod ? D.mod[k] : usabile(S.alimenti[k]);
    $("#a-elenco").innerHTML = Object.keys(rep).sort().map(r => `<section class="reparto"><h3>${esc(r)} <small>${rep[r].length}</small></h3>${rep[r].sort((a, b) => a.localeCompare(b, "it")).map(k => {
      const v = S.alimenti[k], on = attiva(k);
      return `<div class="al-riga ${on ? "" : "off"}"><label><input type="checkbox" data-u="${esc(k)}" ${on ? "checked" : ""} aria-label="Usabile nei piani: ${esc(k)}"><span class="n">${esc(k)}${v.personale ? ' <span class="etic t">tuo</span>' : ""}<small>${v.kcal != null ? num(v.kcal) + " kcal/100 g" : "valori mancanti"}</small></span></label><span class="q">${v.euro_kg != null ? euro(v.euro_kg) + "/kg" : "—"}</span><button class="tasto" type="button" data-m="${esc(k)}" ${ed ? "disabled" : ""}>Modifica</button></div>`;
    }).join("")}</section>`).join("") || '<p class="mu">Nessun alimento trovato.</p>';
    $("#a-elenco").querySelectorAll("[data-u]").forEach(c => c.onchange = () => {
      const k = c.dataset.u, orig = usabile(S.alimenti[k]); if (c.checked === orig) delete D.mod[k]; else D.mod[k] = c.checked;
      c.closest(".al-riga").classList.toggle("off", !c.checked); barra();
    });
    $("#a-elenco").querySelectorAll("[data-m]").forEach(b => b.onclick = () => { D.form = b.dataset.m; vDispensa(); $("#fa").scrollIntoView({ block: "start" }); });
  };
  const barra = () => {
    const n = Object.keys(D.mod).length;
    $("#a-barra").innerHTML = n ? `<div class="scheda" style="border-color:var(--ac);display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="flex:1">${n} ${n === 1 ? "modifica non salvata" : "modifiche non salvate"}</b><button class="tasto pieno" type="button" id="a-salva-u">Salva su GitHub</button><button class="tasto" type="button" id="a-annulla-u">Annulla</button></div>` : "";
    if (!n) return;
    $("#a-annulla-u").onclick = () => { D.mod = {}; vDispensa(); };
    $("#a-salva-u").onclick = async () => {
      const btn = $("#a-salva-u"); btn.disabled = true; btn.textContent = "Salvo…"; const scelte = { ...D.mod };
      let r; try { r = await modificaAlimenti(al => { for (const [k, on] of Object.entries(scelte)) { if (!al[k]) continue; if (on) delete al[k].usabile; else al[k].usabile = false; } }, "Dispensa: aggiorna gli alimenti usabili nei piani"); } catch (e) { r = { ok: false, testo: "Errore di rete: " + e.message }; }
      if (!r.ok) { btn.disabled = false; btn.textContent = "Salva su GitHub"; $("#a-msg").className = "piccolo ko"; $("#a-msg").textContent = r.testo; return; }
      S.alimenti = r.alimenti; aggiornaOpzFreq(); D.mod = {}; D.msg = "Salvato su GitHub. Il sito online si aggiorna entro un minuto."; vDispensa();
    };
  };
  disegnaElenco(); barra();
  $("#a-esp").addEventListener("toggle", () => { D.espAperto = $("#a-esp").open; });
  document.querySelectorAll("[data-ea]").forEach(b => b.onclick = () => {
    const ris = $("#a-esp-ris");
    try {
      const f = Esporta.crea(b.dataset.ea, Esporta.modelloAlimenti(S.alimenti, { quali: $("#a-esp-quali").value }));
      Esporta.scarica(f); ris.className = "piccolo ok"; ris.textContent = `Scaricato: ${f.nome}${Object.keys(D.mod).length ? " (le modifiche non ancora salvate non sono incluse)" : ""}`;
    } catch (e) { ris.className = "piccolo ko"; ris.textContent = "Esportazione non riuscita: " + e.message; }
  });
  $("#a-cerca").oninput = e => { D.cerca = e.target.value; disegnaElenco(); };
  $("#a-nuovo").onclick = () => { D.form = "nuovo"; vDispensa(); $("#fa").scrollIntoView({ block: "start" }); $("#a-nome").focus(); };
  if (!ed) return;
  $("#a-annulla").onclick = () => { D.form = null; vDispensa(); };
  $("#a-cerca-val").onclick = async () => {
    const q = $("#a-nome").value.trim(), box = $("#a-ris-val"), btn = $("#a-cerca-val");
    if (!q) { box.innerHTML = '<p class="piccolo ko">Scrivi prima il nome dell\'alimento.</p>'; return $("#a-nome").focus(); }
    D.ctl?.abort(); const ctl = D.ctl = new AbortController(), tempo = setTimeout(() => ctl.abort(), 12000);
    btn.disabled = true; box.innerHTML = '<p class="piccolo mu">Cerco…</p>';
    let ris; try { ris = await cercaValori(q, ctl.signal); }
    catch (e) { clearTimeout(tempo); btn.disabled = false; return (box.innerHTML = `<p class="piccolo ko">Ricerca non riuscita (${ctl.signal.aborted ? "tempo scaduto" : "controlla la connessione"}). Puoi inserire i valori a mano.</p>`); }
    clearTimeout(tempo); btn.disabled = false;
    if (!ris.length) return (box.innerHTML = '<p class="piccolo mu">Nessun risultato con valori completi: prova con un nome più semplice (es. «tonno al naturale») o inserisci i valori a mano.</p>');
    box.innerHTML = `<p class="piccolo mu" style="margin:0 0 4px">Tocca il risultato da usare (valori per 100 g):</p>${ris.map((x, i) => `<button type="button" class="ris-val" data-i="${i}"><b>${esc(x.nome)}</b>${x.marca ? ` <span class="mu">· ${esc(x.marca)}</span>` : ""}<small>${virgola(x.kcal)} kcal · P ${virgola(x.p)} · C ${virgola(x.c)} · G ${virgola(x.g)}${x.contiene.length ? " · " + esc(x.contiene.join(", ")) : ""}</small></button>`).join("")}`;
    box.querySelectorAll(".ris-val").forEach(b => b.onclick = () => {
      const x = ris[+b.dataset.i]; $("#a-kcal").value = virgola(x.kcal); $("#a-p").value = virgola(x.p); $("#a-c").value = virgola(x.c); $("#a-g").value = virgola(x.g);
      document.querySelectorAll("#a-all input").forEach(c => { if (x.contiene.includes(c.value)) c.checked = true; });  // si aggiungono gli allergeni segnalati, non si toglie nulla
      box.innerHTML = `<p class="piccolo ok">Compilato con i valori di «${esc(x.nome)}»${x.marca ? " (" + esc(x.marca) + ")" : ""}, da Open Food Facts.${x.contiene.length ? " Allergeni segnalati: " + esc(x.contiene.join(", ")) + "." : ""} Controlla i valori prima di salvare.</p>`;
    });
  };
  if ($("#a-elimina")) $("#a-elimina").onclick = async () => {
    if (!confirm(`Eliminare «${ed}» dagli alimenti? I piani già pubblicati non cambiano, ma i nuovi non potranno più usarlo.`)) return;
    let r; try { r = await modificaAlimenti(al => { if (!al[ed]?.personale) throw new Error("Si possono eliminare solo gli alimenti aggiunti da te: gli altri si disattivano con la spunta."); delete al[ed]; }, `Dispensa: elimina ${ed}`); } catch (e) { r = { ok: false, testo: "Errore di rete: " + e.message }; }
    if (!r.ok) return ($("#a-err").textContent = r.testo);
    S.alimenti = r.alimenti; aggiornaOpzFreq(); delete D.mod[ed]; D.form = null; D.msg = `«${ed}» eliminato.`; vDispensa();
  };
  $("#fa").addEventListener("submit", async ev => {
    ev.preventDefault(); const x = leggiFormAlimento(!v0, ed); if (x.err.length) return ($("#a-err").textContent = x.err.join(" "));
    const btn = $("#a-salva"); btn.disabled = true; $("#a-err").textContent = "Salvo su GitHub…";
    let r; try {
      r = await modificaAlimenti(al => {  // controlli sulla versione di GitHub, non su quella vista
        const dup = trovaNome(al, x.nome, v0 ? ed : ""); if (dup) throw new Error(`«${x.nome}» c'è già (${dup[0]}).`);
        for (const a of x.alias) { const d = trovaNome(al, a, v0 ? ed : ""); if (d) throw new Error(`L'altro nome «${a}» è già di «${d[0]}».`); }
        if (v0) {
          if (!al[ed]) throw new Error("L'alimento non esiste più su GitHub: ricarica la pagina.");
          const resto = Object.fromEntries(Object.entries(al[ed]).filter(([k]) => !CAMPI_FORM.includes(k))), voce = { ...resto, ...x.voce };
          if (x.nome !== ed) {  // rinomina: il vecchio nome resta come «altro nome», così i piani già fatti e l'IA lo riconoscono ancora
            voce.alias = [...new Set([ed, ...(voce.alias || [])])].filter(a => nrm(a) !== nrm(x.nome)); delete al[ed]; al[x.nome] = voce;
          } else { if (voce.alias && !voce.alias.length) delete voce.alias; al[ed] = voce; }
        }
        else al[x.nome] = { ...x.voce, personale: true };
      }, v0 ? `Dispensa: aggiorna ${ed}` : `Dispensa: aggiungi ${x.nome}`);
    } catch (e) { r = { ok: false, testo: "Errore di rete: " + e.message }; }
    if (!r.ok) { btn.disabled = false; return ($("#a-err").textContent = r.testo); }
    S.alimenti = r.alimenti; aggiornaOpzFreq(); delete D.mod[ed]; delete D.mod[x.nome]; D.form = null; D.msg = v0 && x.nome !== ed ? `«${ed}» rinominato in «${x.nome}» (il vecchio nome resta come altro nome) e salvato su GitHub. Il sito online si aggiorna entro un minuto.` : `«${x.nome}» salvato su GitHub. Il sito online si aggiorna entro un minuto.`; vDispensa();
  });
}

/* ---------- Preferenze (dati/preferenze.json, modificabili dal sito) ---------- */
const ZONE = [["", "Tutta Italia"], ["nord", "Nord Italia"], ["centro", "Centro Italia"], ["sud-isole", "Sud Italia e isole"]];
const GIORNI_SETT = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
function pulisciPref(p) {
  p = p && typeof p === "object" && !Array.isArray(p) ? p : {};
  const lista = x => (Array.isArray(x) ? x : typeof x === "string" && x ? [x] : []).map(String);
  const fre = p.frequenze && typeof p.frequenze === "object" && !Array.isArray(p.frequenze) ? Object.fromEntries(Object.entries(p.frequenze).map(([k, v]) => [k, limitiFreq(v)]).filter(([, v]) => v.min != null || v.max != null).map(([k, v]) => [k, v.max == null ? v.min : v])) : {};
  return { ...p, pasti: lista(p.pasti).filter(x => PASTI.includes(x)), frequenze: fre, in_casa: lista(p.in_casa),
    prodotti_abituali: (Array.isArray(p.prodotti_abituali) ? p.prodotti_abituali : []).map(x => typeof x === "string" ? { nome: x } : x).filter(x => x && x.nome).map(x => ({ ...x, nome: String(x.nome) })),
    pasti_fissi: (Array.isArray(p.pasti_fissi) ? p.pasti_fissi : []).map(x => typeof x === "string" ? { piatto: x } : x).filter(x => x && x.piatto).map(x => ({ ...x, piatto: String(x.piatto), giorni: lista(x.giorni) })),
    tassativo: !!p.tassativo, solo_stagione: !!p.solo_stagione, zona: String(p.zona || ""), note: String(p.note || "") };
}
/* Una frequenza è un numero («almeno N») oppure {min, max}. Qui si porta tutto alla forma {min, max}. */
const numFreq = x => { const n = typeof x === "number" ? x : (typeof x === "string" && x.trim() !== "" ? +x : NaN); return Number.isFinite(n) && n >= 0 && n <= 21 ? Math.round(n) : null; };
const limitiFreq = v => v && typeof v === "object" && !Array.isArray(v) ? { min: numFreq(v.min), max: numFreq(v.max) } : { min: numFreq(v), max: null };
const nrm = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s_-]+/g, " ").trim();
const descrFreq = v => { const { min, max } = limitiFreq(v); return min != null && max != null ? (min === max ? `esattamente ${min}` : `da ${min} a ${max}`) : max != null ? `al massimo ${max}` : `almeno ${min ?? 0}`; };
const testoProdotti = l => (l || []).map(x => [x.nome, x.quantita != null ? String(x.quantita).replace(".", ",") : "", x.quantita != null ? (x.unita || "pz") : ""].filter(Boolean).join(" ")).join("\n");
const testoFissi = l => (l || []).map(x => [x.tipo || "", x.piatto, (x.giorni || []).join(", ")].join(" | ")).join("\n");
const MODI_FREQ = [["min", "almeno"], ["eq", "esattamente"], ["max", "al massimo"], ["tra", "da … a"]];
function rigaFreq(k = "", v = 1) {
  const { min, max } = limitiFreq(v), modo = min != null && max != null ? (min === max ? "eq" : "tra") : max != null ? "max" : "min";
  return `<div class="riga-freq"><input class="f-k" list="dl-fre" value="${esc(k)}" placeholder="alimento, es. pesce" aria-label="Alimento">
    <select class="f-m" aria-label="Tipo di limite">${MODI_FREQ.map(([m, n]) => `<option value="${m}" ${m === modo ? "selected" : ""}>${n}</option>`).join("")}</select>
    <input class="f-n" type="number" inputmode="numeric" min="0" max="21" value="${min ?? max ?? ""}" aria-label="Volte a settimana"><input class="f-n2" type="number" inputmode="numeric" min="0" max="21" value="${modo === "tra" ? max : ""}" aria-label="Fino a" ${modo === "tra" ? "" : "hidden"}>
    <span class="mu piccolo">volte</span><button class="tasto f-x" type="button" aria-label="Togli">✕</button></div>`;
}
function leggiFreq() {
  const out = {}, err = [];
  document.querySelectorAll("#r-fre .riga-freq").forEach((r, i) => {
    const k = r.querySelector(".f-k").value.trim().toLowerCase(), m = r.querySelector(".f-m").value, a = r.querySelector(".f-n").value.trim(), b = r.querySelector(".f-n2").value.trim();
    if (!k && !a && !b) return;
    const n = /^\d+$/.test(a) ? +a : NaN, n2 = /^\d+$/.test(b) ? +b : NaN;
    if (!k) return err.push(`Frequenze, riga ${i + 1}: scegli l'alimento.`);
    if (!(n >= 0 && n <= 21)) return err.push(`«${k}»: le volte a settimana vanno da 0 a 21.`);
    if (Object.keys(out).some(x => nrm(x) === nrm(k))) return err.push(`«${k}» è scritto due volte.`);
    if (m === "tra") { if (!(n2 >= n && n2 <= 21)) return err.push(`«${k}»: il secondo numero deve essere uguale o maggiore del primo.`); out[k] = { min: n, max: n2 }; }
    else out[k] = m === "eq" ? { min: n, max: n } : m === "max" ? { max: n } : n;
  });
  return { out, err };
}
const senzaAccenti = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const canonGiorno = x => GIORNI_SETT.find(g => senzaAccenti(g) === senzaAccenti(x));
function leggiProdotti(t, prima = []) {
  return t.split("\n").map(r => r.trim()).filter(Boolean).map(r => {
    // «latte 1,5 l» o «uova 6»: senza unità conta solo un numero positivo senza zeri iniziali («farina 00» resta il nome)
    const m = r.match(/^(.*?)(?:\s+(?:([\d.,]+)\s*(g|kg|ml|l|pz)|([1-9]\d*(?:[.,]\d+)?)))?$/i), numero = m[2] ?? m[4], unitaLetta = m[3];
    let q = numero ? parseFloat(numero.replace(",", ".")) : null, nome = m[1].trim();
    if (q != null && !(q > 0)) { q = null; nome = r; }  // quantità zero o illeggibile: tutta la riga è il nome
    const vecchio = prima.find(x => senzaAccenti(x.nome) === senzaAccenti(nome)) || {};  // si tengono i campi extra scritti a mano
    const { quantita, unita, ...resto } = vecchio;
    return { ...resto, nome, ...(Number.isFinite(q) ? { quantita: q, unita: (unitaLetta || "pz").toLowerCase() } : {}) };
  }).filter(x => x.nome);
}
function leggiFissi(t, prima = []) {
  const out = [], err = [];
  for (const r of t.split("\n").map(x => x.trim()).filter(Boolean)) {
    const campi = r.split("|").map(x => x.trim());
    const [tipo, piatto, giorni = ""] = campi.length === 1 ? ["", campi[0]] : campi;  // senza «|» tutta la riga è il piatto
    if ((tipo && !PASTI.includes(tipo.toLowerCase())) || !piatto) { err.push(`«${r}»: scrivi tipo | piatto | giorni (tipo facoltativo: ${PASTI.join(", ")})`); continue; }
    const gg = elenco(giorni).map(x => ({ x, c: canonGiorno(x) })), sconosciuti = gg.filter(g => !g.c).map(g => g.x);
    if (sconosciuti.length) { err.push(`«${r}»: giorni non riconosciuti (${sconosciuti.join(", ")})`); continue; }
    const vecchio = prima.find(x => senzaAccenti(x.piatto) === senzaAccenti(piatto)) || {};
    const { tipo: _t, piatto: _p, giorni: _g, ...resto } = vecchio;
    out.push({ ...resto, ...(tipo ? { tipo: tipo.toLowerCase() } : {}), piatto, giorni: gg.map(g => g.c) });
  }
  return { out, err };
}
async function salvaPreferenze(valori, messaggio) {
  const via = "dati/preferenze.json", ramo = CFG.ramo;
  if (!leggi("gh_token", "") || !CFG.repo) return { ok: false, testo: "Per salvare serve il token di GitHub: salvalo nella scheda Carica." };
  const cur = await gh("GET", `contents/${via}?ref=${ramo}`); let server = {};
  if (cur.stato === 200) { try { server = JSON.parse(unb64(cur.dati.content)); } catch { return { ok: false, testo: "Il file delle preferenze su GitHub non è leggibile." }; } }
  else if (cur.stato !== 404) return { ok: false, testo: cur.stato === 401 ? "Token non valido o scaduto." : `GitHub ha risposto ${cur.stato}.` };
  const nuovo = { ...(server && typeof server === "object" && !Array.isArray(server) ? server : {}), ...valori };  // si tengono i campi che il modulo non conosce
  const r = await gh("PUT", `contents/${via}`, { message: messaggio, content: b64(JSON.stringify(nuovo, null, 1) + "\n"), branch: ramo, ...(cur.stato === 200 ? { sha: cur.dati.sha } : {}) });
  if (r.stato === 200 || r.stato === 201) return { ok: true, pref: nuovo };
  if (r.stato === 403 || r.stato === 404) return { ok: false, testo: "Il token non può scrivere in questo repository (serve «Contents: Read and write»)." };
  if (r.stato === 409 || r.stato === 422) return { ok: false, testo: "Nel frattempo il file è cambiato: riprova." };
  return { ok: false, testo: `GitHub ha risposto ${r.stato}: ${r.dati?.message || "errore"}` };
}
function vRegole() {
  const pr = S.pref, p = S.piano, scelta = S.famiglia.persone.find(f => f.id === S.persona) || S.piano?.persone.find(x => x.id === S.persona) || S.famiglia.persone[0] || null,
    pe = p ? (p.persone.find(x => x.id === (scelta?.id ?? S.persona)) || null) : null, ed = S.editaPref, haToken = !!leggi("gh_token", "");
  // come nel calcolatore: un pasto conta una volta se ha quel gruppo (tag) o contiene quell'alimento
  const conta = k => pe.giorni.reduce((n, g) => n + g.pasti.filter(x => [...(x.tag || []), ...(x.ingredienti || []).map(i => i.nome)].some(y => nrm(y) === nrm(k))).length, 0);
  const scala = (v, gg) => v == null ? null : gg > 0 && gg < 7 ? Math.ceil(v * gg / 7) : v;
  const fre = Object.entries(pr.frequenze || {});
  const chips = (a, cl = "") => a.length ? `<div class="chips">${a.map(x => `<span class="chip ${cl}">${esc(x)}</span>`).join("")}</div>` : '<p class="mu">Niente indicato.</p>';
  const form = !ed ? "" : `<form class="scheda" id="fr" style="border-color:var(--ac);border-width:2px" novalidate><h3>Modifica le preferenze</h3>
    <p class="mu piccolo" style="margin:0 0 4px">Quali pasti</p><div class="chips" id="r-pasti">${PASTI.map(x => `<label class="chip neutro" style="cursor:pointer"><input type="checkbox" value="${x}" ${pr.pasti.includes(x) ? "checked" : ""}> ${x}</label>`).join("")}</div>
    <div class="griglia-campi">
      <label class="campo">Giorni del piano<select id="r-gg">${[1, 2, 3, 4, 5, 6, 7].map(n => `<option ${n === (+pr.giorni || 7) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="campo">Minuti per pasto<input id="r-min" type="number" inputmode="numeric" min="5" max="240" value="${esc(pr.minuti_per_pasto ?? "")}"></label>
      <label class="campo">Budget settimanale (€)<input id="r-bud" type="number" inputmode="decimal" min="0" step="1" value="${esc(pr.budget_settimanale ?? "")}"></label>
      <label class="campo">Zona d'Italia<select id="r-zona">${ZONE.map(([v, n]) => `<option value="${v}" ${v === pr.zona ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    </div>
    <div class="campo"><span>Quante volte a settimana devono esserci certi alimenti</span>
      <div id="r-fre">${Object.entries(pr.frequenze).map(([k, v]) => rigaFreq(k, v)).join("")}</div>
      <datalist id="dl-fre">${(S.opzFreq || []).map(x => `<option value="${esc(x)}">`).join("")}</datalist>
      <div class="azioni"><button class="tasto" type="button" id="r-fre-add">+ Aggiungi un alimento</button></div>
      <span class="mu piccolo">Scrivi o scegli un gruppo (pesce, legumi, uova, carne rossa…) o un alimento (salmone, lenticchie…). Si conta in quanti pasti compare. Se il piano dura meno di 7 giorni i numeri si riducono in proporzione.</span></div>
    <div class="chips"><label class="chip neutro" style="cursor:pointer"><input type="checkbox" id="r-tass" ${pr.tassativo ? "checked" : ""}> se non sono rispettate, rifiuta il piano</label><label class="chip neutro" style="cursor:pointer"><input type="checkbox" id="r-stag" ${pr.solo_stagione ? "checked" : ""}> solo frutta e verdura di stagione</label></div>
    <label class="campo">Cosa hai già in casa (separato da virgola)<input id="r-casa" value="${esc(pr.in_casa.join(", "))}" placeholder="olio extravergine, riso"></label>
    <label class="campo">Prodotti da comprare sempre, uno per riga (es. «caffè» o «latte 1,5 l»)<textarea id="r-prod" rows="4" spellcheck="false">${esc(testoProdotti(pr.prodotti_abituali))}</textarea></label>
    <label class="campo">Pasti fissi, uno per riga: tipo | piatto | giorni (es. «cena | pizza fatta in casa | sabato»)<textarea id="r-fissi" rows="3" spellcheck="false">${esc(testoFissi(pr.pasti_fissi))}</textarea></label>
    <label class="campo">Note per chi prepara il piano<textarea id="r-note" rows="3">${esc(pr.note)}</textarea></label>
    <p class="av-err" id="r-err" role="alert"></p>
    <div class="azioni"><button class="tasto pieno" type="submit" id="r-salva">Salva su GitHub</button><button class="tasto" type="button" id="r-annulla">Annulla</button></div></form>`;
  mostra(`<div class="intest"><h2>Preferenze</h2><div class="azioni" style="margin:0"><button class="tasto pieno" type="button" id="r-mod" ${ed ? "disabled" : ""}>Modifica</button></div></div>
    ${!haToken ? '<div class="avviso attenzione">Per salvare le modifiche serve il token di GitHub: salvalo una volta nella scheda <a href="#/carica">Carica</a>.</div>' : ""}
    <p class="mu piccolo">Valgono per tutti i piani nuovi (il piano può cambiarle). Finiscono nel pacchetto per l'IA.</p>${form}
    <div class="cifre"><div class="cifra"><b>${esc(pr.giorni ?? "—")}</b><span>giorni</span></div><div class="cifra"><b>${pr.pasti.length || "—"}</b><span>pasti al giorno</span></div><div class="cifra"><b>${esc(pr.minuti_per_pasto ?? "—")}</b><span>minuti per pasto</span></div><div class="cifra"><b>${pr.budget_settimanale ? euro(pr.budget_settimanale) : "—"}</b><span>budget settimanale</span></div></div>
    <div class="griglia"><article class="scheda"><h3>Quali pasti</h3>${chips(pr.pasti)}</article>
    <article class="scheda"><h3>Quante volte a settimana</h3>${fre.length ? fre.map(([k, v]) => { const n = pe ? conta(k) : null, l = limitiFreq(v), lo = scala(l.min, pe?.giorni.length), hi = scala(l.max, pe?.giorni.length); const ok = n != null && (lo == null || n >= lo) && (hi == null || n <= hi); return `<div class="freq"><b>${esc(k)}</b><span class="esito ${n == null ? "" : ok ? "ok" : "ko"}">${n == null ? esc(descrFreq(v)) : `${n} · ${esc(descrFreq(v))} ${ok ? "✓" : ""}`}</span></div>`; }).join("") + `<p class="piccolo mu" style="margin-top:8px">${pr.tassativo ? "Se non sono rispettate il piano viene rifiutato." : "Se non sono rispettate compare un avviso."}${pe ? ` Conteggio nel piano di ${esc(pe.nome)}.` : p && scelta ? ` ${esc(scelta.nome)} non è nel piano «${esc(p.titolo)}»: nessun conteggio.` : ""}</p>` : `<p class="mu">Nessuna frequenza indicata.</p>`}</article>
    <article class="scheda"><h3>Già in casa</h3>${chips(pr.in_casa, "neutro")}</article>
    <article class="scheda"><h3>Prodotti da comprare sempre</h3>${chips(pr.prodotti_abituali.map(x => x.nome + (x.quantita != null ? ` ${String(x.quantita).replace(".", ",")} ${x.unita || ""}` : "")), "neutro")}</article>
    <article class="scheda"><h3>Pasti fissi</h3>${chips(pr.pasti_fissi.map(x => `${x.tipo ? x.tipo + ": " : ""}${x.piatto}${x.giorni.length ? " (" + x.giorni.join(", ") + ")" : ""}`), "neutro")}</article>
    <article class="scheda"><h3>Stagione e zona</h3><p>${pr.solo_stagione ? "Solo frutta e verdura di stagione." : "Anche fuori stagione."} ${esc(ZONE.find(z => z[0] === pr.zona)?.[1] || "Tutta Italia")}.</p></article>
    ${pr.note ? `<article class="scheda"><h3>Note</h3><p>${esc(pr.note)}</p></article>` : ""}
    ${p?.note ? `<article class="scheda"><h3>Note del piano</h3><p>${esc(p.note)}</p></article>` : ""}</div>`);
  $("#r-mod").onclick = () => { S.editaPref = true; vRegole(); $("#fr").scrollIntoView({ block: "start" }); };
  if (!ed) return;
  $("#r-annulla").onclick = () => { S.editaPref = false; vRegole(); };
  const legaRiga = r => { r.querySelector(".f-x").onclick = () => r.remove(); r.querySelector(".f-m").onchange = e => { r.querySelector(".f-n2").hidden = e.target.value !== "tra"; }; };
  document.querySelectorAll("#r-fre .riga-freq").forEach(legaRiga);
  $("#r-fre-add").onclick = () => { $("#r-fre").insertAdjacentHTML("beforeend", rigaFreq()); const r = $("#r-fre").lastElementChild; legaRiga(r); r.querySelector(".f-k").focus(); };
  $("#fr").addEventListener("submit", async ev => {
    ev.preventDefault(); const err = [];
    const pasti = [...document.querySelectorAll("#r-pasti input:checked")].map(c => c.value);
    if (!pasti.length) err.push("Scegli almeno un pasto.");
    const min = $("#r-min").value ? parseInt($("#r-min").value, 10) : null, bud = $("#r-bud").value ? parseFloat($("#r-bud").value) : null;
    if (min != null && !(min >= 5 && min <= 240)) err.push("Minuti per pasto tra 5 e 240.");
    if (bud != null && !(bud >= 0)) err.push("Il budget non può essere negativo.");
    const f = leggiFreq(), x = leggiFissi($("#r-fissi").value, pr.pasti_fissi); err.push(...f.err, ...x.err);
    if (err.length) return ($("#r-err").textContent = err.join(" "));
    const valori = { pasti, giorni: parseInt($("#r-gg").value, 10), minuti_per_pasto: min, budget_settimanale: bud, zona: $("#r-zona").value, frequenze: f.out, tassativo: $("#r-tass").checked, solo_stagione: $("#r-stag").checked,
      in_casa: elenco($("#r-casa").value), prodotti_abituali: leggiProdotti($("#r-prod").value, pr.prodotti_abituali), pasti_fissi: x.out, note: $("#r-note").value.trim() };
    const btn = $("#r-salva"); btn.disabled = true; $("#r-err").textContent = "Salvo su GitHub…";
    let r; try { r = await salvaPreferenze(valori, "Aggiorna le preferenze"); } catch (e) { r = { ok: false, testo: "Errore di rete: " + e.message }; }
    if (!r.ok) { btn.disabled = false; $("#r-err").textContent = r.testo; return; }
    S.pref = pulisciPref(r.pref); S.editaPref = false; vRegole();
    const a = document.createElement("div"); a.className = "avviso"; a.style.background = "var(--ac-soft)"; a.textContent = "Salvato su GitHub. Il sito online si aggiorna entro un minuto."; $("#vista").prepend(a);
  });
}

/* ---------- Archivio e pacchetto per l'IA ---------- */
const stagioneDi = d => [12, 1, 2].includes(d.getMonth() + 1) ? "inverno" : d.getMonth() + 1 <= 5 ? "primavera" : d.getMonth() + 1 <= 8 ? "estate" : "autunno";
const isoLocale = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function prossimoLunedi() { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return isoLocale(d); }
const leggiTesto = async u => { try { const r = await fetch(u, { cache: "no-cache" }); return r.ok ? await r.text() : null; } catch { return null; } };
async function costruisciPacchetto(o) {
  const [esempio, alimTxt] = await Promise.all(["docs/esempio-grezzo.json", "dati/alimenti.json"].map(leggiTesto));
  let tutti = S.alimenti; if (!Object.keys(tutti).length && alimTxt) { try { tutti = JSON.parse(alimTxt).alimenti || {}; } catch {} }
  const alim = Object.fromEntries(Object.entries(tutti).filter(([, v]) => usabile(v)).map(([k, v]) => { const { usabile: _u, personale: _p, ...resto } = v; return [k, resto]; }));  // solo quelli attivi nella Dispensa
  const dal = new Date(o.dal + "T12:00"), al = new Date(dal); al.setDate(al.getDate() + o.giorni - 1);
  const stag = stagioneDi(dal);
  const persone = S.famiglia.persone.filter(x => o.persone.includes(x.id)).map(x => { const kc = x.obiettivi?.kcal || fabbisogno(x.profilo), m = macroPerc(x.profilo); return { ...x, kcal_consigliate: kc, macro_percentuali_da_rispettare: { proteine: m.p, carboidrati: m.c, grassi: m.g }, macro_grammi_al_giorno: macroGrammi(kc, m) }; });
  const recenti = [];
  if (o.recenti) for (const v of S.indice.piani.filter(x => !x.esempio).slice(0, 3)) {
    try { const pi = await json(v.file); recenti.push({ titolo: pi.titolo, dal: pi.dal, al: pi.al, costo_stimato: pi.costo_stimato, persone: pi.persone.map(pe => ({ id: pe.id, piatti_per_giorno: Object.fromEntries(pe.giorni.map(g => [g.giorno, g.pasti.map(x => x.piatto)])) })) }); } catch {}
  }
  const dati = {
    formato: "pacchetto-ia/1", creato: new Date().toISOString().slice(0, 10),
    piano_da_creare: { id_suggerito: `${o.dal}-famiglia`, dal: o.dal, al: isoLocale(al), giorni: o.giorni, stagione: stag, zona: S.pref.zona || null, note_per_questa_settimana: o.nota || null },
    persone, preferenze: S.pref,
    di_stagione: Object.entries(alim).filter(([, v]) => (v.stagione || []).includes(stag)).map(([n]) => n),
    piani_recenti_da_non_ripetere: recenti,
    ...(o.alimenti && Object.keys(alim).length ? { alimenti_disponibili: alim } : {})
  };
  const conAlimenti = !!dati.alimenti_disponibili;
  const md = `# Pacchetto dati per creare un piano alimentare

Creato il ${dati.creato}. Questo file contiene tutto ciò che serve: istruzioni, formato della risposta e dati della famiglia.

## 1. Cosa devi fare

Sei il dietista-cuoco della famiglia. Scegli piatti e grammature: **calorie, macro, costi e lista della spesa li calcola un programma**, quindi non scriverli.

1. Leggi i dati (sezione 3): persone, preferenze, prodotti da comprare sempre, piani recenti.
2. ${conAlimenti ? "Usa **solo** alimenti di `alimenti_disponibili`, con il nome esatto (o un alias). Se te ne serve uno che manca, scegline un altro: i nomi sconosciuti fanno rifiutare il piano." : "La tabella degli alimenti non è allegata: usa nomi semplici e comuni (es. «petto di pollo», «pasta integrale»). I nomi sconosciuti verranno segnalati e andranno corretti."}
3. Per ogni persona rispetta: salute (celiachia, lattosio, allergie), cosa non vuole mangiare (\`evita\`), tipo di alimentazione, calorie consigliate (entro il 10% ogni giorno), percentuali dei macronutrienti (\`macro_percentuali_da_rispettare\`, in % delle calorie con 4 kcal/g per proteine e carboidrati e 9 kcal/g per i grassi; indicativamente \`macro_grammi_al_giorno\`; scarto massimo 5 punti sulla media della settimana), budget, minuti per pasto, frequenze (quante volte a settimana: un numero vale «almeno N», oppure \`{"min": a, "max": b}\` per un intervallo; si contano i pasti con quel gruppo o alimento), pasti fissi, stagione.
4. Non ripetere i piatti dei piani recenti. Varia durante la settimana; lo stesso piatto per più persone va bene, con grammature diverse.
5. Rispondi con **un solo file json**, senza altro testo, nel formato della sezione 2.

**Per questa richiesta:** piano dal ${o.dal} al ${dati.piano_da_creare.al} (${o.giorni} giorni, stagione: ${stag}). Usa come \`id\` del piano: \`${dati.piano_da_creare.id_suggerito}\`.${o.nota ? `\nNote per questa settimana: ${o.nota}` : ""}

## 2. Formato della risposta

- Campi del piano: \`id\`, \`titolo\`, \`dal\`, \`al\` (date AAAA-MM-GG), \`stagione\`, \`persone\`.
- Per ogni persona: \`id\` e \`nome\` (**uguali a quelli dei dati**) e \`giorni\`. Il profilo è già noto: non scriverlo.
- **Non scrivere** il blocco \`preferenze\`: si usano quelle dei dati (se lo scrivi, sostituisce le preferenze vere).
- Ogni giorno: \`giorno\` (minuscolo, in italiano), \`data\`, \`pasti\`. Ogni pasto: \`tipo\` (colazione, spuntino, pranzo, merenda, cena), \`piatto\`, \`minuti\` (facoltativo), \`ingredienti\`.
- Ogni ingrediente: \`nome\`, \`quantita\` (numero), \`unita\` (\`g\`, \`ml\`, oppure \`pz\` solo per gli alimenti che hanno \`peso_pz\`).
- Non scrivere: calorie, proteine, carboidrati, grassi, costi, reparti, lista della spesa, avvisi.
- L'esempio sotto serve solo per il formato: non copiarne i contenuti.

### Esempio

\`\`\`json
${esempio ? esempio.trim() : "{}"}
\`\`\`

## 3. Dati

\`\`\`json
${JSON.stringify(dati, null, 1)}
\`\`\`
`;
  return { dati, md };
}
function scarica(nome, testo, tipo) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([testo], { type: tipo })); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
function htmlPacchetto() {
  const fam = S.famiglia.persone;
  return `<article class="scheda"><h3>Pacchetto per l'IA</h3>
      <p class="mu piccolo">Un unico file con persone, preferenze, prodotti, alimenti e piani recenti, più le istruzioni: caricalo in una IA (Claude, Gemini, ChatGPT…) per farti creare il file del piano, poi caricalo dalla scheda <a href="#/carica">Carica</a>.</p>
      ${!fam.length ? '<div class="avviso attenzione">Non ci sono persone: aggiungile nella scheda <a href="#/famiglia">Famiglia</a>.</div>' : ""}
      <div class="griglia-campi"><label class="campo">Il piano inizia il<input id="x-dal" type="date" value="${prossimoLunedi()}"></label>
      <label class="campo">Giorni<select id="x-gg">${[1, 2, 3, 4, 5, 6, 7].map(n => `<option ${n === (+S.pref.giorni || 7) ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>
      <p class="mu piccolo" style="margin:8px 0 4px">Per chi</p><div class="chips" id="x-pers">${fam.map(x => `<label class="chip neutro" style="cursor:pointer"><input type="checkbox" value="${esc(x.id)}" checked> ${esc(x.nome)}</label>`).join("") || '<span class="mu">—</span>'}</div>
      <div class="chips" style="margin-top:10px"><label class="chip neutro" style="cursor:pointer"><input type="checkbox" id="x-rec" checked> piani recenti (per variare)</label><label class="chip neutro" style="cursor:pointer"><input type="checkbox" id="x-ali" checked> tabella degli alimenti</label></div>
      <label class="campo">Note per questa settimana (facoltative)<textarea id="x-nota" rows="2" placeholder="es. sabato siamo a cena fuori"></textarea></label>
      <div class="azioni"><button class="tasto pieno" id="x-md" type="button">Scarica per l'IA (.md)</button><button class="tasto" id="x-json" type="button">Scarica i dati (.json)</button><button class="tasto" id="x-copia" type="button">Copia il testo</button></div>
      <p class="piccolo" id="x-esito" role="status"></p></article>`;
}
function leghiPacchetto() {
  const esito = (t, c = "") => { const e = $("#x-esito"); e.textContent = t; e.className = "piccolo " + c; };
  const prepara = async () => {
    const o = { dal: $("#x-dal").value, giorni: parseInt($("#x-gg").value, 10), persone: [...document.querySelectorAll("#x-pers input:checked")].map(c => c.value), recenti: $("#x-rec").checked, alimenti: $("#x-ali").checked, nota: $("#x-nota").value.trim() };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.dal)) { esito("Scegli la data di inizio.", "ko"); return null; }
    if (!o.persone.length) { esito("Scegli almeno una persona (si aggiungono dalla scheda Famiglia).", "ko"); return null; }
    esito("Preparo il pacchetto…"); return costruisciPacchetto(o);
  };
  const nota = r => { const kb = Math.round(new TextEncoder().encode(r.md).length / 1024); return `Pronto: ${r.dati.persone.length} persone, ${S.pref.frequenze && Object.keys(S.pref.frequenze).length} frequenze, ${S.pref.prodotti_abituali.length} prodotti, ${Object.keys(r.dati.alimenti_disponibili || {}).length} alimenti, ${r.dati.piani_recenti_da_non_ripetere.length} piani recenti (${kb} KB).`; };
  $("#x-md").onclick = async () => { const r = await prepara(); if (r) { scarica(`pacchetto-ia-${r.dati.piano_da_creare.dal}.md`, r.md, "text/markdown"); esito(nota(r), "ok"); } };
  $("#x-json").onclick = async () => { const r = await prepara(); if (r) { scarica(`dati-ia-${r.dati.piano_da_creare.dal}.json`, JSON.stringify(r.dati, null, 1), "application/json"); esito(nota(r), "ok"); } };
  $("#x-copia").onclick = async () => { const r = await prepara(); if (!r) return; try { await navigator.clipboard.writeText(r.md); esito("Copiato. " + nota(r), "ok"); } catch { esito("Copia non riuscita: usa «Scarica per l'IA».", "ko"); } };
}
function vArchivio() {
  const nomi = { json: "JSON", pdf: "PDF", xlsx: "Excel" }, fam = S.famiglia.persone, id = S.piano?.id;
  mostra(`${htmlPacchetto()}
    <div class="intest"><h2>Archivio dei piani</h2><span class="mu">${S.indice.piani.length} salvati</span></div>
    ${S.indice.piani.length ? `<div class="elenco-piani">${S.indice.piani.map(v => `
    <div class="piano-riga ${v.id === id ? "attuale" : ""}"><div><h3>${esc(v.titolo)}${v.esempio ? ' <span class="etic t">esempio</span>' : ""}</h3><span class="mu piccolo">${data(v.dal)} – ${data(v.al)} · ${v.persone.map(esc).join(", ")}${v.costo_stimato ? " · " + euro(v.costo_stimato) : ""}</span></div>
    <div class="formati"><button class="tasto ${v.id === id ? "" : "pieno"}" type="button" data-apri="${esc(v.id)}">${v.id === id ? "In consultazione" : "Apri"}</button>${Object.entries(v.backup || {}).map(([f, u]) => `<a class="tasto" href="${esc(u)}" download>${esc(nomi[f] || f)}</a>`).join("")}<button class="tasto" type="button" data-elimina="${esc(v.id)}">Elimina</button></div></div>`).join("")}</div>` : '<div class="vuoto"><h3>Ancora nessun piano</h3><p>Quelli che pubblichi compaiono qui.</p></div>'}
    <p class="piccolo ${S.esitoElimina ? "ok" : ""}" id="e-esito" role="status">${esc(S.esitoElimina || "")}</p>`);
  S.esitoElimina = "";
  document.querySelectorAll("[data-apri]").forEach(b => b.onclick = async () => { await caricaPiano(b.dataset.apri); location.hash = "#/piano"; });
  document.querySelectorAll("[data-elimina]").forEach(b => b.onclick = async () => {
    const v = S.indice.piani.find(x => x.id === b.dataset.elimina); if (!v) return;
    const dire = (m, c = "") => { const e = $("#e-esito"); if (e) { e.textContent = m; e.className = "piccolo " + c; } };
    if (!leggi("gh_token", "")) return dire("Per eliminare serve il token di GitHub: salvalo nella scheda Carica.", "ko");
    if (!confirm(`Eliminare definitivamente «${v.titolo}»?\nVengono cancellati dal repository il piano e i suoi file json, pdf ed excel di backup.`)) return;
    document.querySelectorAll("[data-elimina]").forEach(x => x.disabled = true);
    dire("Elimino…");
    let r; try { r = await eliminaPiano(v.id, dire); } catch (e) { r = { ok: false, testo: "Errore di rete: " + e.message }; }
    if (!r.ok && !r.tolto) { dire(r.testo, "ko"); document.querySelectorAll("[data-elimina]").forEach(x => x.disabled = false); return; }
    // il piano non è più nell'elenco su GitHub: lo tolgo anche da quello che vedo (il sito pubblicato si aggiorna dopo)
    S.indice.piani = S.indice.piani.filter(x => x.id !== v.id);
    S.esitoElimina = r.testo;
    const lista = S.indice.piani;
    $("#sel-piano").innerHTML = lista.map(p => `<option value="${esc(p.id)}">${esc(p.titolo)}${p.esempio ? " (esempio)" : ""}</option>`).join("");
    if (S.piano?.id === v.id) {
      if (lista.length) await caricaPiano((lista.find(p => !p.esempio) || lista[0]).id);
      else { S.piano = null; S.voce = null; S.msg = `<div class="vuoto"><h3>Ancora nessun piano</h3><p>Crealo con <a href="#/nuovo">Nuovo piano</a> o caricalo dalla scheda <a href="#/carica">Carica</a>.</p></div>`; $("#sottotitolo").textContent = ""; }
    } else $("#sel-piano").value = S.piano?.id || "";
    disegna();
  });
  leghiPacchetto();
}

/* ---------- Carica un piano (json -> inbox/ del repository, poi lo elabora GitHub) ---------- */
const API = "https://api.github.com";
const b64 = t => { const b = new TextEncoder().encode(t); let s = ""; b.forEach(c => s += String.fromCharCode(c)); return btoa(s); };
const unb64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, "")), c => c.charCodeAt(0)));
const attendi = ms => new Promise(r => setTimeout(r, ms));
async function gh(metodo, percorso, corpo) {
  const r = await fetch(`${API}/repos/${CFG.repo}${percorso ? "/" + percorso : ""}`, { method: metodo, cache: "no-store", headers: { Authorization: "Bearer " + leggi("gh_token", ""), Accept: "application/vnd.github+json", ...(corpo ? { "Content-Type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const dati = r.status === 204 ? null : await r.json().catch(() => null);
  return { stato: r.status, dati };
}
/* Elimina un piano dal repository: lo toglie dall'indice, poi cancella dati/piani/<id>.json e i backup. */
async function eliminaPiano(id, avanza = () => {}) {
  if (!/^[a-z0-9-]+$/.test(id)) return { ok: false, testo: "Id del piano non valido." };
  const ramo = CFG.ramo, q = `?ref=${ramo}`;
  const test = await gh("GET", "");
  if (test.stato === 401) return { ok: false, testo: "GitHub non riconosce il token: salvane uno nuovo nella scheda Carica." };
  if (test.stato !== 200 || !test.dati?.permissions?.push) return { ok: false, testo: "Il token non può scrivere in questo repository (serve «Contents: Read and write»)." };
  // 1. indice: rilegge la versione di GitHub e toglie la voce (riprova se nel frattempo è cambiata)
  let fatto = false;
  for (let i = 0; i < 3 && !fatto; i++) {
    const g = await gh("GET", `contents/dati/index.json${q}`);
    if (g.stato !== 200) return { ok: false, testo: `Non riesco a leggere l'indice su GitHub (${g.stato}).` };
    let ind; try { ind = JSON.parse(unb64(g.dati.content)); } catch { return { ok: false, testo: "L'indice su GitHub non è leggibile." }; }
    if (!Array.isArray(ind.piani)) return { ok: false, testo: "L'indice su GitHub non è nel formato atteso." };
    ind.piani = ind.piani.filter(x => x.id !== id);
    const r = await gh("PUT", "contents/dati/index.json", { message: `Elimina il piano ${id} dall'indice`, content: b64(JSON.stringify({ ...ind }, null, 1)), sha: g.dati.sha, branch: ramo });
    if (r.stato === 200 || r.stato === 201) fatto = true;
    else if (r.stato !== 409 && r.stato !== 422) return { ok: false, testo: `GitHub ha risposto ${r.stato}: ${r.dati?.message || "errore"}` };
  }
  if (!fatto) return { ok: false, testo: "L'indice è stato modificato nel frattempo: riprova." };
  // 2. file del piano e backup
  const file = [`dati/piani/${id}.json`, ...["json", "pdf", "xlsx"].map(e => `backup/${id}.${e}`), `inbox/${id}.json`, `inbox/${id}.errori.txt`];
  const rimasti = [];
  for (const f of file) {
    avanza(`Elimino ${f}…`);
    const g = await gh("GET", `contents/${f}${q}`);
    if (g.stato === 404) continue;
    if (g.stato !== 200) { rimasti.push(f); continue; }
    const d = await gh("DELETE", `contents/${f}`, { message: `Elimina ${f}`, sha: g.dati.sha, branch: ramo });
    if (d.stato !== 200) rimasti.push(f);
  }
  if (rimasti.length) return { ok: false, tolto: true, testo: `Il piano non compare più nell'elenco, ma non sono riuscito a cancellare: ${rimasti.join(", ")}. Riprova o toglili da GitHub.` };
  return { ok: true, tolto: true, testo: "Piano eliminato. Il sito pubblicato si aggiorna in circa un minuto: se lo vedi ancora, riapri la pagina." };
}
function controllaPiano(p) {
  const e = [];
  if (!p || typeof p !== "object" || Array.isArray(p)) return ["Il file non contiene un piano (un oggetto json)."];
  if (!/^[a-z0-9-]+$/.test(p.id || "")) e.push("«id»: solo minuscole, numeri e trattini (es. 2026-12-14-famiglia).");
  for (const k of ["titolo", "dal", "al"]) if (!p[k]) e.push(`Manca «${k}».`);
  if (!Array.isArray(p.persone) || !p.persone.length) e.push("Manca «persone».");
  else p.persone.forEach((x, i) => {
    // il nome si può omettere se l'«id» è quello di una persona della scheda Famiglia (il nome viene da lì)
    const noto = S.famiglia.persone.find(f => f.id === String(x.id ?? "")), nome = x.nome || noto?.nome;
    if (!nome && !x.id) e.push(`Persona ${i + 1}: manca «id» o «nome».`);
    else if (!nome && S.famiglia.persone.length) e.push(`Persona ${i + 1}: l'id «${x.id}» non è nella Famiglia (ci sono: ${S.famiglia.persone.map(f => f.id).join(", ")}). Scrivi anche «nome» o correggi l'id.`);  // se la Famiglia non si legge, controlla GitHub
    if (!Array.isArray(x.giorni) || !x.giorni.length) e.push(`${nome || "Persona " + (i + 1)}: mancano i «giorni».`);
  });
  return e;
}
async function caricaUno(testo, nome, log) {
  let p; try { p = JSON.parse(testo); } catch (e) { return log(`${nome}: non è un json valido (${e.message}).`, "grave"); }
  const e = controllaPiano(p); if (e.length) return log(`${nome}: ${e.join(" ")}`, "grave");
  const via = `inbox/${p.id}.json`, ramo = CFG.ramo;
  const sostituisce = S.indice.piani.some(x => x.id === p.id);
  log(`${p.titolo}: invio a GitHub…${sostituisce ? " (sostituisce il piano con lo stesso id)" : ""}`, "info");
  const vecchioErr = await gh("GET", `contents/inbox/${p.id}.errori.txt?ref=${ramo}`);
  if (vecchioErr.stato === 200) await gh("DELETE", `contents/inbox/${p.id}.errori.txt`, { message: "Toglie un vecchio errore", sha: vecchioErr.dati.sha, branch: ramo });
  const esiste = await gh("GET", `contents/${via}?ref=${ramo}`);
  const r = await gh("PUT", `contents/${via}`, { message: `Carica il piano ${p.id}`, content: b64(testo), branch: ramo, ...(esiste.stato === 200 ? { sha: esiste.dati.sha } : {}) });
  if (r.stato === 401) return log("GitHub non riconosce il token: crealo di nuovo e salvalo.", "grave");
  if (r.stato === 403 || r.stato === 404) return log("Il token non può scrivere in questo repository: serve il permesso «Contents: Read and write» sul repository dei piani.", "grave");
  if (r.stato !== 200 && r.stato !== 201) return log(`GitHub ha risposto ${r.stato}: ${r.dati?.message || "errore"}`, "grave");
  log(`${p.titolo}: caricato. GitHub lo sta elaborando…`, "info");
  for (let i = 0; i < 24; i++) {
    await attendi(8000);
    const er = await gh("GET", `contents/inbox/${p.id}.errori.txt?ref=${ramo}`);
    if (er.stato === 200) return log(`${p.titolo}: NON pubblicato.\n${unb64(er.dati.content)}`, "grave");
    const f = await gh("GET", `contents/${via}?ref=${ramo}`);
    if (f.stato === 404) return log(`${p.titolo}: pubblicato. Il sito si aggiorna in circa un minuto: poi tocca «Ricarica».`, "ok");
  }
  log(`${p.titolo}: ancora in attesa. Controlla la scheda Actions del repository: https://github.com/${CFG.repo}/actions`, "attenzione");
}
function htmlCarica(nuovo = false) {
  const token = leggi("gh_token", "");
  return `    ${!CFG.repo ? '<div class="avviso grave">Manca <code>dati/config.json</code>: non so in quale repository caricare.</div>' : ""}
    <p class="mu">Scegli il file json preparato dall'assistente (o incollalo): il sito lo invia a GitHub, che calcola calorie e spesa, controlla il piano, crea pdf ed excel e aggiorna il sito.</p>
    <article class="scheda"><h3>${nuovo ? "" : "1. "}Token di GitHub</h3>
      ${token ? `<p class="ok">Token salvato su questo dispositivo.</p><div class="azioni"><button class="tasto" id="verifica" type="button">Verifica</button><button class="tasto" id="togli" type="button">Rimuovi il token</button></div>`
      : `<p class="mu piccolo">Serve una sola volta. Su GitHub: <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b>. Scegli <b>solo questo repository</b> (${esc(CFG.repo || "")}) e il permesso <b>Contents: Read and write</b>. Il token resta solo su questo dispositivo e viene inviato solo a GitHub, ma vale per tutti i siti <code>github.io</code> del tuo account su questo browser. Chiunque usi il tuo telefono potrebbe usarlo: scegli una scadenza breve e rimuovilo se non ti serve.</p>
      <p><a class="tasto" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Crea il token su GitHub</a></p>
      <label class="campo">Incolla qui il token<input id="tk" type="password" autocomplete="off" placeholder="github_pat_…"></label>
      <div class="azioni"><button class="tasto pieno" id="salvatk" type="button">Salva il token</button></div>`}
      <p class="piccolo" id="esito-tk" role="status"></p></article>
    <article class="scheda"><h3>${nuovo ? "" : "2. "}Il file del piano</h3>
      <label class="campo">Scegli uno o più file json<input id="file" type="file" accept=".json,application/json" multiple></label>
      <label class="campo">Oppure incolla il testo<textarea id="testo" rows="6" spellcheck="false" placeholder='{"id": "...", "titolo": "...", ...}'></textarea></label>
      <div class="azioni"><button class="tasto pieno" id="invia" type="button" ${token && CFG.repo ? "" : "disabled"}>Carica il piano</button><button class="tasto" id="ricarica" type="button">Ricarica</button></div>
      <div id="registro" role="log" aria-live="polite"></div></article>`;
}
function leghiCarica(rida) {
  const esito = (t, c = "") => { const e = $("#esito-tk"); e.textContent = t; e.className = "piccolo " + c; };
  $("#salvatk")?.addEventListener("click", () => { const v = $("#tk").value.trim(); if (!v) return esito("Incolla il token.", "ko"); salva("gh_token", v); rida(); });
  $("#togli")?.addEventListener("click", () => { salva("gh_token", ""); rida(); });
  $("#verifica")?.addEventListener("click", async () => {
    esito("Controllo…"); const r = await gh("GET", "").catch(() => ({ stato: 0 }));
    esito(r.stato === 200 && r.dati?.permissions?.push ? "Il token funziona e può scrivere." : r.stato === 401 ? "Token non valido o scaduto." : "Il token non può scrivere in questo repository.", r.stato === 200 && r.dati?.permissions?.push ? "ok" : "ko");
  });
  $("#ricarica").onclick = () => location.reload();
  $("#invia").onclick = async () => {
    const reg = $("#registro"), btn = $("#invia"); reg.innerHTML = "";
    const log = (t, c = "info") => { const d = document.createElement("div"); d.className = "avviso " + (c === "ok" ? "" : c); d.style.whiteSpace = "pre-wrap"; if (c === "ok") d.style.background = "var(--ac-soft)"; d.textContent = t; reg.appendChild(d); };
    const lavori = [];
    for (const f of $("#file").files) lavori.push([await f.text(), f.name]);
    if ($("#testo").value.trim()) lavori.push([$("#testo").value, "testo incollato"]);
    if (!lavori.length) return log("Scegli un file o incolla il testo.", "attenzione");
    btn.disabled = true;
    try { for (const [t, n] of lavori) await caricaUno(t, n, log); }
    catch (e) { log("Errore di rete: " + e.message, "grave"); }
    btn.disabled = false;
  };
}
function vNuovo() {
  const n = S.indice?.piani.filter(x => !x.esempio).length || 0;
  mostra(`<div class="intest"><h2>Nuovo piano alimentare</h2></div>
    <p class="mu">Tre passi: prepara i dati per l'IA, fai creare il piano, caricalo qui. ${n ? `Ci sono già ${n} ${n === 1 ? "piano" : "piani"} (si trovano nell'<a href="#/archivio">Archivio</a>).` : ""}</p>
    <h3 class="passo"><span>1</span>Prepara i dati per l'IA</h3>${htmlPacchetto()}
    <h3 class="passo"><span>2</span>Fai creare il piano all'IA</h3>
    <article class="scheda"><p>Apri Claude, Gemini o ChatGPT (meglio un progetto con le istruzioni già inserite), allega il file scaricato oppure incolla il testo copiato, e invia. L'IA risponde con un file <b>.json</b>: salvalo sul telefono.</p>
      <p class="mu piccolo">Se invece ti risponde con del testo, copialo e incollalo nel passo 3.</p></article>
    <h3 class="passo"><span>3</span>Carica il piano</h3>${htmlCarica(true)}`);
  leghiPacchetto(); leghiCarica(vNuovo);
}
function vCarica() {
  const token = leggi("gh_token", "");
  mostra(`<div class="intest"><h2>Carica un piano</h2></div>
    ${htmlCarica()}`);
  leghiCarica(vCarica);
}

avvia();
