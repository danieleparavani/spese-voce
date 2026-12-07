// Prova della lettura degli scontrini: disegna scontrini finti come foto (storti, in ombra, sfocati) e li fa leggere all'app.
// Richiede il server locale: npm run serve.  Uso: node tests/e2e/scontrini.mjs [url]
import { chromium, webkit } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const URL_APP = process.argv[2] || 'http://localhost:8080/spese-voce/';
const OUT = 'test-results';
await mkdir(OUT, { recursive: true });
const TELEFONO = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'it-IT', timezoneId: 'Europe/Rome', hasTouch: true, isMobile: true };
const pad = (n) => String(n).padStart(2, '0');
const ieri = new Date(Date.now() - 86400000);
const DATA = `${pad(ieri.getDate())}-${pad(ieri.getMonth() + 1)}-${ieri.getFullYear()}`;
const ISO = `${ieri.getFullYear()}-${pad(ieri.getMonth() + 1)}-${pad(ieri.getDate())}`;

const r = (a, b) => `${a.padEnd(26)}${b.padStart(10)}`;
const testata = (nome) => [nome.padStart(18 + nome.length / 2), '     VIA DEI TIGLI 12 - 00100 ROMA', '        P.IVA 01234567890', '', '      DOCUMENTO COMMERCIALE', '     di vendita o prestazione', '', r('DESCRIZIONE     IVA', 'Prezzo(€)')];
const coda = (tot, pagato = tot, resto = '0,00') => ['', r('TOTALE COMPLESSIVO', tot), r('di cui IVA', '1,12'), '', r('Pagamento contante', pagato), r('Resto', resto), r('Importo pagato', tot), '', `${DATA} 18:42`, 'DOCUMENTO N. 0123-0045'];
const SCONTRINI = {
  super: { righe: [...testata('SUPERMERCATO LA QUERCIA'), r('LATTE INTERO     4%', '1,59'), r('PANE CASERECCIO  4%', '2,40'), r('DETERSIVO       22%', '4,99'), r('MELE GOLDEN      4%', '3,72'), ...coda('12,70', '20,00', '7,30')], importo: '12,70', categoria: 'spesa', nome: /quercia/i },
  farmacia: { righe: [...testata('FARMACIA SAN MARCO'), r('PARACETAMOLO    10%', '5,80'), r('CEROTTI         22%', '3,65'), ...coda('9,45')], importo: '9,45', categoria: 'salute', nome: /farmacia/i },
  trattoria: { righe: [...testata('TRATTORIA DA NINO'), r('COPERTO         10%', '4,00'), r('PRIMI           10%', '22,00'), r('VINO            10%', '12,50'), ...coda('38,50')], importo: '38,50', categoria: 'ristoranti', nome: /nino/i },
};
const FOTO = {
  dritta: '',
  storta: 'transform: rotate(3deg);',
  prospettiva: 'transform: perspective(1400px) rotateX(14deg) rotateZ(-2deg);',
  ombra: 'ombra',
  sfocata: 'filter: blur(0.9px) contrast(.6);',
};

const browser = await chromium.launch();
const studio = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1.5 });
async function fotografa(righe, stile) {
  const ombra = stile === 'ombra' ? '<div style="position:fixed;inset:0;background:linear-gradient(115deg,rgba(0,0,0,.65) 0 42%,rgba(0,0,0,.05) 60%)"></div>' : '';
  await studio.setContent(`<body style="margin:0;height:1200px;display:grid;place-items:center;background:repeating-linear-gradient(92deg,#5d4330 0 22px,#6b4d37 22px 47px,#543b29 47px 60px)">
    <pre style="margin:0;padding:36px 30px;background:#efece4;color:#3a3a40;font:27px/1.35 'Courier New',monospace;font-weight:600;${stile === 'ombra' ? '' : stile}">${righe.join('\n')}</pre>${ombra}</body>`);
  return { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: await studio.screenshot({ type: 'jpeg', quality: 70 }) };
}

async function leggi(page, foto, campo = '#file-galleria') {
  await page.setInputFiles(campo, foto);
  await page.waitForSelector('#scheda[open]', { timeout: 90000 });
  return page.evaluate(() => ({
    importo: document.querySelector('#s-importo').value, nome: document.querySelector('#s-descrizione').value,
    data: document.querySelector('#s-data').value, categoria: document.querySelector('#s-categorie input:checked').value,
    incerto: !document.querySelector('#avviso-incerto').hidden, foto: !document.querySelector('#s-foto').hidden,
  }));
}

async function apri(motore, opzioni = {}) {
  const ctx = await motore.newContext({ ...TELEFONO, ...opzioni });
  const page = await ctx.newPage();
  const richieste = []; const errori = [];
  ctx.on('request', (q) => richieste.push(q));
  page.on('pageerror', (e) => errori.push(e.message));
  await page.goto(URL_APP);
  await page.waitForSelector('html[data-pronta]');
  return { ctx, page, richieste, errori };
}

let sbagliati = 0; let vuoti = 0; let giusti = 0; let altri = 0;
const { ctx, page, richieste, errori } = await apri(browser);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(() => navigator.serviceWorker.controller);
assert.ok(!richieste.some((q) => q.url().includes('/vendor/ocr/')), 'il lettore non si scarica all\'avvio');
console.log('Lettura di scontrini finti (Chromium)');
for (const [nome, s] of Object.entries(SCONTRINI)) {
  for (const [tipo, stile] of Object.entries(FOTO)) {
    const t0 = Date.now();
    const e = await leggi(page, await fotografa(s.righe, stile));
    const okImporto = e.importo === s.importo;
    if (okImporto) giusti++; else if (e.importo === '') vuoti++; else sbagliati++;
    const resto = s.nome.test(e.nome) && e.data === ISO && e.categoria === s.categoria;
    if (!resto) altri++;
    console.log(`  ${okImporto ? '✔' : '✖'}${resto ? '✔' : '✖'} ${nome}/${tipo}: ${e.importo || '(vuoto)'} | ${e.nome} | ${e.data} | ${e.categoria}${e.incerto ? ' | da controllare' : ''} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (nome === 'super' && tipo === 'ombra') {
      await page.waitForTimeout(400);
      const s = await page.$eval('#scheda', (d) => ({ x: d.scrollWidth - d.clientWidth, y: d.scrollTop }));
      assert.deepEqual(s, { x: 0, y: 0 }, 'la scheda parte dalla cima e non scorre di lato');
      await page.screenshot({ path: `${OUT}/10-scontrino.png` });
    }
    await page.click('#s-annulla');
    await page.waitForSelector('#scheda', { state: 'hidden' });
  }
}
console.log(`  importi: ${giusti} giusti, ${vuoti} vuoti, ${sbagliati} sbagliati; ${altri} con negozio, data o categoria da correggere`);

const fuori = richieste.filter((q) => new URL(q.url()).origin !== new URL(URL_APP).origin && !/^(blob|data):/.test(q.url()));
assert.equal(fuori.length, 0, 'nessuna richiesta ad altri siti');
assert.ok(richieste.every((q) => q.method() === 'GET'), 'nessun invio di dati');
console.log('  ✔ la foto non esce dal telefono: nessuna richiesta ad altri siti, nessun invio');

const foto = await fotografa(SCONTRINI.farmacia.righe, '');
await leggi(page, foto, '#file-foto');
await page.click('#s-salva');
await page.waitForFunction(() => window.__speseVoce.stato.spese.length === 1);
const salvata = await page.evaluate(() => window.__speseVoce.stato.spese[0]);
assert.equal(salvata.importoCent, 945);
assert.deepEqual(Object.keys(salvata).sort(), ['categoriaId', 'creata', 'data', 'descrizione', 'id', 'importoCent', 'modificata']);
assert.equal(await page.getAttribute('#s-foto-img', 'src'), null);
console.log('  ✔ salvata come spesa normale, la foto non viene conservata');

await page.setInputFiles('#file-galleria', foto);
await page.waitForSelector('#lettura:not([hidden])');
await page.click('#lettura-annulla');
await page.waitForSelector('#btn-foto', { state: 'visible' });
await page.waitForTimeout(4000);
assert.equal(await page.isVisible('#scheda'), false);
console.log('  ✔ "Annulla" ferma la lettura');

const bianco = await fotografa(['', '', ''], '');
const v = await leggi(page, bianco);
assert.equal(v.importo, '');
assert.ok(await page.isVisible('#avviso-importo'));
await page.click('#s-annulla');
console.log('  ✔ foto senza testo: importo vuoto ed evidenziato');

await page.setInputFiles('#file-galleria', { name: 'rotta.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('non è una foto') });
await page.waitForFunction(() => /Non riesco a leggere/.test(document.querySelector('#toast-testo').textContent));
console.log('  ✔ file non valido: messaggio chiaro, l\'app resta usabile');

await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('html[data-pronta]');
assert.equal((await leggi(page, foto)).importo, '9,45');
console.log('  ✔ offline dopo il primo uso: lo scontrino si legge lo stesso');
assert.deepEqual(errori, []);
await ctx.close();

console.log('Motore di Safari (WebKit)');
const wk = await webkit.launch().catch((e) => {
  if (process.env.CI) throw e; // su GitHub la prova con WebKit è obbligatoria
  console.log('  – NON ESEGUITA: WebKit non parte su questo computer (viene provata su GitHub a ogni pubblicazione)');
});
if (wk) {
const w = await apri(wk);
const ew = await leggi(w.page, foto);
assert.equal(ew.importo, '9,45');
assert.deepEqual(w.errori, []);
console.log(`  ✔ ${ew.importo} | ${ew.nome} | ${ew.data} | ${ew.categoria}`);
await wk.close();
}
await browser.close();
assert.equal(sbagliati, 0, 'nessun importo sbagliato');
assert.ok(giusti >= 13, `almeno 13 importi giusti su 15 (${giusti})`);
console.log('Tutti i controlli sugli scontrini superati.');
