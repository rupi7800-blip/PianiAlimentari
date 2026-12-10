"""Calcoli del piano: li fa il programma, non l'intelligenza artificiale.

Il modello sceglie piatti e grammature; qui si calcolano kcal, macro, costi,
lista della spesa e si fanno i controlli (salute, gusti, frequenze, stagione, budget).
Gli avvisi creati qui hanno "auto": true e vengono rifatti a ogni calcolo.
"""
import json, math, pathlib, re, unicodedata

RADICE = pathlib.Path(__file__).resolve().parent.parent
FATTORI = {"sedentario": 1.2, "leggera": 1.375, "moderata": 1.55, "intensa": 1.725, "molto-intensa": 1.9}
OBIETTIVO = {"dimagrire": 0.85, "mantenere": 1.0, "aumentare": 1.10}
MACRO = {  # % calorie: proteine, carboidrati, grassi
    "mediterranea": (18, 52, 30), "vegetariana": (16, 56, 28), "vegana": (15, 58, 27), "low carb": (25, 35, 40),
    "chetogenica": (20, 5, 75), "sportiva": (20, 55, 25), "iperproteica": (28, 42, 30)}
STAGIONI = ("primavera", "estate", "autunno", "inverno")


def norm(s):
    """minuscolo, senza accenti né spazi doppi"""
    s = unicodedata.normalize("NFD", str(s).lower())
    return re.sub(r"[\s_-]+", " ", "".join(c for c in s if unicodedata.category(c) != "Mn")).strip()


ALLERGENI = ["glutine", "lattosio", "uova", "pesce", "crostacei", "arachidi", "frutta a guscio", "soia"]
ALTRE_SALUTE = {"diabete", "ipertensione", "colesterolo alto", "insufficienza renale"}
SINONIMI_SALUTE = {"celiachia": "glutine", "celiaco": "glutine", "celiaca": "glutine", "uovo": "uova", "noci": "frutta a guscio", "frutta secca": "frutta a guscio", "latte": "lattosio"}
DIETE = {"mediterranea", "vegetariana", "vegana", "low carb", "chetogenica", "sportiva", "iperproteica"}
IRREG = {"uovo": "uova"}
CONFUSI = {"pesce": {"pesca", "pesche"}, "pesci": {"pesca", "pesche"}, "pesca": {"pesce", "pesci"}, "pesche": {"pesce", "pesci"}}


def canon_dieta(s):
    n = norm(s)
    for inizio, canone in (("vegetarian", "vegetariana"), ("vegan", "vegana"), ("chetogen", "chetogenica"), ("sportiv", "sportiva"),
                           ("iperproteic", "iperproteica"), ("mediterran", "mediterranea")):
        if inizio in n: return canone
    return "low carb" if n in ("low carb", "lowcarb", "keto low carb") else ("chetogenica" if n == "keto" else n)


def macro_percentuali(pr):
    """(proteine %, carboidrati %, grassi %, scelte_a_mano). Le percentuali del profilo (scelte dal sito) valgono se sono tre numeri
    non negativi che fanno 100 (tolleranza 1); altrimenti si usano quelle dell'alimentazione."""
    m = pr.get("macro_percentuali")
    if isinstance(m, dict):
        try:
            v = [float(m[k]) for k in ("proteine", "carboidrati", "grassi")]
            if all(x >= 0 for x in v) and abs(sum(v) - 100) <= 1: return (*v, True)
        except (KeyError, TypeError, ValueError): pass
    return (*MACRO.get(canon_dieta(pr.get("alimentazione", "mediterranea")), MACRO["mediterranea"]), False)


def varianti(termine):
    """Forme singolare/plurale della parola finale (uovo/uova, noce/noci, mela/mele, ...)."""
    w = norm(termine).split(); ult = w[-1]; pre = " ".join(w[:-1]); v = {ult}
    v |= {IRREG[ult]} if ult in IRREG else {a for a, b in IRREG.items() if b == ult}
    if len(ult) > 3:
        base, c = ult[:-1], ult[-1]
        if c == "o": v.add(base + "i")
        elif c == "a": v |= {base + "e"} | ({base + "he"} if base[-1] in "cg" else set())
        elif c == "e": v |= {base + "i", base + "a"}
        elif c == "i": v |= {base + "o", base + "e"}
    v -= CONFUSI.get(ult, set())
    return {(pre + " " + x).strip() for x in v}


def richiama(termine, testo):
    """True se il termine compare nel testo come parola intera (non come pezzo di un'altra parola)."""
    return any(re.search(r"(?<!\w)" + re.escape(x) + r"(?!\w)", testo) for x in varianti(termine))


def allergeni_da(salute):
    """Da elenco salute -> (allergeni da evitare, voci non riconosciute)"""
    bloccati, ignote = set(), []
    for voce in salute:
        v = norm(voce); trovato = False
        for chiave, al in SINONIMI_SALUTE.items():
            if chiave in v: bloccati.add(al); trovato = True
        for al in ALLERGENI:
            if al in v: bloccati.add(al); trovato = True
        if not trovato and v not in ALTRE_SALUTE: ignote.append(str(voce))
    return bloccati, ignote


def carica_alimenti():
    raw = json.loads((RADICE / "dati/alimenti.json").read_text(encoding="utf-8"))["alimenti"]
    idx = {}
    for nome, v in raw.items():
        for n in [nome] + v.get("alias", []): idx[n.lower()] = (nome, v)
    return idx


def come_lista(x):
    """salute/evita possono arrivare come testo singolo o vuoti: sempre una lista di stringhe"""
    if isinstance(x, str): x = [x]
    return [s for s in (x if isinstance(x, list) else []) if isinstance(s, str)]


def carica_preferenze():
    try:
        p = json.loads((RADICE / "dati/preferenze.json").read_text(encoding="utf-8"))
        return p if isinstance(p, dict) else {}
    except (OSError, ValueError): return {}


def carica_famiglia():
    try: lista = json.loads((RADICE / "dati/famiglia.json").read_text(encoding="utf-8")).get("persone", [])
    except (OSError, ValueError): return {}
    return {str(x["id"]): x for x in lista if isinstance(x, dict) and x.get("id") not in (None, "")}


def fabbisogno(pr):
    """Mifflin-St Jeor x attività, ritoccato dall'obiettivo. None se mancano dati."""
    try:
        base = 10 * pr["peso_kg"] + 6.25 * pr["altezza_cm"] - 5 * pr["eta"] + {"uomo": 5, "maschio": 5, "m": 5, "donna": -161, "femmina": -161, "f": -161}[norm(pr["sesso"])]
        return int(math.floor(base * FATTORI[pr["attivita"]] * OBIETTIVO[pr.get("obiettivo") or "mantenere"] / 50 + 0.5) * 50)  # .5 verso l'alto, come il sito
    except (KeyError, TypeError, AttributeError):
        return None


def limiti_frequenza(regola, giorni):
    """(minimo, massimo) a settimana. Un numero vale «almeno N»; {"min": a, "max": b} indica l'intervallo
    («esattamente 2» = min 2, max 2). Se il piano dura meno di 7 giorni i limiti si riducono in proporzione."""
    if isinstance(regola, dict): lo, hi = regola.get("min"), regola.get("max")
    else: lo, hi = regola, None
    def num(x): return x if isinstance(x, (int, float)) and not isinstance(x, bool) and x >= 0 else None
    lo, hi = num(lo), num(hi)
    if 0 < giorni < 7:
        if lo is not None: lo = math.ceil(lo * giorni / 7)
        if hi is not None: hi = math.ceil(hi * giorni / 7)
    return lo, hi


def trovato_alias(alim, nome):
    return [k for k, (n, _) in alim.items() if n == nome]


def costo_di(i, v, g):
    """prezzo al chilo (solidi) o al litro (liquidi) per la quantità indicata"""
    u = i["unita"]
    vol = i["quantita"] * 1000 if u == "l" else i["quantita"] if u == "ml" else None
    return round(v.get("euro_kg", 0) * (vol if vol is not None else g) / 1000, 2)


def grammi(i, v):
    u = i["unita"]
    if u == "g": return i["quantita"]
    if u == "kg": return i["quantita"] * 1000
    if u == "ml": return i["quantita"] * v.get("densita", 1)
    if u == "l": return i["quantita"] * 1000 * v.get("densita", 1)
    if u == "pz" and v.get("peso_pz"): return i["quantita"] * v["peso_pz"]
    return None


def completa(p):
    """Riempie kcal, macro, costi, spesa e avvisi. Ritorna (piano, errori)."""
    alim, err, famiglia = carica_alimenti(), [], carica_famiglia()
    pref = {**carica_preferenze(), **(p.get("preferenze") or {})}  # il piano ha la precedenza sulle preferenze del sito
    p["preferenze"] = pref
    casa = {x.lower() for x in pref.get("in_casa", [])}
    stag = p.get("stagione")
    contatori = {}
    for pe in p.get("persone", []):
        f = famiglia.get(str(pe.get("id")))
        if f:  # profilo dalla scheda Famiglia del sito; quello scritto nel piano ha la precedenza
            pe["nome"] = f.get("nome") or pe.get("nome") or str(pe["id"])  # il nome impostato dal sito prevale su quello scritto nel piano
            pf, pp = f.get("profilo") or {}, pe.get("profilo") or {}
            pe["profilo"] = {**pf, **pp}
            for k in ("salute", "evita"):  # unione: il piano non può togliere celiachia, allergie o cibi da evitare
                pe["profilo"][k] = list(dict.fromkeys(come_lista(pf.get(k)) + come_lista(pp.get(k))))
            if f.get("obiettivi") and not pe.get("obiettivi"): pe["obiettivi"] = dict(f["obiettivi"])
        n = pe.get("nome", "?"); pr = pe.get("profilo") or {}; ob = pe.setdefault("obiettivi", {})
        if pr: pr["salute"] = come_lista(pr.get("salute")); pr["evita"] = come_lista(pr.get("evita"))
        if not ob.get("kcal"):
            k = fabbisogno(pr)
            if k is None: err.append(f"{n}: manca obiettivi.kcal e il profilo è incompleto (sesso, eta, peso_kg, altezza_cm, attivita)")
            else: ob["kcal"] = k
        mp_p, mp_c, mp_g, a_mano = macro_percentuali(pr)  # nomi propri: «g» e «c» più sotto si riusano
        if isinstance(pr.get("macro_percentuali"), dict) and not a_mano:
            pe.setdefault("_macro_non_valide", True)  # percentuali scritte ma non valide: si usano quelle dell'alimentazione e si avvisa
        ob["macro_percentuali"] = {"proteine": mp_p, "carboidrati": mp_c, "grassi": mp_g}
        if ob.get("kcal") and not ob.get("macro_g"):
            ob["macro_g"] = {"proteine": round(ob["kcal"] * mp_p / 400), "carboidrati": round(ob["kcal"] * mp_c / 400), "grassi": round(ob["kcal"] * mp_g / 900)}
        pe["avvisi"] = [a for a in pe.get("avvisi", []) if not a.get("auto")]
        cont = contatori[pe.get("id", n)] = {"avvisi": [], "stagione": set(), "tag": {}}
        for gg in pe.get("giorni", []):
            for pa in gg.get("pasti", []):
                s = dict(kcal=0.0, proteine=0.0, carboidrati=0.0, grassi=0.0); tag = set(pa.get("tag", [])); eti = []
                for i in pa.get("ingredienti", []):
                    trovato = alim.get(str(i.get("nome", "")).strip().lower())
                    if not trovato: err.append(f"alimento sconosciuto: «{i.get('nome')}» ({n}, {gg.get('giorno')}). Usa un nome di dati/alimenti.json o aggiungilo."); continue
                    nome, v = trovato
                    if v.get("usabile") is False:  # disattivato dalla scheda Dispensa del sito
                        err.append(f"«{nome}» è disattivato nella Dispensa (non usabile nei piani): scegli un altro alimento o riattivalo dal sito ({n}, {gg.get('giorno')})."); continue
                    g = grammi(i, v)
                    if g is None: err.append(f"«{nome}»: unità '{i['unita']}' non convertibile (usa g, ml, oppure pz se l'alimento ha peso_pz)"); continue
                    i["nome"] = nome; i["reparto"] = v.get("reparto", "Altro")
                    i["costo"] = costo_di(i, v, g)
                    s["kcal"] += v.get("kcal", 0) * g / 100; s["proteine"] += v.get("p", 0) * g / 100; s["carboidrati"] += v.get("c", 0) * g / 100; s["grassi"] += v.get("g", 0) * g / 100
                    tag |= set(v.get("tag", [])); eti.append((nome, v, trovato_alias(alim, nome)))
                    if v.get("stagione") and stag and stag not in v["stagione"]: cont["stagione"].add(nome)
                pa.update({k: round(x) for k, x in s.items()}); pa["tag"] = sorted(tag)
                # per le frequenze un pasto conta una volta per ogni tag e per ogni alimento che contiene
                for t in {norm(x) for x in tag} | {norm(e[0]) for e in eti}: cont["tag"][t] = cont["tag"].get(t, 0) + 1
                pa["_eti"] = eti
        # controlli per persona
        av = cont["avvisi"]
        salute, evita, dieta = pr.get("salute", []), pr.get("evita", []), canon_dieta(pr.get("alimentazione", ""))
        al_bloccati, ignote = allergeni_da(salute)
        if ignote: av.append(("attenzione", "Condizioni non riconosciute, nessun controllo automatico: " + ", ".join(ignote)))
        if dieta and dieta not in DIETE: av.append(("attenzione", f"Alimentazione «{pr.get('alimentazione')}» non riconosciuta: nessun controllo automatico"))
        gravi = set()
        for gg in pe.get("giorni", []):
            for pa in gg.get("pasti", []):
                for nome, v, alias in pa.get("_eti", []):
                    dove = f"{gg['giorno']}, {pa['tipo']}"
                    for al in al_bloccati:
                        if al in v.get("contiene", []): gravi.add(f"{nome} contiene {al} — {dove}")
                    if dieta in ("vegetariana", "vegana") and v.get("categoria") in ("carne", "pesce"): gravi.add(f"{nome} non è compatibile con l'alimentazione {dieta} — {dove}")
                    if dieta == "vegana" and v.get("categoria") in ("latticini", "uova", "animale"): gravi.add(f"{nome} non è vegano — {dove}")
                    chiavi = " | ".join(norm(x) for x in [nome, *alias, *v.get("contiene", []), *v.get("tag", []), v.get("categoria", "")])
                    for e in evita:
                        if norm(e) and richiama(e, chiavi): gravi.add(f"{nome} contiene «{e}», che è nella lista di cosa non mangiare — {dove}")
                for e in evita:
                    if norm(e) and richiama(e, norm(pa["piatto"])): gravi.add(f"il piatto «{pa['piatto']}» richiama «{e}», nella lista di cosa non mangiare — {gg['giorno']}, {pa['tipo']}")
        for g_ in sorted(gravi): av.append(("grave", g_))
        if any(norm(x) == "insufficienza renale" for x in salute): av.append(("attenzione", "Insufficienza renale: proteine, sale e potassio vanno concordati con il medico."))
        if ob.get("kcal"):
            fuori = []
            for gg in pe.get("giorni", []):
                t = sum(x["kcal"] for x in gg["pasti"])
                if abs(t - ob["kcal"]) > ob["kcal"] * 0.10: fuori.append(f"{gg['giorno']} {t} kcal")
            if fuori: av.append(("attenzione", f"Calorie lontane più del 10% dall'obiettivo ({ob['kcal']}): " + ", ".join(fuori)))
        if pe.pop("_macro_non_valide", False): av.append(("info", "Le percentuali dei macronutrienti del profilo non sono valide (devono fare 100): uso quelle dell'alimentazione."))
        if a_mano:  # percentuali decise da te: confronto con quelle ottenute dal piano (media dei giorni)
            P, C, G = (sum(pa.get(k, 0) for gg in pe.get("giorni", []) for pa in gg.get("pasti", [])) for k in ("proteine", "carboidrati", "grassi"))
            kc = 4 * P + 4 * C + 9 * G
            if kc > 0:
                reali = {"proteine": 400 * P / kc, "carboidrati": 400 * C / kc, "grassi": 900 * G / kc}
                voluti = {"proteine": mp_p, "carboidrati": mp_c, "grassi": mp_g}
                fuori = [f"{k} {round(reali[k])}% invece di {round(voluti[k])}%" for k in reali if abs(reali[k] - voluti[k]) > 5]
                if fuori: av.append(("attenzione", "Macronutrienti lontani dalle percentuali scelte (oltre 5 punti): " + ", ".join(fuori) + "."))
        ngg = len(pe.get("giorni", []))
        for t, regola in (pref.get("frequenze") if isinstance(pref.get("frequenze"), dict) else {}).items():
            lo, hi = limiti_frequenza(regola, ngg)
            n, gr = cont["tag"].get(norm(t), 0), ("grave" if pref.get("tassativo") else "attenzione")
            if lo and n < lo: av.append((gr, f"{t}: {n} volte su {lo} richieste" + (f" in {ngg} giorni" if 0 < ngg < 7 else "")))
            if hi is not None and n > hi: av.append((gr, f"{t}: {n} volte, al massimo {hi}" + (f" in {ngg} giorni" if 0 < ngg < 7 else "")))
        if cont["stagione"]:
            av.append(("attenzione" if pref.get("solo_stagione") else "info", "Fuori stagione (" + stag + "): " + ", ".join(sorted(cont["stagione"]))))
        richiesti = pref.get("pasti", [])
        for gg in pe.get("giorni", []):
            mancano = [t for t in richiesti if t not in [x["tipo"] for x in gg["pasti"]]]
            if mancano: av.append(("attenzione", f"{gg['giorno']}: mancano {', '.join(mancano)}"))
        for fisso in pref.get("pasti_fissi", []):
            if not isinstance(fisso, dict) or not fisso.get("piatto"): continue
            for gg in pe.get("giorni", []):
                if fisso.get("giorni") and norm(gg.get("giorno", "")) not in [norm(x) for x in fisso["giorni"]]: continue
                trovato = any(norm(fisso["piatto"]) in norm(pa["piatto"]) and (not fisso.get("tipo") or pa["tipo"] == fisso["tipo"]) for pa in gg.get("pasti", []))
                if not trovato: av.append(("attenzione", f"Pasto fisso mancante ({gg['giorno']}): {fisso.get('tipo', '')} {fisso['piatto']}".replace("  ", " "))); break
        m = pref.get("minuti_per_pasto")
        if m:
            lenti = sorted({pa["piatto"] for gg in pe.get("giorni", []) for pa in gg["pasti"] if pa.get("minuti", 0) > m})
            if lenti: av.append(("info", f"Oltre {m} minuti: " + ", ".join(lenti)))
    if stag and not p.get("di_stagione"):
        p["di_stagione"] = sorted(n for n, v in {n: v for n, (n, v) in alim.items()}.items() if stag in v.get("stagione", []))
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
    for prod in pref.get("prodotti_abituali", []):  # prodotti da comprare sempre, oltre agli ingredienti del piano
        if not isinstance(prod, dict) or not prod.get("nome"): continue
        voce = {"nome": str(prod["nome"]), "quantita": prod.get("quantita") or 1, "unita": prod.get("unita") or "pz", "reparto": "Prodotti abituali", "extra": True}
        trovato = alim.get(voce["nome"].strip().lower())
        if trovato:
            nome, v = trovato; g = grammi(voce, v)
            voce.update(nome=nome, reparto=v.get("reparto", "Altro"))
            if g is not None: voce["costo"] = costo_di(voce, v, g)
        p["spesa"].append(voce)
    p["costo_stimato"] = round(sum(v.get("costo", 0) for v in p["spesa"] if v["nome"].lower() not in casa), 2)
    b = pref.get("budget_settimanale")
    for pe in p.get("persone", []):
        av = contatori[pe.get("id", pe.get("nome", "?"))]["avvisi"]
        if b and p["costo_stimato"] > b: av.append(("attenzione", f"Spesa stimata {p['costo_stimato']:.2f} € sopra il budget di {b} €"))
        pe["avvisi"] += [{"livello": l, "testo": t, "auto": True} for l, t in av]
    return p, err


def gravi(p):
    return [f"{pe['nome']}: {a['testo']}" for pe in p.get("persone", []) for a in pe.get("avvisi", []) if a.get("auto") and a.get("livello") == "grave"]
