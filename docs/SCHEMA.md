# Formato di un piano (`dati/piani/<id>.json`)

Il sito legge solo questi file. Un piano = un file. Campi con `?` sono facoltativi.

```jsonc
{
  "id": "2026-12-07-famiglia",        // minuscolo, senza spazi: è anche il nome dei file
  "titolo": "Settimana 7–13 dicembre",
  "dal": "2026-12-07", "al": "2026-12-13",
  "creato?": "2026-12-06", "stagione?": "inverno", "zona?": "nord",
  "note?": "testo libero",
  "esempio?": false,                  // true mostra la fascia «piano di esempio»
  "preferenze?": {
    "pasti": ["colazione","spuntino","pranzo","merenda","cena"],
    "giorni": 7, "minuti_per_pasto": 40, "budget_settimanale": 90,
    "frequenze": {"pesce": 3, "legumi": 4},   // si confrontano con i "tag" dei pasti
    "tassativo": false,
    "in_casa": ["olio extravergine"],
    "pasti_fissi": []
  },
  "di_stagione?": ["arance", "finocchi"],
  "costo_stimato?": 88.47,
  "persone": [{
    "id": "roberto", "nome": "Roberto",
    "profilo?": {"sesso":"uomo","eta":47,"peso_kg":78,"altezza_cm":178,"attivita":"moderata",
                 "obiettivo":"mantenere","alimentazione":"mediterranea","salute":[],"evita":[]},
    "obiettivi": {"kcal": 2300, "macro_g": {"proteine":104,"carboidrati":299,"grassi":77}},
    "avvisi?": [{"livello":"info|attenzione|grave","testo":"..."}],
    "giorni": [{
      "giorno": "lunedì", "data": "2026-12-07",
      "pasti": [{
        "tipo": "colazione|spuntino|pranzo|merenda|cena",
        "piatto": "Porridge di avena con mela e noci",
        "kcal": 572, "proteine?": 21, "carboidrati?": 81, "grassi?": 19,
        "minuti?": 10, "tag?": ["pesce","legumi"], "nota?": "...",
        "ingredienti": [{"nome":"fiocchi d'avena","quantita":70,"unita":"g","reparto?":"Dispensa","costo?":0.25}]
      }]
    }]
  }],
  "spesa?": [{"nome":"merluzzo","quantita":250,"unita":"g","reparto":"Carne e pesce","costo":3.5}]
}
```

- La lista della spesa **per persona** è calcolata dagli ingredienti. Per **tutta la famiglia** il sito usa `spesa` se c'è, altrimenti somma gli ingredienti di tutti.
- `costo` di un ingrediente è il costo di quella quantità, non il prezzo al chilo.
- Unità consigliate: `g`, `ml`, `pz`.

## Pubblicare

```bash
python3 tools/pubblica.py percorso/piano.json   # controlla, copia, crea backup e indice
git add -A && git commit -m "Nuovo piano" && git push
```
Crea `backup/<id>.json`, `.xlsx`, `.pdf` e aggiorna `dati/index.json`. Servono `openpyxl` e `reportlab`.
