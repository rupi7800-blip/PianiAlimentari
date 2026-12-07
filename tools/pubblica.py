#!/usr/bin/env python3
"""Pubblica un piano alimentare.

Uso:  python3 tools/pubblica.py percorso/del/piano.json [--forza]
      python3 tools/pubblica.py --inbox        (elabora i file in inbox/)
      python3 tools/pubblica.py --indice       (rigenera solo l'indice)

Cosa fa:
  1. calcola kcal, macro, costi e lista della spesa dagli ingredienti (dati/alimenti.json);
  2. controlla schema, salute, gusti, frequenze, stagione e budget (docs/SCHEMA.md);
  3. salva il piano in dati/piani/<id>.json e i backup in backup/<id>.json, .xlsx, .pdf;
  4. rigenera dati/index.json, che il sito legge.
Un problema «grave» (es. glutine con celiachia) blocca la pubblicazione, salvo --forza.
Dopo: git add -A && git commit && git push.
"""
import json, pathlib, re, shutil, sys
from xml.sax.saxutils import escape as xesc
from calcola import completa, gravi

RADICE = pathlib.Path(__file__).resolve().parent.parent
PIANI, BACKUP, INDICE = RADICE/"dati/piani", RADICE/"backup", RADICE/"dati/index.json"
PASTI = ["colazione", "spuntino", "pranzo", "merenda", "cena"]


def controlla(p):
    err = []
    for k in ("id", "titolo", "dal", "al", "persone"):
        if k not in p: err.append(f"manca '{k}'")
    if not re.fullmatch(r"[a-z0-9-]+", str(p.get("id", ""))): err.append("id: solo minuscole, numeri e trattini")
    if not p.get("persone"): err.append("nessuna persona")
    for v in p.get("spesa", []):
        if not {"nome", "quantita", "unita"} <= v.keys(): err.append(f"spesa: voce incompleta {v}")
    for pe in p.get("persone", []):
        n = pe.get("nome", "?")
        if not re.fullmatch(r"[a-z0-9-]+", str(pe.get("id", ""))): err.append(f"{n}: id persona mancante o non valido")
        if not pe.get("nome"): err.append("persona senza nome")
        if not pe.get("giorni"): err.append(f"{n}: nessun giorno")
        if "kcal" not in pe.get("obiettivi", {}): err.append(f"{n}: manca obiettivi.kcal")
        for g in pe.get("giorni", []):
            if not g.get("giorno"): err.append(f"{n}: giorno senza nome")
            if not g.get("pasti"): err.append(f"{n} {g.get('giorno')}: nessun pasto")
            for pa in g.get("pasti", []):
                if pa.get("tipo") not in PASTI: err.append(f"{n} {g.get('giorno')}: tipo pasto non valido")
                for k in ("piatto", "ingredienti", "kcal"):
                    if k not in pa: err.append(f"{n} {g.get('giorno')} {pa.get('tipo')}: manca '{k}'")
                for i in pa.get("ingredienti", []):
                    if not {"nome", "quantita", "unita"} <= i.keys(): err.append(f"{n} {g.get('giorno')}: ingrediente incompleto {i}")
    return err


def xlsx(p, dest):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    wb = Workbook(); ws = wb.active; ws.title = "Piano"
    ws.append(["Persona", "Giorno", "Data", "Pasto", "Piatto", "Ingredienti", "kcal", "Proteine g", "Carboidrati g", "Grassi g", "Minuti"])
    for pe in p["persone"]:
        for g in pe["giorni"]:
            for pa in g["pasti"]:
                ing = ", ".join(f"{i['nome']} {i['quantita']} {i['unita']}" for i in pa["ingredienti"])
                ws.append([pe["nome"], g["giorno"], g.get("data", ""), pa["tipo"], pa["piatto"], ing,
                           pa["kcal"], pa.get("proteine"), pa.get("carboidrati"), pa.get("grassi"), pa.get("minuti")])
    ws2 = wb.create_sheet("Lista della spesa")
    ws2.append(["Reparto", "Prodotto", "Quantità", "Unità", "Costo stimato €"])
    for v in p.get("spesa", []): ws2.append([v.get("reparto", ""), v["nome"], v["quantita"], v["unita"], v.get("costo")])
    for w, larg in ((ws, [14, 11, 11, 11, 40, 70, 8, 11, 13, 10, 8]), (ws2, [22, 30, 10, 8, 15])):
        for r in w[1]:
            r.font = Font(bold=True, color="FFFFFF"); r.fill = PatternFill("solid", fgColor="2F7450")
        for i, l in enumerate(larg): w.column_dimensions[chr(65 + i)].width = l
        w.freeze_panes = "A2"
        for row in w.iter_rows(min_row=2):
            for c in row: c.alignment = Alignment(wrap_text=True, vertical="top")
    wb.save(dest)


def pdf(p, dest):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
    st = getSampleStyleSheet(); doc = SimpleDocTemplate(str(dest), pagesize=A4, title=p["titolo"],
                                                       leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    el = [Paragraph(xesc(p["titolo"]), st["Title"]), Paragraph(f"dal {p['dal']} al {p['al']}", st["Normal"]), Spacer(1, 10)]
    for n, pe in enumerate(p["persone"]):
        if n: el.append(PageBreak())
        el.append(Paragraph(xesc(f"{pe['nome']} — {pe['obiettivi']['kcal']} kcal al giorno"), st["Heading2"]))
        righe = [["Giorno", "Pasto", "Piatto", "kcal"]]
        for g in pe["giorni"]:
            for pa in g["pasti"]: righe.append([g["giorno"], pa["tipo"], Paragraph(xesc(pa["piatto"]), st["Normal"]), pa["kcal"]])
        t = Table(righe, colWidths=[70, 70, 320, 40], repeatRows=1)
        t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2F7450")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                               ("GRID", (0, 0), (-1, -1), .25, colors.HexColor("#cdd5cb")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                               ("FONTSIZE", (0, 0), (-1, -1), 9)]))
        el.append(t)
    if p.get("spesa"):
        el += [PageBreak(), Paragraph("Lista della spesa", st["Heading2"])]
        righe = [["Reparto", "Prodotto", "Quantità", "€"]] + [[v.get("reparto", ""), v["nome"], f"{v['quantita']} {v['unita']}", v.get("costo", "")] for v in p["spesa"]]
        t = Table(righe, colWidths=[120, 220, 90, 60], repeatRows=1)
        t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2F7450")), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                               ("GRID", (0, 0), (-1, -1), .25, colors.HexColor("#cdd5cb")), ("FONTSIZE", (0, 0), (-1, -1), 9)]))
        el.append(t)
    doc.build(el)


def indice():
    voci = []
    for f in sorted(PIANI.glob("*.json")):
        p = json.loads(f.read_text(encoding="utf-8"))
        b = {e: f"backup/{p['id']}.{e}" for e in ("json", "pdf", "xlsx") if (BACKUP/f"{p['id']}.{e}").exists()}
        voci.append({"id": p["id"], "titolo": p["titolo"], "dal": p["dal"], "al": p["al"], "esempio": p.get("esempio", False),
                     "persone": [x["nome"] for x in p["persone"]], "costo_stimato": p.get("costo_stimato"),
                     "file": f"dati/piani/{f.name}", "backup": b})
    voci.sort(key=lambda v: v["dal"], reverse=True)
    INDICE.write_text(json.dumps({"piani": voci}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"indice: {len(voci)} piani")


def pubblica(src, forza=False):
    """Calcola, controlla e pubblica un piano. Ritorna una lista di errori (vuota se ok)."""
    try:
        p = json.loads(src.read_text(encoding="utf-8"))
        p, err = completa(p)
        err += controlla(p)
    except json.JSONDecodeError as e:
        return [f"Il file non è un json valido: {e}"]
    except Exception as e:  # campo mancante o di tipo sbagliato
        return [f"Il piano non è nel formato di docs/SCHEMA.md ({type(e).__name__}: {e}). Controlla campi e tipi."]
    if err: return err
    g = gravi(p)
    if g and not forza:
        return ["Problemi gravi (per pubblicare comunque: --forza):"] + g
    PIANI.mkdir(parents=True, exist_ok=True); BACKUP.mkdir(exist_ok=True)
    xlsx(p, BACKUP/f"{p['id']}.xlsx"); pdf(p, BACKUP/f"{p['id']}.pdf")  # prima i file che possono fallire
    testo = json.dumps(p, ensure_ascii=False, indent=1)
    (PIANI/f"{p['id']}.json").write_text(testo, encoding="utf-8")
    (BACKUP/f"{p['id']}.json").write_text(testo, encoding="utf-8")
    print("pubblicato:", p["id"], f"— spesa stimata {p['costo_stimato']:.2f} €")
    for pe in p["persone"]:
        for a in pe["avvisi"]:
            if a.get("auto"): print(f"  [{a['livello']}] {pe['nome']}: {a['testo']}")
    return []


def inbox():
    """Elabora i json in inbox/: quelli riusciti vengono tolti, gli altri restano con l'errore."""
    cartella = RADICE/"inbox"; ok = ko = 0
    for f in sorted(cartella.glob("*.json")):
        print(f"== {f.name}")
        try: e = pubblica(f, forza=False)
        except Exception as ex: e = [f"Errore imprevisto: {type(ex).__name__}: {ex}"]
        if e: ko += 1; print("NON PUBBLICATO:\n - " + "\n - ".join(e)); (cartella/(f.stem + ".errori.txt")).write_text("\n".join(e), encoding="utf-8")
        else: ok += 1; f.unlink(); (cartella/(f.stem + ".errori.txt")).unlink(missing_ok=True)
    indice(); print(f"inbox: {ok} pubblicati, {ko} con errori"); return ko


def main():
    a = [x for x in sys.argv[1:] if x != "--forza"]
    if len(a) != 1: sys.exit(__doc__)
    if a[0] == "--indice": return indice()
    if a[0] == "--inbox": sys.exit(1 if inbox() else 0)
    e = pubblica(pathlib.Path(a[0]), forza="--forza" in sys.argv)
    if e: sys.exit("Piano non pubblicato:\n - " + "\n - ".join(e))
    indice()


main()
