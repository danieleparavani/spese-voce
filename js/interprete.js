// Interprete locale: da una frase scritta o dettata ricava importo, descrizione, categoria e data.
// Nessuna IA esterna. Regola fissa: se l'importo non c'è, resta null (mai inventarlo).

import { normalizza, parolaANumero } from './numeri-parole.js';
import { isoGiorno, aggiungiGiorni } from './formato.js';
import { ID_ALTRO } from './categorie.js';

const EURO = new Set(['€', 'euro', 'eur', 'euri']);
const CENTESIMI = new Set(['centesimi', 'centesimo', 'cent']);
const RIEMPITIVI = new Set(['ho', 'speso', 'spesi', 'pagato', 'pagati', 'pagata', 'per', 'di', 'da', 'e', 'a', 'al', 'con',
  'in', 'circa', 'euro', 'eur', '€', 'totale', 'oggi', 'sono', 'fanno', 'costo', 'costato', 'costata']);
const PUNTEGGIATURA = /^[\s.,;:!?"'«»()\[\]]+|[\s.,;:!?"'«»()\[\]]+$/g;
const RE_CIFRE = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?$/;

/** Riconosce "ieri", "l'altro ieri", "oggi"; restituisce quanti giorni fa e il testo senza quelle parole. */
function estraiGiorno(testo) {
  let giorniFa = 0;
  let t = testo;
  const altroIeri = /(^|\s)(l['’]\s*|l\s)?(altro\s*ieri|altroieri|avant['’]?\s*ieri|avantieri)(?=$|[\s.,;:!?])/i;
  if (altroIeri.test(t)) {
    giorniFa = 2;
    t = t.replace(altroIeri, ' ');
  } else if (/(^|\s)ieri(?=$|[\s.,;:!?])/i.test(t)) {
    giorniFa = 1;
    t = t.replace(/(^|\s)ieri(?=$|[\s.,;:!?])/i, ' ');
  }
  t = t.replace(/(^|\s)oggi(?=$|[\s.,;:!?])/i, ' ');
  return { giorniFa, testo: t };
}

/** Divide la frase in parole e assegna a ciascuna un tipo. */
function tokenizza(testo) {
  const grezzi = testo
    .replace(/€/g, ' € ')
    .replace(/(\d)(euro|eur)\b/gi, '$1 $2')
    .split(/\s+/)
    .map((p) => p.replace(PUNTEGGIATURA, ''))
    .filter(Boolean);

  return grezzi.map((orig) => {
    const n = normalizza(orig);
    if (EURO.has(n)) return { orig, tipo: 'euro' };
    if (CENTESIMI.has(n)) return { orig, tipo: 'cent' };
    if (n === 'e') return { orig, tipo: 'e' };
    if (n === 'mezzo') return { orig, tipo: 'mezzo' };
    if (n === 'mila') return { orig, tipo: 'mila' };
    const m = n.match(RE_CIFRE);
    if (m) {
      const intero = parseInt(m[1].replace(/\./g, ''), 10);
      const dec = m[2] ? parseInt((m[2] + '0').slice(0, 2), 10) : null;
      return { orig, tipo: 'cifre', intero, dec };
    }
    const v = parolaANumero(n);
    if (v !== null) return { orig, tipo: 'parola', intero: v, articolo: ['un', 'uno', 'una'].includes(n) };
    return { orig, tipo: 'testo' };
  });
}

function grandezza(v) {
  if (v >= 1000 && v % 1000 === 0) return 1000;
  if (v >= 100 && v % 100 === 0) return 100;
  if (v >= 20 && v % 10 === 0) return 10;
  return 1;
}

/** Numero in parole anche su più token: "cento venti", "mille e due", "due mila". */
function leggiGruppoParole(tok, i) {
  let val = tok[i].intero;
  let j = i + 1;
  for (;;) {
    const t = tok[j];
    if (!t) break;
    if (t.tipo === 'mila' && val > 1 && val < 1000) { val *= 1000; j++; continue; }
    if (t.tipo === 'parola' && !t.articolo) {
      const n = t.intero;
      if (n === 100 && val < 10) { val *= 100; j++; continue; }
      if (n === 1000 && val < 10) { val *= 1000; j++; continue; }
      if (grandezza(val) > 1 && n < grandezza(val)) { val += n; j++; continue; }
      break;
    }
    // "mille e due", "cento e cinquanta": la "e" unisce solo dopo centinaia/migliaia tonde
    if (t.tipo === 'e' && val >= 100 && val % 100 === 0) {
      const u = tok[j + 1];
      if (u && u.tipo === 'parola' && !u.articolo && u.intero < grandezza(val)
        && !(tok[j + 2] && tok[j + 2].tipo === 'cent')) {
        val += u.intero; j += 2; continue;
      }
    }
    break;
  }
  return { val, fine: j };
}

/** Prova a leggere un importo a partire dal token i. */
function leggiImporto(tok, i) {
  const t0 = tok[i];
  let inizio = i;
  let euro = false;
  let decimali = false;
  let cent;
  let k;
  let soloParole = t0.tipo === 'parola';

  if (t0.tipo === 'cifre') {
    cent = t0.intero * 100 + (t0.dec ?? 0);
    decimali = t0.dec !== null;
    k = i + 1;
  } else {
    const g = leggiGruppoParole(tok, i);
    cent = g.val * 100;
    k = g.fine;
  }
  const interoSenzaDecimali = !decimali;
  const valoreIntero = cent / 100;

  if (i > 0 && tok[i - 1].tipo === 'euro') { euro = true; inizio = i - 1; }

  // "50 centesimi"
  if (interoSenzaDecimali && tok[k] && tok[k].tipo === 'cent') {
    return { inizio, fine: k + 1, cent: valoreIntero, punteggio: 3, soloParole };
  }

  if (tok[k] && tok[k].tipo === 'euro') { euro = true; k++; }

  // parte dei centesimi: "e cinquanta", "e 50", "e mezzo", oppure "3 euro 50"
  if (interoSenzaDecimali) {
    let m = null;
    if (tok[k] && tok[k].tipo === 'e') m = k + 1;
    else if (euro && tok[k] && (tok[k].tipo === 'parola' || tok[k].tipo === 'cifre')) m = k;
    if (m !== null && tok[m]) {
      const u = tok[m];
      if (u.tipo === 'mezzo') {
        cent += 50; decimali = true; k = m + 1;
      } else if ((u.tipo === 'parola' && !u.articolo) || (u.tipo === 'cifre' && u.dec === null)) {
        const c = u.tipo === 'parola' ? leggiGruppoParole(tok, m) : { val: u.intero, fine: m + 1 };
        if (c.val < 100) {
          let fine = c.fine;
          let centesimi;
          if (tok[fine] && tok[fine].tipo === 'cent') { centesimi = c.val; fine++; }
          else centesimi = c.val < 10 && u.tipo === 'parola' ? c.val * 10 : c.val;
          if (u.tipo === 'cifre' && String(u.orig).length === 1 && !(tok[c.fine] && tok[c.fine].tipo === 'cent')) centesimi = c.val * 10;
          cent += centesimi; decimali = true; k = fine;
        }
      }
    }
  }
  if (!euro && tok[k] && tok[k].tipo === 'euro') { euro = true; k++; }

  let punteggio;
  if (euro || decimali) punteggio = 3;
  else if (k === tok.length) punteggio = 2;
  else if (!soloParole) punteggio = 1;
  else punteggio = 0;

  // "un caffè": l'articolo da solo non è un importo
  if (soloParole && t0.articolo && !euro && !decimali && k === i + 1) punteggio = 0;
  if (cent <= 0) punteggio = 0;

  return { inizio, fine: k, cent, punteggio, soloParole };
}

function pulisciDescrizione(parole) {
  const p = [...parole];
  while (p.length && RIEMPITIVI.has(normalizza(p[0]))) p.shift();
  while (p.length && RIEMPITIVI.has(normalizza(p[p.length - 1]))) p.pop();
  // "ho speso" in mezzo alla frase
  const t = p.join(' ').replace(/\bho (speso|pagato)\b/gi, '').replace(/\s+/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/** Trova la categoria per parole chiave. La parola chiave più lunga vince. */
export function trovaCategoria(testo, categorie) {
  const parole = normalizza(testo).replace(/['’]/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  const frase = ' ' + parole.join(' ') + ' ';
  let migliore = null;
  let lunghezza = 0;
  for (const cat of categorie) {
    for (const kwGrezza of cat.parole || []) {
      const kw = normalizza(kwGrezza).trim();
      if (!kw) continue;
      let trovata = false;
      if (kw.includes(' ')) trovata = frase.includes(' ' + kw + ' ');
      else trovata = parole.some((w) => w === kw || (kw.length >= 5 && w.startsWith(kw)));
      if (trovata && kw.length > lunghezza) { migliore = cat.id; lunghezza = kw.length; }
    }
  }
  return migliore;
}

/**
 * @param {string} frase
 * @param {{categorie: Array, oggi?: Date}} opzioni
 * @returns {{importoCent: number|null, descrizione: string, categoriaId: string, categoriaTrovata: boolean, data: string}}
 */
export function interpreta(frase, { categorie, oggi = new Date() }) {
  const { giorniFa, testo } = estraiGiorno(String(frase || ''));
  const tok = tokenizza(testo);

  const candidati = [];
  for (let i = 0; i < tok.length; i++) {
    if (tok[i].tipo !== 'cifre' && tok[i].tipo !== 'parola') continue;
    const c = leggiImporto(tok, i);
    candidati.push(c);
    if (c.punteggio > 0) i = c.fine - 1;
  }
  let scelto = null;
  for (const c of candidati) {
    if (c.punteggio > 0 && (!scelto || c.punteggio >= scelto.punteggio)) scelto = c;
  }

  const resto = tok
    .filter((_, idx) => !scelto || idx < scelto.inizio || idx >= scelto.fine)
    .map((t) => t.orig);
  const descrizione = pulisciDescrizione(resto);
  const trovata = trovaCategoria(descrizione || testo, categorie);

  return {
    importoCent: scelto ? scelto.cent : null,
    descrizione,
    categoriaId: trovata || ID_ALTRO,
    categoriaTrovata: Boolean(trovata),
    data: isoGiorno(aggiungiGiorni(oggi, -giorniFa)),
  };
}
