# Spese a voce

## Scopo e utente
PWA installabile sul telefono per registrare le spese giornaliere, scrivendo o dettando a voce.
L'utente è un amico del proprietario del repository: pratico con la tecnologia, vuole un'app moderna e pulita.
Può avere Android (Chrome) o iPhone (Safari): l'app deve funzionare bene su entrambi.
Il proprietario del repository non programma: spiegare in italiano semplice.

## Regole fisse
- **I dati restano solo sul telefono** (IndexedDB). Niente server, niente account, niente servizi esterni, niente analytics.
- **L'importo non si inventa mai**: se l'interprete non lo trova, il campo resta vuoto ed evidenziato.
- Interfaccia **in italiano**, importi in euro, pensata prima per lo schermo del telefono.
- L'inserimento scritto deve funzionare sempre, anche offline e senza voce del browser.
- Nessun dato delle spese nel repository (il repository è pubblico).
- Percorsi sempre relativi (il sito sta in `/spese-voce/` su GitHub Pages).
- Accessibilità: contrasto sufficiente, bersagli di almeno 44 px, etichette per i lettori di schermo, tema chiaro/scuro automatico.

## Struttura del codice
HTML, CSS e JavaScript semplici (moduli ES), senza compilazione: i file del repository sono quelli che girano sul telefono.
- `index.html` unica pagina con tutte le schermate (Oggi, Spese, Riepilogo, Impostazioni, Guida) e le schede (`<dialog>`)
- `css/app.css` stile, con i colori in variabili CSS (`:root` + `prefers-color-scheme: dark`)
- `js/app.js` avvio, stato, disegno delle schermate, eventi, registrazione del service worker
- `js/interprete.js` frase → importo (centesimi), descrizione, categoria, data. Funzioni pure, testate
- `js/numeri-parole.js` numeri in parole italiane → interi (tabella 0–9999)
- `js/categorie.js` categorie predefinite (icona, colore, parole chiave)
- `js/voce.js` Web Speech API (`it-IT`) e codici d'errore che fanno passare alla dettatura della tastiera
- `js/ocr.js` foto → testo, sul telefono (Tesseract, file in `vendor/ocr/` copiati da npm, scaricati solo al primo uso). Uniforma la luce prima di leggere. La foto non si invia e non si salva
- `js/scontrino.js` testo dello scontrino → totale, negozio, data, categoria. Il totale si prende solo da una riga che lo dichiara; se le righe non concordano si segnala. Funzioni pure, testate
- `js/db.js` IndexedDB (`spese`, `impostazioni`) e `navigator.storage.persist`
- `js/backup.js` CSV per Excel (`;`, virgola decimale, UTF-8 con BOM), backup/ripristino JSON senza doppioni
- `js/formato.js` importi e date (sempre in ora locale, formato `AAAA-MM-GG`)
- `js/ciambella.js` grafico a ciambella in SVG
- `js/grafici.js` andamento nel tempo: barre giorno per giorno, ultimi 12 mesi, confronto per categoria con il mese prima (nel mese in corso sullo stesso periodo). Calcoli puri + disegno SVG
- `sw.js` service worker: cache dei file, offline, aggiornamento su richiesta
- `manifest.webmanifest`, `icons/` (generate da `scripts/icone.mjs`), `fonts/` (Bricolage Grotesque, licenza OFL)
- `tests/interprete.test.js`, `tests/grafici.test.js`, `tests/scontrino.test.js` test dei calcoli (node:test) · `tests/e2e/prova.mjs` prova completa nel browser (Playwright) · `tests/e2e/scontrini.mjs` lettura di foto simulate di scontrini
- `.github/workflows/pages.yml` test + pubblicazione su GitHub Pages a ogni push su `main`

Importi sempre interi in **centesimi** (`importoCent`). Spesa: `{id, importoCent, descrizione, categoriaId, data, creata, modificata}`.

## Comandi (dalla cartella del progetto)
Prima volta: `npm install` e `npx playwright install chromium webkit`.
- Provare in locale: `npm run serve` → http://localhost:8080/spese-voce/
- Test di interprete, grafici e scontrini: `npm test`
- Prova completa nel browser (con il server avviato): `npm run e2e` (screenshot in `test-results/`)
- Rigenerare le icone: `node scripts/icone.mjs`
- Pubblicare: commit e `git push` su `main`; GitHub Actions esegue i test e pubblica. Controllo: `gh run list`, `gh run view`.

## Nuova versione
A ogni modifica pubblicata aumentare **`VERSIONE` sia in `sw.js` sia in `js/app.js`** (stessa stringa) e
aggiornare l'elenco `FILE` in `sw.js` se si aggiungono file. Così il telefono mostra "Nuova versione disponibile"
e, al tocco su Aggiorna, ricarica senza toccare i dati in IndexedDB.
Se si sostituiscono i file in `vendor/ocr/`, cambiare anche il numero di `CACHE_OCR` in `sw.js`.

Su questo PC Windows (Smart App Control) può bloccare WebKit di Playwright: non disattivarlo, la prova con WebKit gira su GitHub Actions ed è obbligatoria per pubblicare.
