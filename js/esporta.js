"use strict";
/* Esporta il piano e la lista della spesa in PDF, Excel, Word, Markdown e JSON.
   Tutto avviene nel browser, senza librerie esterne: i file zip (xlsx, docx) e il pdf si scrivono a mano.
   Uso:  const m = Esporta.modello(piano, { chi: "famiglia" | <id persona>, cosa: "piano" | "spesa" | "tutto" });
         const f = Esporta.crea("pdf" | "xlsx" | "docx" | "md" | "json", m);   // { nome, tipo, byte }
         Esporta.scarica(f);                                                      */
(function (g) {
  const PASTI = ["colazione", "spuntino", "pranzo", "merenda", "cena"];
  const nf = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }), nf2 = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = n => nf.format(n), eur = n => nf2.format(n) + " €";
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const dataBreve = d => d ? new Date(d + "T12:00:00").toLocaleDateString("it-IT", { day: "numeric", month: "long" }) : "";
  const slug = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "file";
  const R = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

  /* ---------- il modello: i dati da esportare ---------- */
  function aggrega(persone) {
    const mappa = new Map();
    persone.forEach(pe => (pe.giorni || []).forEach(gg => (gg.pasti || []).forEach(p => (p.ingredienti || []).forEach(i => {
      const k = i.nome + "|" + i.unita, v = mappa.get(k) || { nome: i.nome, unita: i.unita, quantita: 0, reparto: i.reparto || "Altro", costo: 0 };
      v.quantita += i.quantita; v.costo += i.costo || 0; mappa.set(k, v);
    }))));
    return [...mappa.values()];
  }
  function modello(piano, o = {}) {
    const pers = piano.persone || [], cosa = ["piano", "spesa", "tutto"].includes(o.cosa) ? o.cosa : "tutto";
    const tutti = !o.chi || o.chi === "famiglia", scelti = tutti ? pers : pers.filter(x => x.id === o.chi), sel = scelti.length ? scelti : pers.slice(0, 1);
    const fam = sel.length === pers.length;
    const m = { id: piano.id, titolo: piano.titolo, dal: piano.dal, al: piano.al, periodo: piano.dal ? `${dataBreve(piano.dal)} – ${dataBreve(piano.al)}` : "",
      soggetto: fam && pers.length > 1 ? "Tutta la famiglia" : sel.map(x => x.nome).join(", "), cosa, piano: null, spesa: null, creato: new Date().toISOString().slice(0, 10) };
    if (cosa !== "spesa") m.piano = sel.map(pe => ({ id: pe.id, nome: pe.nome, kcal_obiettivo: pe.obiettivi?.kcal ?? null, giorni: (pe.giorni || []).map(gg => {
      const pasti = [...(gg.pasti || [])].sort((a, b) => PASTI.indexOf(a.tipo) - PASTI.indexOf(b.tipo)).map(p => ({ tipo: p.tipo, piatto: p.piatto, minuti: p.minuti ?? null, kcal: p.kcal ?? null, proteine: p.proteine ?? null, carboidrati: p.carboidrati ?? null, grassi: p.grassi ?? null,
        ingredienti: (p.ingredienti || []).map(i => ({ nome: i.nome, quantita: i.quantita, unita: i.unita })), nota: p.nota || "" }));
      const t = k => R(pasti.reduce((a, p) => a + (p[k] || 0), 0));
      return { giorno: gg.giorno, data: gg.data || "", titolo: cap(gg.giorno || "") + (gg.data ? " " + dataBreve(gg.data) : ""), kcal: t("kcal"), proteine: t("proteine"), carboidrati: t("carboidrati"), grassi: t("grassi"), pasti };
    }) }));
    if (cosa !== "piano") {
      const voci = fam && pers.length > 1 && piano.spesa?.length ? piano.spesa : aggrega(sel);
      const casa = (piano.preferenze?.in_casa || []).map(x => String(x).toLowerCase()), incasa = v => casa.includes(String(v.nome).toLowerCase());
      const rep = {}; voci.forEach(v => (rep[v.reparto || "Altro"] ||= []).push({ nome: v.nome, quantita: R(v.quantita, 1), unita: v.unita, costo: v.costo ? R(v.costo, 2) : null, in_casa: incasa(v) }));
      const bud = fam ? piano.preferenze?.budget_settimanale : null;
      m.spesa = { reparti: Object.keys(rep).sort((a, b) => a.localeCompare(b, "it")).map(n => ({ nome: n, voci: rep[n].sort((a, b) => a.nome.localeCompare(b.nome, "it")) })),
        prodotti: voci.length, costo: voci.some(v => v.costo) ? R(voci.filter(v => !incasa(v)).reduce((a, v) => a + (v.costo || 0), 0), 2) : null, budget: bud || null };
    }
    return m;
  }

  /* Gli alimenti della Dispensa. quali: "tutti" | "usabili" */
  function modelloAlimenti(alim, o = {}) {
    const quali = o.quali === "usabili" ? "usabili" : "tutti";
    const voci = Object.entries(alim || {}).filter(([, v]) => quali === "tutti" || v.usabile !== false).map(([nome, v]) => ({ nome, reparto: v.reparto || "Altro", categoria: v.categoria || "", euro_kg: v.euro_kg ?? null,
      kcal: v.kcal ?? null, proteine: v.p ?? null, carboidrati: v.c ?? null, grassi: v.g ?? null, contiene: v.contiene || [], gruppi: v.tag || [], altri_nomi: v.alias || [], peso_pezzo_g: v.peso_pz ?? null, usabile: v.usabile !== false, aggiunto_da_te: !!v.personale }));
    const rep = {}; voci.forEach(v => (rep[v.reparto] ||= []).push(v));
    return { titolo: "Alimenti della Dispensa", periodo: "", soggetto: "", cosa: "alimenti", quali, creato: new Date().toISOString().slice(0, 10),
      totale: voci.length, usabili: voci.filter(v => v.usabile).length,
      reparti: Object.keys(rep).sort((a, b) => a.localeCompare(b, "it")).map(n => ({ nome: n, alimenti: rep[n].sort((a, b) => a.nome.localeCompare(b.nome, "it")) })) };
  }

  /* ---------- blocchi: una descrizione neutra che usano md, word e pdf ---------- */
  function blocchi(m) {
    const b = [{ t: "h", l: 1, x: m.titolo }, { t: "p", x: [m.periodo, m.soggetto].filter(Boolean).join(" · ") }];
    const qt = v => `${num(v.quantita)} ${v.unita}`;
    if (m.reparti && m.cosa === "alimenti") {
      b[1].x = `${m.totale} alimenti${m.quali === "usabili" ? " usabili nei piani" : ` (${m.usabili} usabili nei piani)`} · valori per 100 g · prezzo al kg`;
      m.reparti.forEach(r => {
        b.push({ t: "h", l: 3, x: r.nome });
        r.alimenti.forEach((v, i) => b.push({ t: "al", prima: i === 0, nome: v.nome, prezzo: v.euro_kg != null ? eur(v.euro_kg) : "", kcal: v.kcal != null ? num(v.kcal) : "", p: v.proteine != null ? num(v.proteine) : "", c: v.carboidrati != null ? num(v.carboidrati) : "", g: v.grassi != null ? num(v.grassi) : "",
          nota: [v.contiene.length ? "contiene: " + v.contiene.join(", ") : "", v.gruppi.length ? "gruppo: " + v.gruppi.join(", ") : "", v.altri_nomi.length ? "anche: " + v.altri_nomi.join(", ") : "", v.usabile ? "" : "non usabile nei piani", v.aggiunto_da_te ? "aggiunto da te" : ""].filter(Boolean).join(" · ") }));
      });
      return b;
    }
    if (m.piano) {
      b.push({ t: "h", l: 2, x: "Piano alimentare" });
      const molte = m.piano.length > 1;
      m.piano.forEach(pe => {
        if (molte) { b.push({ t: "h", l: 3, x: pe.nome }); if (pe.kcal_obiettivo) b.push({ t: "p", x: `Obiettivo: ${num(pe.kcal_obiettivo)} kcal al giorno` }); }
        else if (pe.kcal_obiettivo) b.push({ t: "p", x: `Obiettivo: ${num(pe.kcal_obiettivo)} kcal al giorno` });
        pe.giorni.forEach(gg => {
          b.push({ t: "h", l: molte ? 4 : 3, x: gg.titolo });
          b.push({ t: "p", x: `${num(gg.kcal)} kcal · proteine ${num(gg.proteine)} g · carboidrati ${num(gg.carboidrati)} g · grassi ${num(gg.grassi)} g` });
          gg.pasti.forEach(p => b.push({ t: "pasto", tipo: cap(p.tipo), piatto: p.piatto,
            meta: [p.minuti ? `${p.minuti} min` : "", p.kcal != null ? `${num(p.kcal)} kcal` : "", p.proteine != null ? `P ${num(p.proteine)} g` : "", p.carboidrati != null ? `C ${num(p.carboidrati)} g` : "", p.grassi != null ? `G ${num(p.grassi)} g` : ""].filter(Boolean).join(" · "),
            ing: p.ingredienti.map(i => `${i.nome} ${qt(i)}`).join(" · "), nota: p.nota }));
        });
      });
    }
    if (m.spesa) {
      b.push({ t: "h", l: 2, x: "Lista della spesa" });
      b.push({ t: "p", x: [`${m.spesa.prodotti} prodotti`, m.spesa.costo != null ? `spesa stimata ${eur(m.spesa.costo)}` : "", m.spesa.budget ? `budget ${eur(m.spesa.budget)}` : ""].filter(Boolean).join(" · ") });
      m.spesa.reparti.forEach(r => {
        b.push({ t: "h", l: 3, x: r.nome });
        r.voci.forEach(v => b.push({ t: "voce", nome: v.nome, q: qt(v), costo: v.costo != null ? eur(v.costo) : "", casa: v.in_casa }));
      });
      if (m.spesa.costo != null) b.push({ t: "tot", x: "Totale stimato (esclusi i prodotti già in casa)", v: eur(m.spesa.costo) });
    }
    return b;
  }

  /* ---------- Markdown ---------- */
  function markdown(m) {
    const out = [];
    blocchi(m).forEach(k => {
      if (k.t === "h") out.push("\n" + "#".repeat(k.l) + " " + k.x + "\n");
      else if (k.t === "p") out.push(k.x + "\n");
      else if (k.t === "pasto") out.push(`- **${k.tipo}** · ${k.piatto}${k.meta ? ` _(${k.meta})_` : ""}${k.ing ? `\n  - ${k.ing}` : ""}${k.nota ? `\n  - Nota: ${k.nota}` : ""}`);
      else if (k.t === "voce") out.push(`- [ ] ${k.nome}: ${k.q}${k.costo ? " · " + k.costo : ""}${k.casa ? " _(già in casa)_" : ""}`);
      else if (k.t === "tot") out.push(`\n**${k.x}: ${k.v}**`);
      else if (k.t === "al") out.push(`- **${k.nome}**${k.prezzo ? ` · ${k.prezzo}/kg` : ""}${k.kcal ? ` · ${k.kcal} kcal` : ""} _(P ${k.p || 0} g · C ${k.c || 0} g · G ${k.g || 0} g)_${k.nota ? `\n  - ${k.nota}` : ""}`);
    });
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }

  /* ---------- ZIP (senza compressione) per xlsx e docx ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const utf8 = s => new TextEncoder().encode(s);
  function zip(files) {  // files: [[nome, testo], ...]
    const d = new Date(), ora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), giorno = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parti = [], centrale = []; let pos = 0;
    for (const [nome, testo] of files) {
      const n = utf8(nome), dati = utf8(testo), crc = crc32(dati);
      const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, ora, true); lh.setUint16(12, giorno, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, dati.length, true); lh.setUint32(22, dati.length, true); lh.setUint16(26, n.length, true); lh.setUint16(28, 0, true);
      parti.push(new Uint8Array(lh.buffer), n, dati);
      const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, ora, true); ch.setUint16(14, giorno, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, dati.length, true); ch.setUint32(24, dati.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, pos, true);
      centrale.push(new Uint8Array(ch.buffer), n);
      pos += 30 + n.length + dati.length;
    }
    const dimC = centrale.reduce((a, x) => a + x.length, 0), fine = new DataView(new ArrayBuffer(22));
    fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, files.length, true); fine.setUint16(10, files.length, true); fine.setUint32(12, dimC, true); fine.setUint32(16, pos, true);
    const tutto = [...parti, ...centrale, new Uint8Array(fine.buffer)], out = new Uint8Array(pos + dimC + 22); let o = 0;
    for (const x of tutto) { out.set(x, o); o += x.length; }
    return out;
  }
  const xml = s => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const INT = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  /* ---------- Excel ---------- */
  const colonna = n => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  function foglio(righe, larghezze, fissa = true) {  // righe: array di array di celle; cella = valore | {v, s}
    const celle = righe.map((r, i) => `<row r="${i + 1}">${r.map((c, j) => {
      const o = c !== null && typeof c === "object" ? c : { v: c }, rif = colonna(j) + (i + 1), s = o.s ? ` s="${o.s}"` : "";
      if (o.v === null || o.v === undefined || o.v === "") return o.s ? `<c r="${rif}"${s}/>` : "";
      return typeof o.v === "number" ? `<c r="${rif}"${s}><v>${o.v}</v></c>` : `<c r="${rif}"${s} t="inlineStr"><is><t xml:space="preserve">${xml(o.v)}</t></is></c>`;
    }).join("")}</row>`).join("");
    return INT + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${fissa ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ""}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${larghezze.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${celle}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  }
  function excel(m) {
    const H = t => ({ v: t, s: 1 }), fogli = [];
    if (m.cosa === "alimenti") {
      const r = [["Reparto", "Alimento", "Prezzo al kg (€)", "kcal (100 g)", "Proteine (g)", "Carboidrati (g)", "Grassi (g)", "Categoria", "Contiene", "Gruppi", "Altri nomi", "Peso di un pezzo (g)", "Usabile nei piani", "Aggiunto da te"].map(H)];
      m.reparti.forEach(rp => rp.alimenti.forEach(v => r.push([rp.nome, v.nome, v.euro_kg != null ? { v: v.euro_kg, s: 2 } : null, v.kcal, v.proteine, v.carboidrati, v.grassi, v.categoria, v.contiene.join(", "), v.gruppi.join(", "), v.altri_nomi.join(", "), v.peso_pezzo_g, v.usabile ? "sì" : "no", v.aggiunto_da_te ? "sì" : ""])));
      fogli.push(["Alimenti", foglio(r, [18, 30, 14, 12, 12, 14, 11, 12, 22, 18, 22, 16, 14, 12])]);
    }
    if (m.piano) {
      const r = [["Persona", "Giorno", "Data", "Pasto", "Piatto", "Minuti", "kcal", "Proteine (g)", "Carboidrati (g)", "Grassi (g)", "Ingredienti", "Nota"].map(H)];
      m.piano.forEach(pe => pe.giorni.forEach(gg => gg.pasti.forEach(p => r.push([pe.nome, cap(gg.giorno || ""), gg.data, cap(p.tipo), { v: p.piatto, s: 3 }, p.minuti, p.kcal, p.proteine, p.carboidrati, p.grassi, { v: p.ingredienti.map(i => `${i.nome} ${num(i.quantita)} ${i.unita}`).join(", "), s: 3 }, { v: p.nota, s: 3 }]))));
      fogli.push(["Piano", foglio(r, [14, 12, 12, 12, 42, 8, 8, 12, 14, 10, 70, 30])]);
    }
    if (m.spesa) {
      const r = [["Reparto", "Prodotto", "Quantità", "Unità", "Costo (€)", "Già in casa"].map(H)];
      m.spesa.reparti.forEach(rep => rep.voci.forEach(v => r.push([rep.nome, v.nome, v.quantita, v.unita, v.costo != null ? { v: v.costo, s: 2 } : null, v.in_casa ? "sì" : ""])));
      if (m.spesa.costo != null) r.push([{ v: "Totale stimato (esclusi i prodotti già in casa)", s: 4 }, null, null, null, { v: m.spesa.costo, s: 5 }, null]);
      if (m.spesa.budget) r.push([{ v: "Budget settimanale", s: 4 }, null, null, null, { v: m.spesa.budget, s: 5 }, null]);
      fogli.push(["Spesa", foglio(r, [22, 36, 11, 8, 12, 12])]);
    }
    const stili = INT + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3A7D5A"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    return zip([
      ["[Content_Types].xml", INT + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${fogli.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
      ["_rels/.rels", INT + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", INT + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${fogli.map((f, i) => `<sheet name="${xml(f[0])}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", INT + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${fogli.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${fogli.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", stili],
      ...fogli.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, f[1]]),
    ]);
  }

  /* ---------- Word ---------- */
  function word(m) {
    const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.col ? `<w:color w:val="${o.col}"/>` : ""}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ""}</w:rPr><w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
    const par = (inner, o = {}) => `<w:p><w:pPr>${o.st ? `<w:pStyle w:val="${o.st}"/>` : ""}${o.keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${o.prima ?? 0}" w:after="${o.dopo ?? 60}"/>${o.ind ? `<w:ind w:left="${o.ind}"/>` : ""}</w:pPr>${inner}</w:p>`;
    const cella = (t, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40"/>${o.dx ? '<w:jc w:val="right"/>' : ""}</w:pPr>${run(t, { col: o.col })}</w:p></w:tc>`;
    const corpo = []; let tab = [], tabA = [];
    const chiudiA = () => { if (!tabA.length) return; const w = [3638, 1500, 1100, 1100, 1100, 1200], dx = i => i > 0; const riga = (v, h) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${[v.nome, v.prezzo, v.kcal, v.p, v.c, v.g].map((x, i) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${h ? '<w:shd w:val="clear" w:color="auto" w:fill="E4EFE6"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="${v.nota && i === 0 ? 0 : 40}"/>${dx(i) ? '<w:jc w:val="right"/>' : ""}</w:pPr>${run(x ?? "", { b: h })}</w:p>${v.nota && i === 0 ? `<w:p><w:pPr><w:spacing w:before="0" w:after="40"/></w:pPr>${run(v.nota, { col: "68736B", sz: 16 })}</w:p>` : ""}</w:tc>`).join("")}</w:tr>`;
      corpo.push(`<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:color="E6DFCE"/><w:insideH w:val="single" w:sz="4" w:color="E6DFCE"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${w.map(x => `<w:gridCol w:w="${x}"/>`).join("")}</w:tblGrid>${riga({ nome: "Alimento", prezzo: "€/kg", kcal: "kcal", p: "P g", c: "C g", g: "G g" }, true)}${tabA.map(v => riga({ ...v, prezzo: v.prezzo }, false)).join("")}</w:tbl>${par("", { dopo: 0 })}`); tabA = []; };
    const chiudi = () => { if (!tab.length) return; corpo.push(`<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:tblBorders><w:bottom w:val="single" w:sz="4" w:color="E6DFCE"/><w:insideH w:val="single" w:sz="4" w:color="E6DFCE"/></w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="500"/><w:gridCol w:w="5238"/><w:gridCol w:w="2200"/><w:gridCol w:w="1700"/></w:tblGrid>${tab.map(v => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cella("☐", 500)}${cella(v.nome + (v.casa ? " (già in casa)" : ""), 5238, { col: v.casa ? "68736B" : "" })}${cella(v.q, 2200, { dx: 1 })}${cella(v.costo, 1700, { dx: 1 })}</w:tr>`).join("")}</w:tbl>${par("", { dopo: 0 })}`); tab = []; };
    blocchi(m).forEach(k => {
      if (k.t !== "voce") chiudi();
      if (k.t !== "al") chiudiA();
      if (k.t === "h") corpo.push(par(run(k.x), { st: "Heading" + k.l, keep: 1, prima: k.l === 1 ? 0 : k.l === 2 ? 320 : 200 }));
      else if (k.t === "p") corpo.push(par(run(k.x, { col: "68736B" }), { keep: 1 }));
      else if (k.t === "pasto") {
        corpo.push(par(run(k.tipo.toUpperCase(), { b: 1, col: "3A7D5A", sz: 17 }) + run("   " + k.piatto, { b: 1 }), { keep: 1, prima: 120, dopo: 0 }));
        if (k.meta) corpo.push(par(run(k.meta, { col: "68736B", sz: 18 }), { keep: 1, dopo: 0 }));
        if (k.ing) corpo.push(par(run(k.ing, { sz: 19 }), { ind: 240, dopo: 0 }));
        if (k.nota) corpo.push(par(run("Nota: " + k.nota, { col: "68736B", sz: 18 }), { ind: 240, dopo: 0 }));
      } else if (k.t === "voce") tab.push(k);
      else if (k.t === "al") tabA.push(k);
      else if (k.t === "tot") corpo.push(par(run(k.x + ": " + k.v, { b: 1 }), { prima: 160 }));
    });
    chiudi(); chiudiA();
    const stile = (id, nome, sz, col, extra = "") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nome}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/><w:color w:val="${col}"/><w:sz w:val="${sz}"/></w:rPr>${extra}</w:style>`;
    return zip([
      ["[Content_Types].xml", INT + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`],
      ["_rels/.rels", INT + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
      ["word/_rels/document.xml.rels", INT + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ["word/styles.xml", INT + `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${stile("Heading1", "heading 1", 40, "2B6247")}${stile("Heading2", "heading 2", 30, "2B6247", '<w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="2" w:color="D4CCB7"/></w:pBdr></w:pPr>')}${stile("Heading3", "heading 3", 25, "26302A")}${stile("Heading4", "heading 4", 22, "3A7D5A")}</w:styles>`],
      ["word/document.xml", INT + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${corpo.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ]);
  }

  /* ---------- PDF ---------- */
  // larghezze (millesimi di em) dei caratteri 32..126 di Helvetica e Helvetica-Bold
  const WN = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const WB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  const SPECIALI = { "€": 0x80, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97 };
  const enc = s => { let o = ""; for (const c of String(s ?? "").normalize("NFC")) { const k = c.codePointAt(0); o += k < 128 ? c : k >= 160 && k <= 255 ? c : SPECIALI[c] ? String.fromCharCode(SPECIALI[c]) : c === " " ? " " : "?"; } return o; };
  const lc = (ch, b) => { const k = ch.charCodeAt(0), T = b ? WB : WN; if (k >= 32 && k <= 126) return T[k - 32]; if (k === 0x80 || k === 0x96) return 556; if (k === 0x85 || k === 0x97) return 1000; if (k === 0x93 || k === 0x94) return b ? 500 : 333; if (k >= 0x91 && k <= 0x92) return 278; if (k === 0x95) return 350; if (k === 160) return 278; const base = ch.normalize("NFD")[0], kk = base.charCodeAt(0); return kk >= 32 && kk <= 126 ? T[kk - 32] : 556; };
  const larg = (s, b, sz) => { let w = 0; for (const c of enc(s)) w += lc(c, b); return w * sz / 1000; };  // s è testo normale: si codifica qui
  const pdfEsc = s => s.replace(/[\\()]/g, "\\$&");
  function pdf(m) {
    const W = 595.28, H = 841.89, ML = 50, MR = 50, MT = 56, MB = 62, LW = W - ML - MR;
    const VERDE = "0.227 0.490 0.353", INK = "0.15 0.19 0.16", GRIGIO = "0.41 0.45 0.42", LINEA = "0.83 0.80 0.72";
    const pagine = []; let cur, y;
    const nuova = () => { cur = []; pagine.push(cur); y = H - MT; }; nuova();
    const testo = (x, yy, s, o = {}) => cur.push(`BT /${o.b ? "F2" : "F1"} ${o.sz || 10} Tf ${o.col || INK} rg ${x.toFixed(2)} ${yy.toFixed(2)} Td (${pdfEsc(enc(s))}) Tj ET`);
    const spezza = (s, b, sz, w) => {
      const righe = []; let r = "";
      for (const par of String(s).split("\n")) {
        r = "";
        for (const p of par.split(/(?<= )/)) {  // parole con lo spazio finale
          if (r && larg((r + p).trimEnd(), b, sz) > w) { righe.push(r.trimEnd()); r = ""; }
          let q = p; while (larg(q.trimEnd(), b, sz) > w && q.length > 1) { let n = q.length - 1; while (n > 1 && larg(q.slice(0, n), b, sz) > w) n--; righe.push(q.slice(0, n)); q = q.slice(n); }
          r += q;
        }
        righe.push(r.trimEnd());
      }
      return righe;
    };
    const servono = h => { if (y - h < MB) nuova(); };
    const paragrafo = (s, o) => { const lh = o.sz * 1.32; for (const r of spezza(s, o.b, o.sz, o.w || LW)) { servono(lh); y -= lh; testo(o.x || ML, y, r, o); } };
    const grandezze = { 1: 21, 2: 15.5, 3: 12.5, 4: 11 };
    blocchi(m).forEach(k => {
      if (k.t === "h") {
        const sz = grandezze[k.l], n = spezza(k.x, true, sz, LW).length;
        servono(sz * 1.4 * n + (k.l === 2 ? 70 : 54)); if (y < H - MT - 1) y -= k.l === 1 ? 0 : k.l === 2 ? 14 : 8;
        paragrafo(k.x, { b: 1, sz, col: k.l === 4 ? VERDE : k.l <= 2 ? "0.169 0.384 0.278" : INK });
        if (k.l === 2) { cur.push(`${LINEA} RG 0.8 w ${ML} ${(y - 4).toFixed(2)} m ${W - MR} ${(y - 4).toFixed(2)} l S`); y -= 6; } else y -= 2;
      } else if (k.t === "p") paragrafo(k.x, { sz: 9.5, col: GRIGIO });
      else if (k.t === "pasto") {
        const piatto = spezza(k.piatto, true, 10.5, LW - 70).length, ing = k.ing ? spezza(k.ing, false, 9.2, LW - 16).length : 0;
        servono(10 * 1.4 + piatto * 14 + 12 + ing * 12.5 + (k.nota ? 12 : 0) + 8); y -= 7;
        const base = y - 14; testo(ML, base, k.tipo.toUpperCase(), { b: 1, sz: 7.6, col: VERDE });
        for (const r of spezza(k.piatto, true, 10.5, LW - 70)) { y -= 14; testo(ML + 70, y, r, { b: 1, sz: 10.5 }); }
        if (k.meta) paragrafo(k.meta, { sz: 8.6, col: GRIGIO, x: ML + 70, w: LW - 70 });
        if (k.ing) paragrafo(k.ing, { sz: 9.2, x: ML + 70, w: LW - 70 });
        if (k.nota) paragrafo("Nota: " + k.nota, { sz: 8.6, col: GRIGIO, x: ML + 70, w: LW - 70 });
      } else if (k.t === "voce") {
        const nome = k.nome + (k.casa ? " (già in casa)" : ""), r = spezza(nome, false, 10, LW - 16 - 150);
        servono(r.length * 13.5 + 3);
        y -= 13.5; cur.push(`${GRIGIO} RG 0.7 w ${ML} ${(y - 1).toFixed(2)} 8 8 re S`);
        r.forEach((t, i) => { if (i) y -= 13.5; testo(ML + 16, y + (i ? 0 : 0), t, { sz: 10, col: k.casa ? GRIGIO : INK }); });
        const yy = y + (r.length - 1) * 13.5; testo(W - MR - 70 - larg(k.q, false, 10), yy, k.q, { sz: 10 });
        if (k.costo) testo(W - MR - larg(k.costo, false, 10), yy, k.costo, { sz: 10, col: GRIGIO });
        y -= 3;
      } else if (k.t === "al") {
        const X = { kcal: W - MR - 190, p: W - MR - 145, c: W - MR - 100, g: W - MR - 55, prezzo: W - MR }, lw = X.kcal - 34 - ML, r = spezza(k.nome, false, 10, lw), nota = k.nota ? spezza(k.nota, false, 8, lw) : [];
        servono((k.prima ? 16 : 0) + r.length * 13 + nota.length * 10.5 + 5);
        if (k.prima) { y -= 12; for (const [c, s] of [["kcal", "kcal"], ["p", "P g"], ["c", "C g"], ["g", "G g"], ["prezzo", "€/kg"]]) testo(X[c] - larg(s, true, 7.8), y, s, { b: 1, sz: 7.8, col: GRIGIO }); testo(ML, y, "ALIMENTO", { b: 1, sz: 7.8, col: GRIGIO }); y -= 3; }
        y -= 13; r.forEach((t, i) => { if (i) y -= 13; testo(ML, y, t, { sz: 10 }); });
        const yy = y + (r.length - 1) * 13;
        for (const c of ["kcal", "p", "c", "g"]) if (k[c] !== "") testo(X[c] - larg(k[c], false, 10), yy, k[c], { sz: 10 });
        if (k.prezzo) testo(X.prezzo - larg(k.prezzo, false, 10), yy, k.prezzo, { sz: 10, col: GRIGIO });
        nota.forEach(t => { y -= 10.5; testo(ML, y, t, { sz: 8, col: GRIGIO }); });
        y -= 3;
      } else if (k.t === "tot") {
        servono(30); y -= 10; cur.push(`${LINEA} RG 0.8 w ${ML} ${y.toFixed(2)} m ${W - MR} ${y.toFixed(2)} l S`); y -= 14;
        testo(ML, y, k.x, { b: 1, sz: 10.5 }); testo(W - MR - larg(k.v, true, 10.5), y, k.v, { b: 1, sz: 10.5 });
      }
    });
    pagine.forEach((p, i) => { const t = `Piani alimentari · ${m.titolo} · pagina ${i + 1} di ${pagine.length}`; testo(ML, 32, t.length > 110 ? t.slice(0, 107) + "…" : t, { sz: 7.8, col: GRIGIO }); });
    // file
    let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const off = [];
    const ogg = (n, corpo) => { off[n] = out.length; out += `${n} 0 obj\n${corpo}\nendobj\n`; };
    const n = pagine.length, primo = 6;
    ogg(1, "<< /Type /Catalog /Pages 2 0 R >>");
    ogg(2, `<< /Type /Pages /Count ${n} /Kids [${pagine.map((_, i) => `${primo + i * 2} 0 R`).join(" ")}] >>`);
    ogg(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    ogg(4, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    ogg(5, `<< /Title (${pdfEsc(enc(m.titolo))}) /Creator (Piani alimentari) /Producer (Piani alimentari) >>`);
    pagine.forEach((p, i) => {
      const flusso = p.join("\n");
      ogg(primo + i * 2, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${primo + i * 2 + 1} 0 R >>`);
      ogg(primo + i * 2 + 1, `<< /Length ${flusso.length} >>\nstream\n${flusso}\nendstream`);
    });
    const tot = primo + n * 2, xref = out.length;
    out += `xref\n0 ${tot}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${tot} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const byte = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) byte[i] = out.charCodeAt(i) & 255;
    return byte;
  }

  /* ---------- uscita ---------- */
  const FORMATI = { pdf: ["PDF", "application/pdf"], xlsx: ["Excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], docx: ["Word", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], md: ["Markdown", "text/markdown;charset=utf-8"], json: ["JSON", "application/json;charset=utf-8"] };
  function crea(formato, m) {
    if (!FORMATI[formato]) throw new Error("Formato non previsto: " + formato);
    const byte = formato === "pdf" ? pdf(m) : formato === "xlsx" ? excel(m) : formato === "docx" ? word(m) : utf8(formato === "md" ? markdown(m) : JSON.stringify(m, null, 1) + "\n");
    const parte = { piano: "piano", spesa: "spesa", tutto: "piano-e-spesa" }[m.cosa];
    const base = m.cosa === "alimenti" ? `alimenti-dispensa${m.quali === "usabili" ? "-usabili" : ""}-${m.creato}` : `${slug(m.id || m.titolo)}-${slug(m.soggetto)}-${parte}`;
    return { nome: `${base}.${formato}`, tipo: FORMATI[formato][1], byte };
  }
  function scarica(f) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([f.byte], { type: f.tipo })); a.download = f.nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const api = { modello, modelloAlimenti, blocchi, crea, scarica, markdown, FORMATI };
  g.Esporta = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
