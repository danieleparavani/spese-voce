// Interprete degli scontrini: dal testo letto nella foto ricava totale, negozio, data e categoria.
// Funzioni pure, testate. Regola fissa: il totale si prende solo da una riga che lo dichiara, mai indovinato.

import { trovaCategoria } from './interprete.js';
import { normalizza } from './numeri-parole.js';
import { isoGiorno } from './formato.js';
import { ID_ALTRO } from './categorie.js';

/** Corregge le lettere scambiate per cifre, solo dentro gruppi che sono già quasi numeri ("1O,5O" → "10,50"). */
function sistemaCifre(riga) {
  return riga
    .replace(/(^|[\s€*])([\dOoIl|SB]+(?:\s?[.,]\s?[\dOoIl|SB]+)+)(?=$|[\s€*A-Z])/g, (tutto, prima, n) => (/\d/.test(n)
      ? prima + n.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/B/g, '8')
      : tutto))
    .replace(/(\d)\s?([.,])\s?(\d{2})(?!\d)/g, '$1$2$3');
}

/** Importi con due decimali presenti nella riga, in centesimi. Esclude percentuali, date e quantità. */
export function importiNellaRiga(riga) {
  const out = [];
  const re = /(?<![\d.,/:-])(-\s?)?(\d{1,3}(?:[.\s]\d{3})+|\d{1,6})[.,](\d{2})(?![\d/:%]|[.,]\d|\s?%)/g;
  for (const m of sistemaCifre(riga).matchAll(re)) {
    if (m[1]) continue; // sconti e storni
    out.push(parseInt(m[2].replace(/[.\s]/g, ''), 10) * 100 + parseInt(m[3], 10));
  }
  return out;
}

// parola "totale" anche con errori di lettura tipici (T0TALE, TOTAIE)
const TOTALE = /\bt[o0]ta[l1i|]e\b|\bt[o0]t\b/;
const NON_TOTALE = /sub\s*-?t[o0]t|\biva\b|impost|impon|sconto|risparmi|punti|pezzi|articoli|\bart\b|\bpz\b|parzial|resto|contant|buon[io]|residuo|saldo/;

/** Quanto la riga è affidabile come totale: 3 = totale complessivo, 2 = totale, 1 = importo pagato, 0 = no. */
function livelloTotale(riga) {
  const r = normalizza(riga);
  if (/compl\w*s+iv/.test(r) && !/\biva\b/.test(r)) return 3;
  if (NON_TOTALE.test(r)) return 0;
  if (TOTALE.test(r)) return 2;
  if (/importo|pagamento\s+elettr|pagato|bancomat|carta di (credito|debito)/.test(r)) return 1;
  return 0;
}

function trovaTotale(righe) {
  const trovati = [];
  righe.forEach((riga, i) => {
    const livello = livelloTotale(riga);
    if (!livello) return;
    let importi = importiNellaRiga(riga);
    // a volte la cifra finisce da sola sulla riga dopo
    if (!importi.length && righe[i + 1] && !/[a-z]{4,}/i.test(righe[i + 1])) importi = importiNellaRiga(righe[i + 1]);
    const cent = importi.at(-1);
    if (cent > 0) trovati.push({ livello, cent, indice: i });
  });
  if (!trovati.length) return { cent: null, incerto: false, indice: -1 };
  const massimo = Math.max(...trovati.map((t) => t.livello));
  const migliori = trovati.filter((t) => t.livello === massimo);
  const scelto = migliori.at(-1);
  // da controllare se si legge solo il pagamento, o se le righe non dicono la stessa cifra
  const incerto = massimo === 1 || trovati.some((t) => t.cent !== scelto.cent);
  return { cent: scelto.cent, incerto, indice: Math.min(...migliori.map((t) => t.indice)) };
}

function trovaData(righe, oggi) {
  const limite = new Date(oggi.getFullYear() - 2, oggi.getMonth(), oggi.getDate());
  let migliore = null;
  for (const riga of righe) {
    if (/scad|valid|entro|fino al/i.test(riga)) continue;
    for (const m of riga.matchAll(/(?<!\d)(\d{1,2})\s?([-/.])\s?(\d{1,2})\s?\2\s?(20\d{2}|\d{2})(?!\d)/g)) {
      const [g, me, a] = [Number(m[1]), Number(m[3]), Number(m[4].length === 2 ? '20' + m[4] : m[4])];
      const d = new Date(a, me - 1, g);
      if (d.getDate() !== g || d.getMonth() !== me - 1 || d > oggi || d < limite) continue;
      const punti = /\b\d{1,2}[:.]\d{2}\b/.test(riga.replace(m[0], ' ')) ? 2 : 1; // la data di emissione ha accanto l'ora
      if (!migliore || punti > migliore.punti) migliore = { punti, iso: isoGiorno(d) };
    }
  }
  return migliore ? migliore.iso : null;
}

const NON_NEGOZIO = /\b(via|viale|piazza|p\.?zza|corso|c\.?so|largo|strada|localita|tel|telefono|fax|cap|www|http|email|p\.?\s?iva|partita|c\.?f|cod|documento|commerciale|vendita|prestazione|descrizione|prezzo|iva|euro|scontrino|ricevuta|fiscale|benvenut\w*|grazie|cassa|operatore|copia|cliente)\b|@|\d{5}/;

function trovaNegozio(righe) {
  for (const riga of righe.slice(0, 8)) {
    if (importiNellaRiga(riga).length) break;
    const pulita = riga.replace(/[^\p{L}\d&'’. -]/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s.'’-]+|[\s.'’-]+$/g, '');
    const lettere = (pulita.match(/\p{L}/gu) || []).length;
    if (lettere < 3 || lettere / pulita.replace(/\s/g, '').length < 0.6) continue;
    if (!/\p{L}{3,}/u.test(pulita) || NON_NEGOZIO.test(normalizza(pulita))) continue;
    const nome = pulita.replace(/\s+(s\.?r\.?l\.?s?|s\.?p\.?a|s\.?n\.?c|s\.?a\.?s)\.?$/i, '').slice(0, 40).trim();
    return nome === nome.toUpperCase()
      ? nome.toLowerCase().replace(/(^|[\s'’.-])(\p{L})/gu, (_, p, l) => p + l.toUpperCase())
      : nome;
  }
  return '';
}

function categoriaScontrino(righe, negozio, indiceTotale, categorie) {
  // prima il nome e l'intestazione, poi i prodotti: vince la categoria con più righe
  const dalNome = trovaCategoria(negozio, categorie);
  if (dalNome) return dalNome;
  const voti = new Map();
  righe.slice(0, indiceTotale >= 0 ? indiceTotale : righe.length).forEach((riga) => {
    if (!importiNellaRiga(riga).length) return;
    const c = trovaCategoria(riga, categorie);
    if (c) voti.set(c, (voti.get(c) || 0) + 1);
  });
  return [...voti].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/**
 * @param {string} testo testo letto dalla foto
 * @param {{categorie: Array, oggi?: Date}} opzioni
 */
export function interpretaScontrino(testo, { categorie, oggi = new Date() }) {
  const righe = String(testo || '').split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const totale = trovaTotale(righe);
  const descrizione = trovaNegozio(righe);
  const data = trovaData(righe, oggi);
  const categoria = categoriaScontrino(righe, descrizione, totale.indice, categorie);
  return {
    importoCent: totale.cent,
    importoIncerto: totale.incerto,
    descrizione,
    categoriaId: categoria || ID_ALTRO,
    categoriaTrovata: Boolean(categoria),
    data: data || isoGiorno(oggi),
    dataTrovata: Boolean(data),
  };
}
