# Formato di un piano

## Cosa scrive il modello (file «grezzo»)

Il modello (Claude, Gemini o altro) scrive **solo le scelte**: piatti, ingredienti e grammature.
**Non scrive** calorie, macro, costi, tag, reparti, lista della spesa, avvisi: li calcola `tools/calcola.py`
dalla tabella `dati/alimenti.json`.

- Gli ingredienti devono avere il nome **esatto** di un alimento di `dati/alimenti.json` (o un suo alias). Un alimento con `"usabile": false` (spunta tolta nella scheda **Dispensa** del sito) fa rifiutare il piano.
  Se manca un alimento, si aggiunge alla tabella (copia una riga, con valori per 100 g).
- Unità: `g`, `ml`, oppure `pz` (solo per alimenti con `peso_pz`, come le uova).
- Se manca `obiettivi.kcal`, si calcola dal `profilo` (sesso, eta, peso_kg, altezza_cm, attivita, obiettivo).
- `evita` cerca parole intere: «latte» non blocca mozzarella o burro. Per escludere i latticini usa la voce `intolleranza-lattosio` in `salute`, oppure scrivi «latticini» in `evita`.
- `persone[].profilo` serve per i controlli: `salute` (`celiachia`, `intolleranza-lattosio`, allergie come «allergia alle uova», `insufficienza-renale`…; una voce non riconosciuta genera un avviso),
  `evita` (parole che non devono comparire: cercate anche in categorie e allergeni, es. «crostacei», «noci», «pesce»), `alimentazione` (`vegetariana`, `vegana`, `mediterranea`…),
  `macro_percentuali?` ({"proteine":30,"carboidrati":40,"grassi":30}: interi che fanno 100; se manca o non è valido si usano le percentuali tipiche dell'alimentazione; si sceglie dalla scheda Famiglia). Il calcolo le scrive in `obiettivi.macro_percentuali`, ricava `macro_g` e avvisa se la media settimanale si discosta oltre 5 punti.

Esempio minimo: `docs/esempio-grezzo.json`.

### Profili della famiglia (`dati/famiglia.json`)
I profili si modificano dal sito (scheda **Famiglia**) e finiscono in `dati/famiglia.json`:
`{"persone": [{"id", "nome", "profilo": {...}, "obiettivi?": {"kcal"}}]}`.
Nel piano basta indicare l'`id` (meglio anche il `nome`) e i `giorni`: profilo e calorie decise da te si prendono da lì.
Il **nome** impostato dal sito prevale sempre su quello scritto nel piano; per il resto del profilo ha la precedenza il piano, tranne `salute` ed `evita`, che si uniscono.

### Preferenze (`dati/preferenze.json`)
Si modificano dal sito (scheda **Regole**): pasti, giorni, minuti per pasto, budget, frequenze, cosa hai in casa,
**prodotti da comprare sempre** (`prodotti_abituali`, finiscono nella lista della spesa della famiglia), pasti fissi, zona, note.
Valgono per ogni piano nuovo; se il piano ha un suo blocco `preferenze`, quello ha la precedenza.

### Pacchetto per l'IA
Scheda **Archivio** → *Pacchetto per l'IA*: un solo file (`.md`, oppure `.json` con i soli dati) con istruzioni, formato della risposta,
persone, preferenze, prodotti, tabella alimenti e piani recenti. Si carica in una IA (Claude, Gemini, ChatGPT…): la risposta è il json
del piano, da caricare nella scheda **Carica**.

### Controlli automatici
Problemi **gravi** (glutine con celiachia, lattosio con intolleranza, carne a chi è vegetariano, un cibo della lista «evita»,
frequenze tassative non rispettate) **bloccano** la pubblicazione. Gli altri (calorie lontane dall'obiettivo oltre il 10%,
frequenze indicative, fuori stagione, tempi, budget superato, pasti mancanti) compaiono come avvisi nella scheda Famiglia.

## Il file completo (`dati/piani/<id>.json`)

Dopo il calcolo il piano contiene anche i campi sotto. Quelli con `?` sono facoltativi.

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
    "frequenze": {"legumi": 4, "pesce": {"min": 2, "max": 3}, "carne rossa": {"max": 1}},
        // chiave = gruppo (tag) o alimento; si contano i pasti che lo contengono.
        // un numero vale «almeno N»; {"min","max"} un intervallo; {"min":2,"max":2} = esattamente 2.
        // sotto i 7 giorni i limiti si riducono in proporzione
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
    "obiettivi": {"kcal": 2300, "macro_percentuali": {"proteine":18,"carboidrati":52,"grassi":30}, "macro_g": {"proteine":104,"carboidrati":299,"grassi":77}},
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

- La lista della spesa **per persona** è calcolata dagli ingredienti. Per **tutta la famiglia** il sito usa `spesa` (creata dal calcolo).
- `costo` di un ingrediente è il costo di quella quantità, non il prezzo al chilo.
- Unità consigliate: `g`, `ml`, `pz`.

## Pubblicare

**Dal sito (consigliato):** scheda **Carica** → salva una volta il token di GitHub → scegli il json (o incollalo) → *Carica il piano*. Il sito segue l'elaborazione e dice se è pubblicato o quali errori ci sono. Il token si crea su GitHub (Fine-grained, solo questo repository, permesso *Contents: Read and write*) e resta solo sul dispositivo.

**Da GitHub, senza il sito:** su GitHub, nel repository, apri la cartella `inbox/` → *Add file* → *Upload files* →
carica il json → *Commit changes* sul ramo `main`. Dopo circa un minuto il piano è sul sito (scheda *Actions* per l'esito).
Se c'è un problema il file resta in `inbox/` con accanto `<nome>.errori.txt`.

**Dal computer:**
```bash
python3 tools/pubblica.py percorso/piano.json    # calcola, controlla, crea backup e indice
python3 tools/pubblica.py percorso/piano.json --forza   # pubblica anche con problemi gravi
git add -A && git commit -m "Nuovo piano" && git push
```
Crea `backup/<id>.json`, `.xlsx`, `.pdf` e aggiorna `dati/index.json`. Servono `openpyxl` e `reportlab`.
