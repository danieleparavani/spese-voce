// Prova completa nel browser a larghezza di telefono (Playwright).
// Richiede il server locale avviato: npm run serve
// Uso: node tests/e2e/prova.mjs [url]   →  screenshot e file in test-results/

import { chromium, webkit } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const URL_APP = process.argv[2] || 'http://localhost:8080/spese-voce/';
const OUT = 'test-results';
await mkdir(OUT, { recursive: true });

const TELEFONO = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'it-IT', timezoneId: 'Europe/Rome', hasTouch: true, isMobile: true };
let passi = 0;
function ok(msg) { passi++; console.log(`  ✔ ${msg}`); }
const euroTesto = (n) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n).replace(/\s/g, ' ');

async function pronta(page) {
  await page.waitForSelector('html[data-pronta]');
}

async function inserisci(page, frase, { importo } = {}) {
  await page.fill('#frase', frase);
  await page.click('#form-inserimento button[type=submit]');
  await page.waitForSelector('#scheda[open]');
  if (importo !== undefined) await page.fill('#s-importo', importo);
  await page.click('#s-salva');
  await page.waitForSelector('#scheda', { state: 'hidden' });
  await page.waitForFunction(() => document.querySelector('#frase').value === '');
}

async function conteggio(page, n) {
  await page.waitForFunction((n) => window.__speseVoce.stato.spese.length === n, n, { timeout: 5000 });
}

async function testoDi(page, sel) { return (await page.textContent(sel)).replace(/\s/g, ' ').trim(); }

// ---------------------------------------------------------------- 1. flusso principale
console.log('\n1. Inserimento, modifica, eliminazione, totali (Chromium, 390×844)');
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...TELEFONO, acceptDownloads: true });
const page = await ctx.newPage();
const errori = [];
page.on('pageerror', (e) => errori.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errori.push(m.text()); });
await page.goto(URL_APP);
await pronta(page);

// date di riferimento calcolate nel browser
const date = await page.evaluate(() => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const o = new Date();
  const ieri = new Date(o.getFullYear(), o.getMonth(), o.getDate() - 1);
  const lun = new Date(o.getFullYear(), o.getMonth(), o.getDate() - ((o.getDay() + 6) % 7));
  return { oggi: iso(o), ieri: iso(ieri), lunedi: iso(lun) };
});

// a) caffè
await page.fill('#frase', 'caffè al bar un euro e cinquanta');
await page.click('#form-inserimento button[type=submit]');
await page.waitForSelector('#scheda[open]');
assert.equal(await page.inputValue('#s-importo'), '1,50');
assert.equal(await page.inputValue('#s-descrizione'), 'Caffè al bar');
assert.equal(await page.inputValue('#s-categorie input:checked'), 'bar');
assert.equal(await page.inputValue('#s-data'), date.oggi);
await page.screenshot({ path: `${OUT}/2-conferma.png` });
ok('scheda di conferma compilata: 1,50 €, "Caffè al bar", Bar e caffè, oggi');
await page.click('#s-salva');
await page.waitForSelector('#avviso-toast:not([hidden])');
assert.match(await testoDi(page, '#avviso-toast'), /Salvata: 1,50 €/);
assert.ok(await page.isVisible('#toast-annulla'));
ok('messaggio dopo il salvataggio con "Annulla"');
await page.waitForFunction(() => document.querySelector('#frase').value === '');

// b) "pane" senza importo: campo vuoto ed evidenziato
await page.fill('#frase', 'pane');
await page.click('#form-inserimento button[type=submit]');
await page.waitForSelector('#scheda[open]');
assert.equal(await page.inputValue('#s-importo'), '');
assert.ok(await page.isVisible('#avviso-importo'));
assert.ok(await page.$eval('.campo-importo', (e) => e.classList.contains('mancante')));
await page.click('#s-salva');
assert.ok(await page.isVisible('#scheda'), 'non salva senza importo');
await page.screenshot({ path: `${OUT}/2b-importo-mancante.png` });
ok('"pane": importo vuoto ed evidenziato, il salvataggio è bloccato finché non si scrive');
await page.fill('#s-importo', '2,40');
await page.click('#s-salva');
await page.waitForSelector('#scheda', { state: 'hidden' });
await page.waitForFunction(() => document.querySelector('#frase').value === '');

// c) benzina ieri
await inserisci(page, 'ieri benzina 40 euro');
ok('tre spese inserite (caffè 1,50 oggi, pane 2,40 oggi, benzina 40 ieri)');

// d) modifica: il pane diventa 3,10
await page.click('.barra [data-vai=spese]');
await page.click('#elenco-giorni .voce:has-text("Pane")');
await page.waitForSelector('#scheda[open]');
await page.fill('#s-importo', '3,10');
await page.click('#s-salva');
await page.waitForSelector('#scheda', { state: 'hidden' });
assert.ok((await testoDi(page, '#elenco-giorni')).includes('3,10 €'));
ok('modifica: pane da 2,40 a 3,10 €');

// e) elimina il caffè (con conferma)
await page.click('#elenco-giorni .voce:has-text("Caffè al bar")');
await page.waitForSelector('#scheda[open]');
await page.click('#s-elimina');
await page.waitForSelector('#conferma[open]');
assert.match(await testoDi(page, '#conferma-titolo'), /Eliminare/);
await page.click('#conferma-si');
await page.waitForSelector('#conferma', { state: 'hidden' });
await page.waitForFunction(() => !document.querySelector('#elenco-giorni').textContent.includes('Caffè al bar'), null, { timeout: 5000 });
assert.ok(!(await testoDi(page, '#elenco-giorni')).includes('Caffè al bar'));
ok('eliminazione con dialogo di conferma: caffè rimosso');
await page.screenshot({ path: `${OUT}/4-elenco.png` });

// f) totali attesi: oggi 3,10; settimana e mese dipendono da dove cade "ieri"
await page.click('.barra [data-vai=oggi]');
const atteseOggi = 3.10;
const atteseSett = 3.10 + (date.ieri >= date.lunedi ? 40 : 0);
const atteseMese = 3.10 + (date.ieri.slice(0, 7) === date.oggi.slice(0, 7) ? 40 : 0);
assert.equal(await testoDi(page, '#tot-oggi'), euroTesto(atteseOggi));
assert.equal(await testoDi(page, '#tot-settimana'), euroTesto(atteseSett));
assert.equal(await testoDi(page, '#tot-mese'), euroTesto(atteseMese));
ok(`totali giusti: oggi ${euroTesto(atteseOggi)}, settimana ${euroTesto(atteseSett)}, mese ${euroTesto(atteseMese)}`);
await page.waitForSelector('#avviso-toast', { state: 'hidden', timeout: 8000 });
await page.screenshot({ path: `${OUT}/1-oggi.png` });

await page.click('.barra [data-vai=riepilogo]');
await page.waitForSelector('#ciambella svg');
assert.equal((await page.$$('#legenda li')).length, atteseMese > 3.10 ? 2 : 1);
await page.screenshot({ path: `${OUT}/3-riepilogo.png` });
ok('riepilogo a ciambella del mese con importi e percentuali');

const barreOggi = await page.$$eval('#grafico-giorni rect.oggi', (r) => r.length);
const barreMesi = await page.$$eval('#grafico-mesi text.etichetta-asse', (t) => t.length);
const righeConfronto = await page.$$eval('#confronto li', (l) => l.length);
assert.equal(barreOggi, 1, 'la barra di oggi è evidenziata');
assert.equal(barreMesi, 12, '12 mesi sull\'asse');
assert.ok(righeConfronto >= 1);
assert.match(await page.getAttribute('#grafico-mesi svg', 'aria-label'), /Totale mese per mese/);
ok(`grafici dell'andamento: giorno per giorno (oggi evidenziato), 12 mesi, confronto con ${righeConfronto} categorie`);

// ---------------------------------------------------------------- 3. CSV e backup
console.log('\n3. CSV, backup, svuotamento e ripristino');
await page.click('.barra [data-vai=impostazioni]');
let [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btn-csv')]);
await dl.saveAs(`${OUT}/spese.csv`);
const csv = await readFile(`${OUT}/spese.csv`);
assert.deepEqual([...csv.subarray(0, 3)], [0xEF, 0xBB, 0xBF], 'BOM UTF-8');
const righe = csv.toString('utf8').replace(/^﻿/, '').trim().split('\r\n');
assert.equal(righe[0], 'Data;Importo;Categoria;Descrizione');
assert.ok(righe.some((r) => /;3,10;Spesa alimentare;Pane$/.test(r)));
console.log('     prime righe del CSV:\n       ' + righe.slice(0, 4).join('\n       '));
ok('CSV con BOM, separatore ";" e virgola decimale');

[dl] = await Promise.all([page.waitForEvent('download'), page.click('#vista-impostazioni [data-azione=backup]')]);
await dl.saveAs(`${OUT}/backup.json`);
const backup = JSON.parse(await readFile(`${OUT}/backup.json`, 'utf8'));
const prima = backup.spese.length;
assert.equal(prima, 2);
ok(`backup JSON con ${prima} spese`);

// svuota i dati come farebbe "cancella dati del browser"
await page.evaluate(() => new Promise((ok, ko) => {
  const r = indexedDB.open('spese-voce');
  r.onsuccess = () => { const tx = r.result.transaction('spese', 'readwrite'); tx.objectStore('spese').clear(); tx.oncomplete = ok; tx.onerror = ko; };
}));
await page.reload();
await pronta(page);
await page.click('.barra [data-vai=impostazioni]');
assert.equal(await page.evaluate(() => window.__speseVoce.stato.spese.length), 0);
ok('dati svuotati: 0 spese');

await page.setInputFiles('#file-backup', `${OUT}/backup.json`);
await page.waitForSelector('#conferma[open]');
const anteprima = await testoDi(page, '#conferma-testo');
assert.match(anteprima, /2 spese da importare/);
console.log(`     anteprima: "${anteprima.replace(/\s+/g, ' ')}"`);
await page.click('#conferma-si');
await page.waitForSelector('#conferma', { state: 'hidden' });
await conteggio(page, prima);
assert.equal(await page.evaluate(() => window.__speseVoce.stato.spese.length), prima);
ok(`ripristino: ${prima} spese, come nel backup`);

await page.setInputFiles('#file-backup', `${OUT}/backup.json`);
await page.waitForSelector('#conferma[open]');
assert.match(await testoDi(page, '#conferma-testo'), /già presenti/);
await page.click('#conferma-si');
await page.waitForTimeout(500);
assert.equal(await page.evaluate(() => window.__speseVoce.stato.spese.length), prima);
ok('secondo ripristino dello stesso file: nessun doppione');

// ---------------------------------------------------------------- 4. manifest, service worker, offline
console.log('\n4. Manifest, service worker e funzionamento offline');
const manifest = await page.evaluate(async () => {
  const href = document.querySelector('link[rel=manifest]').href;
  const m = await (await fetch(href)).json();
  const icone = await Promise.all(m.icons.map(async (i) => {
    const r = await fetch(new URL(i.src, href));
    const b = await createImageBitmap(await r.blob());
    return { src: i.src, sizes: i.sizes, purpose: i.purpose, ok: r.ok, reale: `${b.width}x${b.height}` };
  }));
  return { ...m, icone };
});
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.start_url, './');
assert.ok(manifest.icone.every((i) => i.ok && i.reale === i.sizes), 'icone presenti e delle misure dichiarate');
assert.ok(manifest.icone.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
assert.ok(manifest.icone.some((i) => i.sizes === '192x192'));
ok(`manifest valido: "${manifest.name}", ${manifest.icone.length} icone (${manifest.icone.map((i) => i.sizes + ' ' + i.purpose).join(', ')})`);

const sw = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready;
  return { stato: reg.active?.state, scope: reg.scope, controllata: Boolean(navigator.serviceWorker.controller) };
});
assert.equal(sw.stato, 'activated');
ok(`service worker attivo (scope ${sw.scope}), pagina controllata: ${sw.controllata}`);

await ctx.setOffline(true);
await page.goto(URL_APP + '#oggi');
await page.reload();
await pronta(page);
assert.ok(await page.isVisible('#frase'));
await inserisci(page, 'giornale 2 euro');
assert.equal(await page.evaluate(() => window.__speseVoce.stato.spese.length), prima + 1);
await page.screenshot({ path: `${OUT}/5-offline.png` });
ok('offline: l\'app si riapre e l\'inserimento scritto funziona');
await ctx.setOffline(false);

// ---------------------------------------------------------------- 5. assenza della Web Speech API
console.log('\n5. Assenza del riconoscimento vocale');
const ctx2 = await browser.newContext(TELEFONO);
await ctx2.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
const p2 = await ctx2.newPage();
await p2.goto(URL_APP);
await pronta(p2);
const iniziale = await testoDi(p2, '#suggerimento-voce');
assert.match(iniziale, /Usa il microfono della tastiera per dettare/);
await p2.click('#btn-microfono');
assert.ok(await p2.$eval('#suggerimento-voce', (e) => e.classList.contains('evidente')));
assert.equal(await p2.evaluate(() => document.activeElement.id), 'frase');
await p2.screenshot({ path: `${OUT}/6-senza-voce.png` });
ok(`senza Web Speech API compare: "${iniziale}" e il microfono porta al campo`);
await p2.fill('#frase', 'farmacia dodici e quaranta');
await p2.click('#form-inserimento button[type=submit]');
await p2.waitForSelector('#scheda[open]');
assert.equal(await p2.inputValue('#s-importo'), '12,40');
ok('la frase "dettata" dalla tastiera viene interpretata uguale (12,40 €)');
await ctx2.close();

// voce presente ma che fallisce (come su iPhone dalla schermata Home)
const ctx3 = await browser.newContext(TELEFONO);
await ctx3.addInitScript(() => {
  class Finta {
    start() { setTimeout(() => { this.onerror?.({ error: 'service-not-allowed' }); this.onend?.(); }, 50); }
    stop() {} abort() {}
  }
  window.webkitSpeechRecognition = Finta; window.SpeechRecognition = Finta;
});
const p3 = await ctx3.newPage();
await p3.goto(URL_APP);
await pronta(p3);
await p3.click('#btn-microfono');
await p3.waitForFunction(() => document.querySelector('#suggerimento-voce').classList.contains('evidente'));
assert.match(await testoDi(p3, '#suggerimento-voce'), /microfono della tastiera/);
assert.ok(await p3.$eval('#btn-microfono', (e) => e.classList.contains('tastiera')));
ok('voce del browser che fallisce (service-not-allowed): passa da sola alla dettatura da tastiera');
await ctx3.close();

// ---------------------------------------------------------------- Safari (WebKit)
console.log('\nExtra. Stessa app nel motore di Safari (WebKit)');
const wk = await webkit.launch().catch((e) => {
  if (process.env.CI) throw e; // su GitHub la prova con WebKit è obbligatoria
  console.log('  – NON ESEGUITA: WebKit non parte su questo computer (viene provata su GitHub a ogni pubblicazione)');
});
if (wk) {
const wctx = await wk.newContext(TELEFONO);
const wp = await wctx.newPage();
const werr = [];
wp.on('pageerror', (e) => werr.push(e.message));
await wp.goto(URL_APP);
await pronta(wp);
await inserisci(wp, 'parcheggio 2.50');
assert.equal(await testoDi(wp, '#tot-oggi'), euroTesto(2.5));
await wp.click('.barra [data-vai=riepilogo]');
await wp.waitForSelector('#ciambella svg');
await wp.screenshot({ path: `${OUT}/7-webkit-riepilogo.png` });
assert.deepEqual(werr, []);
ok('WebKit: inserimento, totale e riepilogo funzionano senza errori');
await wk.close();
}

assert.deepEqual(errori, [], 'nessun errore nella console');
ok('nessun errore JavaScript nella console');
await browser.close();
console.log(`\nTutti i controlli superati (${passi}). Screenshot e file in ${OUT}/`);
await writeFile(`${OUT}/esito.txt`, `ok ${passi} controlli ${new Date().toISOString()}\n`);
