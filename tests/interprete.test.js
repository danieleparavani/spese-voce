// Test dell'interprete: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpreta } from '../js/interprete.js';
import { CATEGORIE_PREDEFINITE } from '../js/categorie.js';
import { leggiImporto } from '../js/formato.js';

const OGGI = new Date(2026, 11, 2); // mercoledì 2 dicembre 2026
const D0 = '2026-12-02';
const D1 = '2026-12-01';
const D2 = '2026-11-30';

// [frase, importo in euro (null = assente), categoria attesa, data attesa, descrizione attesa (facoltativa)]
const CASI = [
  ['caffè al bar un euro e cinquanta', 1.5, 'bar', D0, 'Caffè al bar'],
  ['benzina 40 euro', 40, 'trasporti', D0, 'Benzina'],
  ['spesa al supermercato 23,70', 23.7, 'spesa', D0, 'Spesa al supermercato'],
  ['ieri pizza con amici venti euro', 20, 'ristoranti', D1, 'Pizza con amici'],
  ['farmacia dodici e quaranta', 12.4, 'salute', D0, 'Farmacia'],
  ['regalo per mamma 35', 35, 'regali', D0, 'Regalo per mamma'],
  ['parcheggio 2.50', 2.5, 'trasporti', D0, 'Parcheggio'],
  ['pane', null, 'spesa', D0, 'Pane'],
  ['caffè al bar 1,50', 1.5, 'bar', D0],
  ['cappuccino e cornetto € 3', 3, 'bar', D0, 'Cappuccino e cornetto'],
  ['3 euro gelato', 3, 'bar', D0, 'Gelato'],
  ['cena al ristorante cento euro', 100, 'ristoranti', D0],
  ['affitto mille e due', 1002, 'casa', D0, 'Affitto'],
  ["l'altro ieri cinema 9 euro", 9, 'svago', D2, 'Cinema'],
  ['altroieri treno 12,80', 12.8, 'trasporti', D2],
  ['scarpe 79,90 €', 79.9, 'abbigliamento', D0, 'Scarpe'],
  ['ho speso 15 euro di gasolio', 15, 'trasporti', D0, 'Gasolio'],
  ['bolletta della luce centoventi euro', 120, 'casa', D0],
  ['bolletta del gas cento venti euro e trenta', 120.3, 'casa', D0],
  ['fiori per il compleanno di Anna venticinque euro', 25, 'regali', D0],
  ['dentista duecento', 200, 'salute', D0],
  ['libro 18 euro e 50', 18.5, 'svago', D0],
  ['aperitivo 8 euro e 50 centesimi', 8.5, 'bar', D0],
  ['caffè cinquanta centesimi', 0.5, 'bar', D0],
  ['un caffè', null, 'bar', D0, 'Un caffè'],
  ['ieri visita medica cento e cinquanta', 150, 'salute', D1],
  ['pedaggio autostrada 7.40', 7.4, 'trasporti', D0],
  ['Esselunga 54,32', 54.32, 'spesa', D0],
  ['maglietta ventinove euro e novanta', 29.9, 'abbigliamento', D0],
  ['ricarica telefono 10 €', 10, 'casa', D0],
  ['ventitré euro sushi', 23, 'ristoranti', D0, 'Sushi'],
  ['taxi 1.234,50', 1234.5, 'trasporti', D0],
  ['qualcosa di strano 4', 4, 'altro', D0],
  ['oggi due pizze da asporto 16 euro', 16, 'ristoranti', D0],
  ['palestra duemila', 2000, 'svago', D0],
  ['gelato un euro e mezzo', 1.5, 'bar', D0],
  ['Farmacia dodici e quaranta.', 12.4, 'salute', D0, 'Farmacia'],
  ['latte e uova', null, 'spesa', D0],
  ['spritz 6€', 6, 'bar', D0],
  ['ieri colazione al bar tre euro e venti', 3.2, 'bar', D1],
];

for (const [frase, importo, categoria, data, descrizione] of CASI) {
  test(`"${frase}"`, () => {
    const r = interpreta(frase, { categorie: CATEGORIE_PREDEFINITE, oggi: OGGI });
    const atteso = importo === null ? null : Math.round(importo * 100);
    assert.equal(r.importoCent, atteso, 'importo');
    assert.equal(r.categoriaId, categoria, 'categoria');
    assert.equal(r.data, data, 'data');
    if (descrizione !== undefined) assert.equal(r.descrizione, descrizione, 'descrizione');
  });
}

test('categoria non trovata → Altro e segnalata come non trovata', () => {
  const r = interpreta('cosa misteriosa 5 euro', { categorie: CATEGORIE_PREDEFINITE, oggi: OGGI });
  assert.equal(r.categoriaId, 'altro');
  assert.equal(r.categoriaTrovata, false);
});

test('frase vuota: nessun importo inventato', () => {
  const r = interpreta('', { categorie: CATEGORIE_PREDEFINITE, oggi: OGGI });
  assert.equal(r.importoCent, null);
});

test('lettura del campo importo', () => {
  assert.equal(leggiImporto('1,50'), 150);
  assert.equal(leggiImporto('1.50'), 150);
  assert.equal(leggiImporto('1.234,50'), 123450);
  assert.equal(leggiImporto('3'), 300);
  assert.equal(leggiImporto('€ 3,5'), 350);
  assert.equal(leggiImporto(''), null);
  assert.equal(leggiImporto('abc'), null);
  assert.equal(leggiImporto('0'), null);
});
