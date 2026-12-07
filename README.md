# Piani alimentari

Sito di consultazione dei piani alimentari della famiglia (solo lettura, nessuna chiave, nessun server).

- **Come si usa:** i piani li crea il progetto Claude e li pubblica qui; si consultano da telefono e computer.
- **Sezioni:** Piano (giorno e settimana), Spesa (per persona o famiglia, con budget), Famiglia, Dispensa e stagione, Regole, Archivio (scarico json, pdf, excel).
- **Struttura:** `index.html`, `css/`, `js/` il sito · `dati/` piani e indice · `backup/` copie json, pdf, xlsx · `tools/` pubblicazione · `docs/` schema e istruzioni.
- **Pubblicare un piano:** vedi `docs/SCHEMA.md`.
- **Mettere online:** GitHub → Settings → Pages → «Deploy from a branch» → `main`, cartella `/ (root)`.
- **Provare in locale:** `python3 -m http.server` e aprire `http://localhost:8000`.
