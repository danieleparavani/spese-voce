// Test dei calcoli dei grafici: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totaliGiornalieri, totaliMensili, confrontoCategorie } from '../js/grafici.js';

const s = (data, importoCent, categoriaId) => ({ id: data + importoCent + categoriaId, data, importoCent, categoriaId });
const SPESE = [
  s('2026-12-01', 150, 'bar'),
  s('2026-12-01', 4000, 'trasporti'),
  s('2026-12-02', 310, 'spesa'),
  s('2026-11-01', 200, 'bar'),
  s('2026-11-02', 1000, 'spesa'),
  s('2026-11-20', 5000, 'trasporti'),
  s('2026-01-15', 999, 'casa'),
  s('2025-12-31', 700, 'casa'),
];

test('totali giorno per giorno: tutti i giorni del mese, somme giuste', () => {
  const g = totaliGiornalieri(SPESE, 2026, 11);
  assert.equal(g.length, 31);
  assert.equal(g[0].cent, 4150);
  assert.equal(g[1].cent, 310);
  assert.equal(g[30].cent, 0);
  assert.equal(totaliGiornalieri(SPESE, 2026, 1).length, 28); // febbraio 2026
});

test('ultimi 12 mesi: da gennaio a dicembre 2026, dicembre 2025 escluso', () => {
  const m = totaliMensili(SPESE, 2026, 11);
  assert.equal(m.length, 12);
  assert.deepEqual([m[0].anno, m[0].mese], [2026, 0]);
  assert.deepEqual([m[11].anno, m[11].mese], [2026, 11]);
  assert.equal(m[0].cent, 999);
  assert.equal(m[10].cent, 6200);
  assert.equal(m[11].cent, 4460);
});

test('ultimi 12 mesi a cavallo dell\'anno', () => {
  const m = totaliMensili(SPESE, 2026, 0);
  assert.deepEqual([m[0].anno, m[0].mese], [2025, 1]);
  assert.equal(m[10].cent, 700); // dicembre 2025
  assert.equal(m[11].cent, 999); // gennaio 2026
});

test('confronto con il mese prima, mese intero', () => {
  const c = confrontoCategorie(SPESE, 2026, 11);
  const per = Object.fromEntries(c.map((r) => [r.categoriaId, r]));
  assert.equal(per.trasporti.ora, 4000);
  assert.equal(per.trasporti.prima, 5000);
  assert.equal(per.trasporti.percentuale, -20);
  assert.equal(per.bar.percentuale, -25);
  assert.equal(per.spesa.percentuale, -69);
});

test('confronto sullo stesso periodo (1–2 del mese)', () => {
  const c = confrontoCategorie(SPESE, 2026, 11, 2);
  const per = Object.fromEntries(c.map((r) => [r.categoriaId, r]));
  assert.equal(per.trasporti.prima, 0, 'il 20 novembre resta fuori');
  assert.equal(per.trasporti.percentuale, null, 'categoria nuova nel periodo');
  assert.equal(per.spesa.prima, 1000);
  assert.equal(per.bar.prima, 200);
});

test('confronto di gennaio guarda dicembre dell\'anno prima', () => {
  const c = confrontoCategorie(SPESE, 2026, 0);
  assert.deepEqual(c.map((r) => [r.categoriaId, r.ora, r.prima]), [['casa', 999, 700]]);
});
