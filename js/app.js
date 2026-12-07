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
const S = { indice: null, piano: null, persona: null, giorno: 0, modo: leggi("modo", "giorno"), scope: leggi("scope", "persona") };

/* ---------- caricamento ---------- */
async function json(url) {
  const r = await fetch(url, { cache: "no-cache" });
  if (!r.ok) throw new Error(url + " → " + r.status);
  return r.json();
}
async function avvia() {
  document.documentElement.dataset.tema = leggi("tema", "") || "";
  $("#menu").innerHTML = SEZIONI.map(([id, nome]) => `<a href="#/${id}" data-id="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONE[id] || ICONE.piano}</svg><span>${nome}</span></a>`).join("");
  $("#tema").onclick = () => {
    const scuro = getComputedStyle(document.documentElement).colorScheme === "dark";
    const t = scuro ? "chiaro" : "scuro"; document.documentElement.dataset.tema = t; salva("tema", t);
  };
  window.addEventListener("hashchange", () => { if (location.hash.startsWith("#/") || !location.hash) disegna(); });
  document.querySelector(".salta").addEventListener("click", e => { e.preventDefault(); $("#contenuto").focus(); });
  try { Object.assign(CFG, await json("dati/config.json")); } catch {}
  try { S.indice = await json("dati/index.json"); }
  catch (e) { S.indice = { piani: [] }; S.msg = `<div class="vuoto"><h3>Non riesco a leggere i piani</h3><p>${esc(e.message)}</p><p class="piccolo">Se apri il file direttamente dal computer, usa l'indirizzo online del sito.</p></div>`; return disegna(); }
  const lista = S.indice.piani;
  if (!lista.length) { S.msg = `<div class="vuoto"><h3>Ancora nessun piano</h3><p>Caricalo dalla scheda <a href="#/carica">Carica</a>.</p></div>`; return disegna(); }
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
function sezione() { const h = (location.hash || "#/piano").slice(2); return SEZIONI.some(s => s[0] === h) ? h : "piano"; }
const colore = t => `style="--cp:var(--c-${PASTI.includes(t) ? t : "x"},var(--ac))"`;
const oggiLocale = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const iniz = n => n.split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();
function totaleGiorno(g) { return g.pasti.reduce((a, p) => ({ kcal: a.kcal + (p.kcal || 0), proteine: a.proteine + (p.proteine || 0), carboidrati: a.carboidrati + (p.carboidrati || 0), grassi: a.grassi + (p.grassi || 0) }), { kcal: 0, proteine: 0, carboidrati: 0, grassi: 0 }); }

function disegna() {
  const sez = sezione();
  if (!S.piano) {  // nessun piano: la scheda Carica funziona lo stesso
    document.querySelectorAll("#menu a").forEach(a => a.dataset.id === sez ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    $("#scelta-persona").hidden = true; $("#avviso-esempio").hidden = true;
    return sez === "carica" ? vCarica() : mostra(S.msg || '<p class="caricamento">Carico i piani…</p>');
  }
  document.querySelectorAll("#menu a").forEach(a => a.dataset.id === sez ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const conPersona = ["piano", "spesa", "regole"].includes(sez) && S.piano.persone.length > 1 && !(sez === "spesa" && S.scope === "famiglia");
  const sp = $("#scelta-persona"); sp.hidden = !conPersona;
  if (conPersona) {
    sp.innerHTML = S.piano.persone.map(p => `<button class="pillola" type="button" data-p="${esc(p.id)}" aria-pressed="${p.id === S.persona}"><span class="ini">${esc(iniz(p.nome))}</span>${esc(p.nome)}</button>`).join("");
    sp.querySelectorAll("button").forEach(b => b.onclick = () => { S.persona = b.dataset.p; disegna(); });
  }
  ({ piano: vPiano, spesa: vSpesa, famiglia: vFamiglia, dispensa: vDispensa, regole: vRegole, archivio: vArchivio, carica: vCarica })[sez]();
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
    <div class="azioni"><button class="tasto" type="button" onclick="print()">Stampa</button></div>`);
  document.querySelectorAll(".giorno").forEach(b => b.onclick = () => { S.giorno = +b.dataset.g; vPiano(); });
  document.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { S.modo = b.dataset.m; salva("modo", S.modo); vPiano(); });
}
function pasto(p) {
  const tag = (p.tag || []).map(t => `<span class="etic t">${esc(t)}</span>`).join("");
  return `<article class="pasto" ${colore(p.tipo)}><div class="tipo">${esc(p.tipo)}</div><h3>${esc(p.piatto)}</h3>
    <div class="meta"><span class="etic k">${num(p.kcal)} kcal</span>${[["P", p.proteine], ["C", p.carboidrati], ["G", p.grassi]].filter(x => x[1] != null).map(x => `<span class="etic">${x[0]} ${esc(num(x[1]))}</span>`).join("")}${p.minuti ? `<span class="etic">${esc(p.minuti)} min</span>` : ""}${tag}</div>
    <ul>${p.ingredienti.map(i => `<li><span>${esc(i.nome)}</span><b>${num(i.quantita)} ${esc(i.unita)}</b></li>`).join("")}</ul>${p.nota ? `<p class="nota">${esc(p.nota)}</p>` : ""}</article>`;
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
    <div class="azioni"><button class="tasto" id="copia" type="button">Copia la lista</button><button class="tasto" type="button" onclick="print()">Stampa</button><button class="tasto" id="azzera" type="button">Togli le spunte</button></div><p class="mu piccolo" id="esito" role="status"></p>`);
  document.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { S.scope = b.dataset.s; salva("scope", S.scope); disegna(); });
  document.querySelectorAll(".voce input").forEach(c => c.onchange = () => { c.checked ? presi.add(c.dataset.k) : presi.delete(c.dataset.k); salva(chiave, [...presi]); c.closest(".voce").classList.toggle("preso", c.checked); });
  $("#azzera").onclick = () => { salva(chiave, []); vSpesa(); };
  $("#copia").onclick = async () => {
    const t = Object.keys(reparti).sort().map(r => r.toUpperCase() + "\n" + reparti[r].map(v => `- ${v.nome}: ${num(v.quantita)} ${v.unita}`).join("\n")).join("\n\n");
    try { await navigator.clipboard.writeText(t); $("#esito").textContent = "Lista copiata."; } catch { $("#esito").textContent = "Copia non riuscita: usa Stampa."; }
  };
}

/* ---------- Famiglia ---------- */
function vFamiglia() {
  const sch = pe => {
    const pr = pe.profilo || {}, ob = pe.obiettivi || {}, m = ob.macro_g || {};
    const dl = [["Età", pr.eta && pr.eta + " anni"], ["Peso", pr.peso_kg && num(pr.peso_kg) + " kg"], ["Altezza", pr.altezza_cm && pr.altezza_cm + " cm"], ["Attività", pr.attivita], ["Obiettivo", pr.obiettivo], ["Alimentazione", pr.alimentazione]].filter(x => x[1]);
    return `<article class="scheda"><div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><span class="pillola" style="padding:0;border:0;background:none"><span class="ini" style="width:46px;height:46px;font-size:1.1rem">${esc(iniz(pe.nome))}</span></span><div><h3>${esc(pe.nome)}</h3><span class="mu piccolo">${num(ob.kcal)} kcal al giorno</span></div></div>
      <dl class="dati">${dl.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join("")}</dl>
      ${m.proteine ? `<p class="mu piccolo" style="margin:12px 0 4px">Obiettivo giornaliero</p><div class="chips">${[["P", m.proteine], ["C", m.carboidrati], ["G", m.grassi]].filter(x => x[1] != null).map(x => `<span class="chip">${x[0]} ${esc(num(x[1]))} g</span>`).join("")}</div>` : ""}
      ${pr.salute?.length ? `<p class="mu piccolo" style="margin:12px 0 4px">Salute</p><div class="chips">${pr.salute.map(x => `<span class="chip neutro">${esc(x)}</span>`).join("")}</div>` : ""}
      ${pr.evita?.length ? `<p class="mu piccolo" style="margin:12px 0 4px">Non voglio mangiare</p><div class="chips">${pr.evita.map(x => `<span class="chip no">${esc(x)}</span>`).join("")}</div>` : ""}
      ${(pe.avvisi || []).map(a => `<div class="avviso ${esc(a.livello || "")}" style="margin-top:12px">${esc(a.testo)}</div>`).join("")}</article>`;
  };
  mostra(`<div class="intest"><h2>Famiglia</h2><span class="mu">${S.piano.persone.length} persone</span></div><div class="griglia">${S.piano.persone.map(sch).join("")}</div>`);
}

/* ---------- Dispensa ---------- */
function vDispensa() {
  const p = S.piano, pr = p.preferenze || {};
  const lista = (t, a, cl = "") => `<article class="scheda"><h3>${t}</h3>${a?.length ? `<div class="chips">${a.map(x => `<span class="chip ${cl}">${esc(x)}</span>`).join("")}</div>` : `<p class="mu">Niente da mostrare.</p>`}</article>`;
  mostra(`<div class="intest"><h2>Dispensa e stagione</h2><span class="mu" style="text-transform:capitalize">${esc(p.stagione || "")}${p.zona ? " · " + esc(p.zona) : ""}</span></div>
    <div class="griglia">${lista("Di stagione adesso", p.di_stagione)}${lista("Già in casa", pr.in_casa, "neutro")}</div>`);
}

/* ---------- Preferenze ---------- */
function vRegole() {
  const p = S.piano, pr = p.preferenze || {}, pe = persona();
  const conta = tag => pe.giorni.reduce((n, g) => n + g.pasti.filter(x => (x.tag || []).includes(tag)).length, 0);
  const fre = Object.entries(pr.frequenze || {});
  mostra(`<div class="intest"><h2>Regole del piano</h2></div>
    <div class="cifre"><div class="cifra"><b>${esc(pr.giorni ?? pe.giorni.length)}</b><span>giorni</span></div><div class="cifra"><b>${(pr.pasti || []).length || "—"}</b><span>pasti al giorno</span></div><div class="cifra"><b>${esc(pr.minuti_per_pasto ?? "—")}</b><span>minuti per pasto</span></div><div class="cifra"><b>${pr.budget_settimanale ? euro(pr.budget_settimanale) : "—"}</b><span>budget settimanale</span></div></div>
    <div class="griglia"><article class="scheda"><h3>Quali pasti</h3><div class="chips">${(pr.pasti || []).map(x => `<span class="chip" style="text-transform:capitalize">${esc(x)}</span>`).join("")}</div></article>
    <article class="scheda"><h3>Quante volte a settimana</h3>${fre.length ? fre.map(([k, v]) => { const n = conta(k), ok = n >= v; return `<div class="freq"><b>${esc(k)}</b><span class="esito ${ok ? "ok" : "ko"}">${n} su ${esc(v)} ${ok ? "✓" : ""}</span></div>`; }).join("") + `<p class="piccolo mu" style="margin-top:8px">${pr.tassativo ? "Frequenze tassative." : "Frequenze indicative."} Conteggio per ${esc(pe.nome)}.</p>` : `<p class="mu">Nessuna frequenza indicata.</p>`}</article>
    ${pr.pasti_fissi?.length ? `<article class="scheda"><h3>Pasti fissi</h3><div class="chips">${pr.pasti_fissi.map(x => `<span class="chip neutro">${esc(typeof x === "string" ? x : x.piatto)}</span>`).join("")}</div></article>` : ""}
    ${p.note ? `<article class="scheda"><h3>Note del piano</h3><p>${esc(p.note)}</p></article>` : ""}</div>`);
}

/* ---------- Archivio ---------- */
function vArchivio() {
  const nomi = { json: "JSON", pdf: "PDF", xlsx: "Excel" };
  mostra(`<div class="intest"><h2>Archivio dei piani</h2><span class="mu">${S.indice.piani.length} salvati</span></div><div class="elenco-piani">${S.indice.piani.map(v => `
    <div class="piano-riga ${v.id === S.piano.id ? "attuale" : ""}"><div><h3>${esc(v.titolo)}${v.esempio ? ' <span class="etic t">esempio</span>' : ""}</h3><span class="mu piccolo">${data(v.dal)} – ${data(v.al)} · ${v.persone.map(esc).join(", ")}${v.costo_stimato ? " · " + euro(v.costo_stimato) : ""}</span></div>
    <div class="formati"><button class="tasto ${v.id === S.piano.id ? "" : "pieno"}" type="button" data-apri="${esc(v.id)}">${v.id === S.piano.id ? "In consultazione" : "Apri"}</button>${Object.entries(v.backup || {}).map(([f, u]) => `<a class="tasto" href="${esc(u)}" download>${nomi[f] || f}</a>`).join("")}</div></div>`).join("")}</div>`);
  document.querySelectorAll("[data-apri]").forEach(b => b.onclick = async () => { await caricaPiano(b.dataset.apri); location.hash = "#/piano"; });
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
function controllaPiano(p) {
  const e = [];
  if (!p || typeof p !== "object" || Array.isArray(p)) return ["Il file non contiene un piano (un oggetto json)."];
  if (!/^[a-z0-9-]+$/.test(p.id || "")) e.push("«id»: solo minuscole, numeri e trattini (es. 2026-12-14-famiglia).");
  for (const k of ["titolo", "dal", "al"]) if (!p[k]) e.push(`Manca «${k}».`);
  if (!Array.isArray(p.persone) || !p.persone.length) e.push("Manca «persone».");
  else p.persone.forEach((x, i) => { if (!x.nome) e.push(`Persona ${i + 1}: manca «nome».`); if (!Array.isArray(x.giorni) || !x.giorni.length) e.push(`${x.nome || "Persona " + (i + 1)}: mancano i «giorni».`); });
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
function vCarica() {
  const token = leggi("gh_token", "");
  mostra(`<div class="intest"><h2>Carica un piano</h2></div>
    ${!CFG.repo ? '<div class="avviso grave">Manca <code>dati/config.json</code>: non so in quale repository caricare.</div>' : ""}
    <p class="mu">Scegli il file json preparato dall'assistente (o incollalo): il sito lo invia a GitHub, che calcola calorie e spesa, controlla il piano, crea pdf ed excel e aggiorna il sito.</p>
    <article class="scheda"><h3>1. Token di GitHub</h3>
      ${token ? `<p class="ok">Token salvato su questo dispositivo.</p><div class="azioni"><button class="tasto" id="verifica" type="button">Verifica</button><button class="tasto" id="togli" type="button">Rimuovi il token</button></div>`
      : `<p class="mu piccolo">Serve una sola volta. Su GitHub: <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b>. Scegli <b>solo questo repository</b> (${esc(CFG.repo || "")}) e il permesso <b>Contents: Read and write</b>. Il token resta solo su questo dispositivo e viene inviato solo a GitHub, ma vale per tutti i siti <code>github.io</code> del tuo account su questo browser. Chiunque usi il tuo telefono potrebbe usarlo: scegli una scadenza breve e rimuovilo se non ti serve.</p>
      <p><a class="tasto" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Crea il token su GitHub</a></p>
      <label class="campo">Incolla qui il token<input id="tk" type="password" autocomplete="off" placeholder="github_pat_…"></label>
      <div class="azioni"><button class="tasto pieno" id="salvatk" type="button">Salva il token</button></div>`}
      <p class="piccolo" id="esito-tk" role="status"></p></article>
    <article class="scheda"><h3>2. Il piano</h3>
      <label class="campo">Scegli uno o più file json<input id="file" type="file" accept=".json,application/json" multiple></label>
      <label class="campo">Oppure incolla il testo<textarea id="testo" rows="6" spellcheck="false" placeholder='{"id": "...", "titolo": "...", ...}'></textarea></label>
      <div class="azioni"><button class="tasto pieno" id="invia" type="button" ${token && CFG.repo ? "" : "disabled"}>Carica il piano</button><button class="tasto" id="ricarica" type="button">Ricarica</button></div>
      <div id="registro" role="log" aria-live="polite"></div></article>`);
  const esito = (t, c = "") => { const e = $("#esito-tk"); e.textContent = t; e.className = "piccolo " + c; };
  $("#salvatk")?.addEventListener("click", () => { const v = $("#tk").value.trim(); if (!v) return esito("Incolla il token.", "ko"); salva("gh_token", v); vCarica(); });
  $("#togli")?.addEventListener("click", () => { salva("gh_token", ""); vCarica(); });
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

avvia();
