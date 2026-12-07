// Test dell'interprete degli scontrini: npm test. Negozi e cifre sono inventati.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretaScontrino, importiNellaRiga } from '../js/scontrino.js';
import { CATEGORIE_PREDEFINITE } from '../js/categorie.js';

const OGGI = new Date(2026, 11, 7);
const leggi = (t) => interpretaScontrino(t, { categorie: CATEGORIE_PREDEFINITE, oggi: OGGI });

const SUPER = `SUPERMERCATO LA QUERCIA S.R.L.
VIA ROMA 12 - 00100 ROMA
P.IVA 01234567890
DOCUMENTO COMMERCIALE
di vendita o prestazione
DESCRIZIONE IVA Prezzo(€)
LATTE INTERO 4% 1,59
PANE CASERECCIO 4% 2,40
DETERSIVO 22% 4,99
SCONTO -1,00
SUBTOTALE 7,98
TOTALE COMPLESSIVO 7,98
di cui IVA 0,98
Pagamento contante 10,00
Resto 2,02
Importo pagato 7,98
05-12-2026 18:42
DOCUMENTO N. 0123-0045`;

test('scontrino completo: totale, negozio, categoria, data', () => {
  const r = leggi(SUPER);
  assert.equal(r.importoCent, 798);
  assert.equal(r.importoIncerto, false);
  assert.equal(r.descrizione, 'Supermercato La Quercia');
  assert.equal(r.categoriaId, 'spesa');
  assert.equal(r.data, '2026-12-05');
});

test('contanti, resto, IVA e subtotale non sono mai il totale', () => {
  const r = leggi('NEGOZIO PROVA\nCAMICIA 30,00\nSUBTOTALE 30,00\nTOTALE IVA 5,41\nCONTANTI 50,00\nRESTO 20,00');
  assert.equal(r.importoCent, null);
});

test('senza riga del totale l\'importo resta vuoto', () => {
  assert.equal(leggi('BAR CENTRALE\nCAFFE 1,20\nCORNETTO 1,50').importoCent, null);
  assert.equal(leggi('').importoCent, null);
});

test('errori di lettura tipici', () => {
  assert.equal(leggi('FARMACIA VERDI\nT0TALE C0MPLESSIVO 1O,5O').importoCent, 1050);
  assert.equal(leggi('FARMACIA VERDI\nTOTALE EURO 12 , 40').importoCent, 1240);
  assert.equal(leggi('FARMACIA VERDI\nTOTALE COMPLESSIVO\n12.40').importoCent, 1240);
});

test('migliaia', () => {
  assert.equal(leggi('MOBILI BELLI\nTOTALE COMPLESSIVO 1.234,50').importoCent, 123450);
});

test('ricevuta del POS: importo preso ma da controllare', () => {
  const r = leggi('TRATTORIA DA NINO\nPAGAMENTO ELETTRONICO\nIMPORTO EUR 42,00\n06/12/26 21:15');
  assert.equal(r.importoCent, 4200);
  assert.equal(r.importoIncerto, true);
  assert.equal(r.categoriaId, 'ristoranti');
  assert.equal(r.data, '2026-12-06');
});

test('righe che non concordano: da controllare', () => {
  const r = leggi('BAR X\nTOTALE COMPLESSIVO 8,50\nPagamento elettronico 3,50');
  assert.equal(r.importoCent, 850);
  assert.equal(r.importoIncerto, true);
});

test('date future, impossibili o di scadenza ignorate', () => {
  for (const riga of ['31/02/2026 10:00', '20/12/2026 10:00', 'Buono valido entro 01/12/2026']) {
    const r = leggi(`BAR X\nTOTALE 2,00\n${riga}`);
    assert.equal(r.dataTrovata, false, riga);
    assert.equal(r.data, '2026-12-07');
  }
});

test('categoria dai prodotti quando il nome non dice nulla', () => {
  assert.equal(leggi('DA GIGI\nCAPPUCCINO 1,60\nCORNETTO 1,40\nPANINO 4,00\nTOTALE 7,00').categoriaId, 'bar');
});

test('importi: percentuali, date e sconti esclusi', () => {
  assert.deepEqual(importiNellaRiga('PASTA 10,00% 1,29'), [129]);
  assert.deepEqual(importiNellaRiga('05.12.2026 SCONTO -1,00'), []);
});
