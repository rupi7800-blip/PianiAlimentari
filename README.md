# Piani alimentari

Sito di consultazione dei piani alimentari della famiglia (solo lettura, nessuna chiave, nessun server).

- **Come si usa:** i piani li crea il progetto Claude e li pubblica qui; si consultano da telefono e computer.
- **Sezioni:** Piano (giorno e settimana), Spesa (per persona o famiglia, con budget), Famiglia (profili modificabili: il salvataggio aggiorna il repository), Dispensa e stagione, Regole, Archivio (scarico json, pdf, excel e **pacchetto per l'IA** con tutti i dati), Carica (nuovo piano). Le Regole (preferenze, prodotti abituali, pasti fissi) si modificano dal sito come i profili.
- **Struttura:** `index.html`, `css/`, `js/` il sito · `dati/` piani e indice · `backup/` copie json, pdf, xlsx · `tools/` pubblicazione · `docs/` schema e istruzioni.
- **Pubblicare un piano:** scheda **Carica** del sito (serve un token GitHub personale, una volta), oppure json in `inbox/` da GitHub: GitHub calcola calorie, macro e spesa, controlla il piano e aggiorna il sito. Dettagli in `docs/SCHEMA.md`.
- **Percentuali dei macronutrienti:** nella scheda Famiglia, modificando una persona, si scelgono proteine, carboidrati e grassi (automatiche, schemi pronti o personalizzate, somma 100); il calcolo le usa per i grammi e avvisa se il piano se ne discosta; le riceve anche l'IA nel pacchetto.
- **Alimenti e prezzi:** `dati/alimenti.json` (valori per 100 g, prezzi indicativi da aggiornare).
- **Mettere online:** GitHub → Settings → Pages → «Deploy from a branch» → `main`, cartella `/ (root)`.
- **Provare in locale:** `python3 -m http.server` e aprire `http://localhost:8000`.

## Dopo aver modificato il sito
Lancia `python3 tools/versione.py`: aggiorna il numero di versione dei file in `index.html`, così il telefono scarica subito la versione nuova invece di usare quella in memoria.

## App installabile (PWA)
Il sito si può installare sul telefono come un'app e si consulta anche senza rete (ultima versione dei piani vista).
- **Android (Chrome):** menu ⋮ → «Installa app» / «Aggiungi a schermata Home».
- **iPhone (Safari):** Condividi → «Aggiungi alla schermata Home».

File: `manifest.webmanifest` (nome, colori, icone), `sw.js` (uso senza rete: prima la rete, poi l'ultima copia salvata; non tocca le chiamate a GitHub), `icone/` (si rifanno con `python3 tools/icone.py`).
`python3 tools/versione.py` aggiorna anche la versione della copia salvata in `sw.js`.

## Alimenti, prezzi e Dispensa
Nella scheda **Dispensa** si vedono tutti gli alimenti di `dati/alimenti.json`: si possono **aggiungere** (nome, prezzo al kg, reparto, valori per 100 g, allergeni, gruppo), **modificare** (anche il prezzo) e **attivare o disattivare** con la spunta «usabile nei piani». Le modifiche si salvano su GitHub dal sito (serve il token della scheda Carica). Gli alimenti disattivati non finiscono nel pacchetto per l'IA e fanno rifiutare i piani che li usano. Sempre nella Dispensa, «Esporta gli alimenti» scarica l'elenco (tutti o solo gli usabili) con prezzi e valori per 100 g in PDF, Excel, Word, Markdown e JSON.
## Esportare il piano e la spesa
Nelle schede **Piano** e **Spesa**, in fondo, c'è «Esporta il piano e la spesa»: si sceglie cosa (piano, lista della spesa o entrambi), per chi (una persona o tutta la famiglia) e il formato: **PDF, Excel, Word, Markdown, JSON**. I file si creano nel browser (`js/esporta.js`, nessuna libreria esterna) e non passano da GitHub: funziona anche senza rete.

## Nuovo piano e Ricarica
Nell'intestazione: **＋** apre «Nuovo piano alimentare» (tre passi: pacchetto per l'IA, risposta dell'IA, caricamento del json) e **↻** ricarica il sito cercando la versione più recente: serve soprattutto nell'app installata, dove non c'è il tasto di aggiornamento del browser. «Nuovo piano» è anche nella scheda Piano.
