#!/usr/bin/env python3
"""Genera il piano di ESEMPIO (dati/piani/esempio-settimana.json).

Serve solo a mostrare come è fatto un piano e a provare il sito.
I piani veri li prepara il progetto Claude, non questo script.
"""
import json, pathlib

RADICE = pathlib.Path(__file__).resolve().parent.parent

# alimento: (kcal, proteine, carboidrati, grassi per 100 g/ml, euro al kg/l, reparto, unita)
A = {
 "fiocchi d'avena": (370,13,60,7,3.5,"Dispensa"),
 "latte parzialmente scremato": (46,3.4,5,1.6,1.5,"Latticini e uova"),
 "yogurt greco 0%": (57,10,4,0.2,4.5,"Latticini e uova"),
 "mela": (52,0.3,14,0.2,2.2,"Frutta e verdura"),
 "banana": (89,1.1,23,0.3,2.0,"Frutta e verdura"),
 "arancia": (47,0.9,12,0.1,1.8,"Frutta e verdura"),
 "mandarini": (53,0.8,13,0.3,2.2,"Frutta e verdura"),
 "pane integrale": (250,9,45,3,4.0,"Panetteria"),
 "marmellata": (250,0.5,60,0,6.0,"Dispensa"),
 "ricotta": (146,9,3.5,10.9,7.0,"Latticini e uova"),
 "uova": (143,12.6,0.7,9.5,5.0,"Latticini e uova"),
 "pasta integrale": (350,13,70,2.5,2.0,"Dispensa"),
 "riso": (350,7,78,0.6,2.5,"Dispensa"),
 "ceci cotti": (120,7,18,2.6,2.5,"Dispensa"),
 "lenticchie secche": (330,23,52,1.5,4.0,"Dispensa"),
 "petto di pollo": (110,23,0,1.5,9.5,"Carne e pesce"),
 "merluzzo": (82,18,0,0.7,14.0,"Carne e pesce"),
 "salmone": (200,20,0,13,19.0,"Carne e pesce"),
 "tonno al naturale": (110,25,0,1,14.0,"Carne e pesce"),
 "verdure miste": (25,2,4,0.3,3.0,"Frutta e verdura"),
 "finocchi": (31,1.2,7,0.2,2.0,"Frutta e verdura"),
 "zucca": (26,1,6,0.1,1.8,"Frutta e verdura"),
 "broccoli": (34,2.8,7,0.4,2.5,"Frutta e verdura"),
 "spinaci": (23,2.9,3.6,0.4,4.0,"Frutta e verdura"),
 "pomodori": (18,0.9,3.9,0.2,3.0,"Frutta e verdura"),
 "carote": (41,0.9,10,0.2,1.4,"Frutta e verdura"),
 "patate": (77,2,17,0.1,1.2,"Frutta e verdura"),
 "olio extravergine": (884,0,0,100,9.0,"Dispensa"),
 "parmigiano": (392,33,0,28,20.0,"Latticini e uova"),
 "noci": (654,15,14,65,14.0,"Dispensa"),
}
U = {"latte parzialmente scremato": "ml", "olio extravergine": "ml"}

R = {  # id: (piatto, tipo, minuti, tag, [(alimento, grammi base)])
 "C1": ("Porridge di avena con mela e noci","colazione",10,[],[("fiocchi d'avena",50),("latte parzialmente scremato",200),("mela",120),("noci",10)]),
 "C2": ("Yogurt greco, banana e avena","colazione",5,[],[("yogurt greco 0%",170),("banana",100),("fiocchi d'avena",30),("noci",10)]),
 "C3": ("Pane integrale, ricotta e marmellata","colazione",5,[],[("pane integrale",60),("ricotta",60),("marmellata",20),("arancia",150)]),
 "C4": ("Uova strapazzate con pane integrale","colazione",10,["uova"],[("uova",100),("pane integrale",50),("pomodori",100)]),
 "S1": ("Mandarini e noci","spuntino",2,[],[("mandarini",200),("noci",15)]),
 "P1": ("Pasta integrale con ceci e finocchi","pranzo",25,["legumi"],[("pasta integrale",80),("ceci cotti",120),("finocchi",150),("olio extravergine",10),("parmigiano",10)]),
 "P2": ("Riso con zucca e lenticchie","pranzo",35,["legumi"],[("riso",70),("lenticchie secche",40),("zucca",200),("olio extravergine",10)]),
 "P3": ("Insalata di riso, tonno e verdure","pranzo",20,["pesce"],[("riso",70),("tonno al naturale",80),("pomodori",100),("carote",80),("olio extravergine",10)]),
 "P4": ("Pasta al pomodoro con spinaci","pranzo",20,[],[("pasta integrale",80),("pomodori",150),("spinaci",100),("olio extravergine",10),("parmigiano",10)]),
 "D1": ("Merluzzo al forno con patate e broccoli","cena",35,["pesce"],[("merluzzo",180),("patate",200),("broccoli",150),("olio extravergine",10)]),
 "D2": ("Petto di pollo con spinaci e pane","cena",20,["carne bianca"],[("petto di pollo",150),("spinaci",200),("pane integrale",50),("olio extravergine",10)]),
 "D3": ("Frittata di verdure con pane","cena",20,["uova"],[("uova",150),("verdure miste",200),("parmigiano",10),("olio extravergine",8),("pane integrale",40)]),
 "D4": ("Salmone con finocchi e patate","cena",30,["pesce"],[("salmone",130),("finocchi",200),("patate",150),("olio extravergine",8)]),
 "D5": ("Zuppa di lenticchie e verdure","cena",40,["legumi"],[("lenticchie secche",60),("verdure miste",250),("pane integrale",50),("olio extravergine",10)]),
}
SETT = [("lunedì","C1","P1","D1"),("martedì","C2","P4","D2"),("mercoledì","C3","P2","D3"),
        ("giovedì","C1","P3","D5"),("venerdì","C2","P1","D2"),("sabato","C3","P4","D4"),("domenica","C4","P2","D5")]
GIORNI_DATA = ["2026-12-07","2026-12-08","2026-12-09","2026-12-10","2026-12-11","2026-12-12","2026-12-13"]

def cinque(x): return max(5, int(round(x/5.0))*5)

def pasto(rid, f):
    piatto, tipo, minuti, tag, ing = R[rid]
    k=p=c=g=0.0; out=[]
    for nome,gr in ing:
        q = cinque(gr*f); m = A[nome]
        k+=m[0]*q/100; p+=m[1]*q/100; c+=m[2]*q/100; g+=m[3]*q/100
        out.append({"nome":nome,"quantita":q,"unita":U.get(nome,"g"),"reparto":m[5],"costo":round(m[4]*q/1000,2)})
    return {"tipo":tipo,"piatto":piatto,"minuti":minuti,"tag":tag,"ingredienti":out,
            "kcal":round(k),"proteine":round(p),"carboidrati":round(c),"grassi":round(g)}

def giorno_base(f):
    return sum(pasto(r,f)["kcal"] for r in ("C1","S1","P1","D1"))

def persona(pid, nome, sesso, eta, peso, alt, att, obi, kcal):
    f = kcal / giorno_base(1.0)
    giorni=[]
    for (g,c,p,d),data in zip(SETT,GIORNI_DATA):
        giorni.append({"giorno":g,"data":data,"pasti":[pasto(c,f),pasto("S1",f),pasto(p,f),pasto(d,f)]})
    macro={"proteine":round(kcal*0.18/4),"carboidrati":round(kcal*0.52/4),"grassi":round(kcal*0.30/9)}
    return {"id":pid,"nome":nome,
            "profilo":{"sesso":sesso,"eta":eta,"peso_kg":peso,"altezza_cm":alt,"attivita":att,"obiettivo":obi,
                       "alimentazione":"mediterranea","salute":[],"evita":[]},
            "obiettivi":{"kcal":kcal,"macro_g":macro},
            "avvisi":[{"livello":"info","testo":"Dati di esempio: non sono i tuoi."}],
            "giorni":giorni}

def spesa(persone):
    tot={}
    for pe in persone:
        for gg in pe["giorni"]:
            for pa in gg["pasti"]:
                for i in pa["ingredienti"]:
                    t=tot.setdefault(i["nome"],{"nome":i["nome"],"quantita":0,"unita":i["unita"],"reparto":i["reparto"],"costo":0.0})
                    t["quantita"]+=i["quantita"]; t["costo"]+=i["costo"]
    voci=[]
    for v in sorted(tot.values(), key=lambda x:(x["reparto"],x["nome"])):
        v["costo"]=round(v["costo"],2); voci.append(v)
    return voci

persone=[persona("persona-a","Persona A","uomo",45,78,178,"moderata","mantenere",2300),
         persona("persona-b","Persona B","donna",42,62,165,"leggera","mantenere",1800)]
voci=spesa(persone); costo=round(sum(v["costo"] for v in voci),2)

piano={
 "id":"esempio-settimana","esempio":True,"titolo":"Settimana di esempio","dal":"2026-12-07","al":"2026-12-13",
 "creato":"2026-12-07","stagione":"inverno","zona":"nord",
 "note":"Piano di esempio generato da tools/genera_esempio.py: serve solo a provare il sito. I piani veri li crea il progetto Claude.",
 "preferenze":{"pasti":["colazione","spuntino","pranzo","cena"],"giorni":7,"minuti_per_pasto":40,
   "budget_settimanale":90,"frequenze":{"pesce":3,"legumi":4},"tassativo":False,
   "in_casa":["olio extravergine","riso"],"pasti_fissi":[]},
 "di_stagione":["arance","mandarini","finocchi","broccoli","zucca","spinaci","carote","mele"],
 "costo_stimato":costo,"persone":persone,"spesa":voci}

(RADICE/"dati/piani/esempio-settimana.json").write_text(json.dumps(piano,ensure_ascii=False,indent=1),encoding="utf-8")
print("ok, costo stimato", costo, [p["giorni"][0]["pasti"] and sum(x["kcal"] for x in p["giorni"][0]["pasti"]) for p in persone])
