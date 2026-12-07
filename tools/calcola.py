"""Calcoli del piano: li fa il programma, non l'intelligenza artificiale.

Il modello sceglie piatti e grammature; qui si calcolano kcal, macro, costi,
lista della spesa e si fanno i controlli (salute, gusti, frequenze, stagione, budget).
Gli avvisi creati qui hanno "auto": true e vengono rifatti a ogni calcolo.
"""
import json, pathlib

RADICE = pathlib.Path(__file__).resolve().parent.parent
FATTORI = {"sedentario": 1.2, "leggera": 1.375, "moderata": 1.55, "intensa": 1.725, "molto-intensa": 1.9}
OBIETTIVO = {"dimagrire": 0.85, "mantenere": 1.0, "aumentare": 1.10}
MACRO = {  # % calorie: proteine, carboidrati, grassi
    "mediterranea": (18, 52, 30), "vegetariana": (16, 56, 28), "vegana": (15, 58, 27), "low-carb": (25, 35, 40),
    "chetogenica": (20, 5, 75), "sportiva": (20, 55, 25), "iperproteica": (28, 42, 30)}
STAGIONI = ("primavera", "estate", "autunno", "inverno")


def carica_alimenti():
    raw = json.loads((RADICE / "dati/alimenti.json").read_text(encoding="utf-8"))["alimenti"]
    idx = {}
    for nome, v in raw.items():
        for n in [nome] + v.get("alias", []): idx[n.lower()] = (nome, v)
    return idx


def fabbisogno(pr):
    """Mifflin-St Jeor x attività, ritoccato dall'obiettivo. None se mancano dati."""
    try:
        base = 10 * pr["peso_kg"] + 6.25 * pr["altezza_cm"] - 5 * pr["eta"] + (5 if pr["sesso"] == "uomo" else -161)
        return int(round(base * FATTORI[pr["attivita"]] * OBIETTIVO[pr.get("obiettivo", "mantenere")] / 50) * 50)
    except (KeyError, TypeError):
        return None


def grammi(i, v):
    u = i["unita"]
    if u == "g": return i["quantita"]
    if u == "ml": return i["quantita"] * v.get("densita", 1)
    if u == "pz" and v.get("peso_pz"): return i["quantita"] * v["peso_pz"]
    return None


def completa(p):
    """Riempie kcal, macro, costi, spesa e avvisi. Ritorna (piano, errori)."""
    alim, err = carica_alimenti(), []
    pref = p.setdefault("preferenze", {})
    casa = {x.lower() for x in pref.get("in_casa", [])}
    stag = p.get("stagione")
    contatori = {}
    for pe in p.get("persone", []):
        n = pe.get("nome", "?"); pr = pe.get("profilo", {}); ob = pe.setdefault("obiettivi", {})
        if not ob.get("kcal"):
            k = fabbisogno(pr)
            if k is None: err.append(f"{n}: manca obiettivi.kcal e il profilo è incompleto (sesso, eta, peso_kg, altezza_cm, attivita)")
            else: ob["kcal"] = k
        if ob.get("kcal") and not ob.get("macro_g"):
            a, c, g = MACRO.get(pr.get("alimentazione", "mediterranea"), MACRO["mediterranea"])
            ob["macro_g"] = {"proteine": round(ob["kcal"] * a / 400), "carboidrati": round(ob["kcal"] * c / 400), "grassi": round(ob["kcal"] * g / 900)}
        pe["avvisi"] = [a for a in pe.get("avvisi", []) if not a.get("auto")]
        cont = contatori[pe.get("id", n)] = {"avvisi": [], "stagione": set(), "tag": {}}
        for gg in pe.get("giorni", []):
            for pa in gg.get("pasti", []):
                s = dict(kcal=0.0, proteine=0.0, carboidrati=0.0, grassi=0.0); tag = set(pa.get("tag", [])); eti = []
                for i in pa.get("ingredienti", []):
                    trovato = alim.get(str(i.get("nome", "")).strip().lower())
                    if not trovato: err.append(f"alimento sconosciuto: «{i.get('nome')}» ({n}, {gg.get('giorno')}). Usa un nome di dati/alimenti.json o aggiungilo."); continue
                    nome, v = trovato; g = grammi(i, v)
                    if g is None: err.append(f"«{nome}»: unità '{i['unita']}' non convertibile (usa g, ml, oppure pz se l'alimento ha peso_pz)"); continue
                    i["nome"] = nome; i["reparto"] = v["reparto"]; i["costo"] = round(v["euro_kg"] * g / 1000, 2)
                    s["kcal"] += v["kcal"] * g / 100; s["proteine"] += v["p"] * g / 100; s["carboidrati"] += v["c"] * g / 100; s["grassi"] += v["g"] * g / 100
                    tag |= set(v.get("tag", [])); eti.append((nome, v))
                    if v.get("stagione") and stag and stag not in v["stagione"]: cont["stagione"].add(nome)
                pa.update({k: round(x) for k, x in s.items()}); pa["tag"] = sorted(tag)
                for t in tag: cont["tag"][t] = cont["tag"].get(t, 0) + 1
                pa["_eti"] = eti
        # controlli per persona
        av = cont["avvisi"]
        salute, evita, dieta = pr.get("salute", []), [x.lower() for x in pr.get("evita", [])], pr.get("alimentazione", "")
        vietati = {"celiachia": ("glutine", "glutine"), "intolleranza-lattosio": ("lattosio", "lattosio")}
        gravi = set()
        for gg in pe.get("giorni", []):
            for pa in gg.get("pasti", []):
                for nome, v in pa.get("_eti", []):
                    for sal, (cont_, nm) in vietati.items():
                        if sal in salute and cont_ in v.get("contiene", []): gravi.add(f"{nome} contiene {nm} ({sal}) — {gg['giorno']}, {pa['tipo']}")
                    if dieta in ("vegetariana", "vegana") and v["categoria"] in ("carne", "pesce"): gravi.add(f"{nome} non è {dieta} — {gg['giorno']}")
                    if dieta == "vegana" and v["categoria"] in ("latticini", "uova"): gravi.add(f"{nome} non è vegano — {gg['giorno']}")
                testo = (pa["piatto"] + " " + " ".join(i["nome"] for i in pa["ingredienti"])).lower()
                for e in evita:
                    if e in testo: gravi.add(f"contiene «{e}», che è nella lista di cosa non mangiare — {gg['giorno']}, {pa['tipo']}")
        for g_ in sorted(gravi): av.append(("grave", g_))
        if "insufficienza-renale" in salute: av.append(("attenzione", "Insufficienza renale: proteine, sale e potassio vanno concordati con il medico."))
        if ob.get("kcal"):
            fuori = []
            for gg in pe.get("giorni", []):
                t = sum(x["kcal"] for x in gg["pasti"])
                if abs(t - ob["kcal"]) > ob["kcal"] * 0.10: fuori.append(f"{gg['giorno']} {t} kcal")
            if fuori: av.append(("attenzione", f"Calorie lontane più del 10% dall'obiettivo ({ob['kcal']}): " + ", ".join(fuori)))
        for t, volte in pref.get("frequenze", {}).items():
            if cont["tag"].get(t, 0) < volte: av.append(("grave" if pref.get("tassativo") else "attenzione", f"{t}: {cont['tag'].get(t, 0)} volte su {volte} richieste"))
        if cont["stagione"]:
            av.append(("attenzione" if pref.get("solo_stagione") else "info", "Fuori stagione (" + stag + "): " + ", ".join(sorted(cont["stagione"]))))
        richiesti = pref.get("pasti", [])
        for gg in pe.get("giorni", []):
            mancano = [t for t in richiesti if t not in [x["tipo"] for x in gg["pasti"]]]
            if mancano: av.append(("attenzione", f"{gg['giorno']}: mancano {', '.join(mancano)}"))
        m = pref.get("minuti_per_pasto")
        if m:
            lenti = sorted({pa["piatto"] for gg in pe.get("giorni", []) for pa in gg["pasti"] if pa.get("minuti", 0) > m})
            if lenti: av.append(("info", f"Oltre {m} minuti: " + ", ".join(lenti)))
    # spesa e costo della famiglia
    tot = {}
    for pe in p.get("persone", []):
        for gg in pe.get("giorni", []):
            for pa in gg.get("pasti", []):
                for i in pa.get("ingredienti", []):
                    if "costo" not in i: continue
                    t = tot.setdefault((i["nome"], i["unita"]), {"nome": i["nome"], "quantita": 0, "unita": i["unita"], "reparto": i["reparto"], "costo": 0.0})
                    t["quantita"] += i["quantita"]; t["costo"] += i["costo"]
                pa.pop("_eti", None)
    p["spesa"] = [dict(v, costo=round(v["costo"], 2)) for v in sorted(tot.values(), key=lambda x: (x["reparto"], x["nome"]))]
    p["costo_stimato"] = round(sum(v["costo"] for v in p["spesa"] if v["nome"].lower() not in casa), 2)
    b = pref.get("budget_settimanale")
    for pe in p.get("persone", []):
        av = contatori[pe.get("id", pe.get("nome", "?"))]["avvisi"]
        if b and p["costo_stimato"] > b: av.append(("attenzione", f"Spesa stimata {p['costo_stimato']:.2f} € sopra il budget di {b} €"))
        pe["avvisi"] += [{"livello": l, "testo": t, "auto": True} for l, t in av]
    return p, err


def gravi(p):
    return [f"{pe['nome']}: {a['testo']}" for pe in p.get("persone", []) for a in pe.get("avvisi", []) if a.get("auto") and a.get("livello") == "grave"]
