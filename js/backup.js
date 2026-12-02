// Esportazione CSV per Excel italiano, backup e ripristino JSON senza doppioni.

import { numeroIt } from './formato.js';

const BOM = '﻿';

function campoCsv(v) {
  const s = String(v ?? '');
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function dataIt(iso) {
  const [a, m, g] = iso.split('-');
  return `${g}/${m}/${a}`;
}

/** CSV: separatore ";", decimali con la virgola, UTF-8 con BOM. Colonne: data, importo, categoria, descrizione. */
export function creaCsv(spese, categorie) {
  const nomi = new Map(categorie.map((c) => [c.id, c.nome]));
  const righe = [['Data', 'Importo', 'Categoria', 'Descrizione'].join(';')];
  const ordinate = [...spese].sort((a, b) => a.data.localeCompare(b.data) || (a.creata || '').localeCompare(b.creata || ''));
  for (const s of ordinate) {
    righe.push([dataIt(s.data), numeroIt(s.importoCent), nomi.get(s.categoriaId) || 'Altro', s.descrizione]
      .map(campoCsv).join(';'));
  }
  return BOM + righe.join('\r\n') + '\r\n';
}

export function creaBackup(spese, categorie) {
  return JSON.stringify({
    app: 'spese-voce',
    formato: 1,
    esportato: new Date().toISOString(),
    categorie,
    spese,
  }, null, 2);
}

function firma(s) {
  return [s.data, s.importoCent, (s.descrizione || '').trim().toLowerCase(), s.categoriaId].join('|');
}

function spesaValida(s) {
  return s && typeof s.id === 'string' && Number.isInteger(s.importoCent) && s.importoCent > 0
    && typeof s.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.data);
}

/**
 * Legge un file di backup e prepara il ripristino.
 * Una spesa è un doppione se ha lo stesso id oppure stessa data, importo, descrizione e categoria di una esistente.
 */
export function analizzaBackup(testo, speseEsistenti, categorieEsistenti) {
  let dati;
  try {
    dati = JSON.parse(testo.replace(/^﻿/, ''));
  } catch {
    throw new Error('Il file non è un backup valido: non è in formato JSON.');
  }
  if (!dati || dati.app !== 'spese-voce' || !Array.isArray(dati.spese)) {
    throw new Error('Il file non è un backup di Spese a voce.');
  }
  const ids = new Set(speseEsistenti.map((s) => s.id));
  const firme = new Set(speseEsistenti.map(firma));
  const nuove = [];
  let doppioni = 0;
  let scartate = 0;
  for (const s of dati.spese) {
    if (!spesaValida(s)) { scartate++; continue; }
    const f = firma(s);
    if (ids.has(s.id) || firme.has(f)) { doppioni++; continue; }
    ids.add(s.id);
    firme.add(f);
    nuove.push({
      id: s.id, importoCent: s.importoCent, descrizione: String(s.descrizione || ''),
      categoriaId: String(s.categoriaId || 'altro'), data: s.data,
      creata: s.creata || new Date().toISOString(), modificata: s.modificata || null,
    });
  }
  const idCat = new Set(categorieEsistenti.map((c) => c.id));
  const categorieNuove = (Array.isArray(dati.categorie) ? dati.categorie : [])
    .filter((c) => c && typeof c.id === 'string' && typeof c.nome === 'string' && !idCat.has(c.id))
    .map((c) => ({ id: c.id, nome: c.nome, icona: c.icona || '📦', colore: c.colore || '#6B7280',
      parole: Array.isArray(c.parole) ? c.parole.map(String) : [] }));
  // le spese che puntano a categorie sconosciute finiscono in "Altro"
  const tutteCat = new Set([...idCat, ...categorieNuove.map((c) => c.id)]);
  for (const s of nuove) if (!tutteCat.has(s.categoriaId)) s.categoriaId = 'altro';
  return { nuove, doppioni, scartate, categorieNuove, totaleNelFile: dati.spese.length, esportato: dati.esportato };
}

/** Fa scaricare un file al browser. */
export function scaricaFile(nome, contenuto, tipo) {
  const blob = new Blob([contenuto], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
