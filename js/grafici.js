// Grafici dell'andamento nel tempo (SVG, senza librerie). Calcoli puri + disegno.

import { euro } from './formato.js';

const NS = 'http://www.w3.org/2000/svg';
const INIZIALI_MESI = ['G', 'F', 'M', 'A', 'M', 'G', 'L', 'A', 'S', 'O', 'N', 'D'];
const NOMI_MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

function el(nome, attr = {}, testo) {
  const e = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v);
  if (testo !== undefined) e.textContent = testo;
  return e;
}

const pad = (n) => String(n).padStart(2, '0');
const prefissoMese = (anno, mese) => `${anno}-${pad(mese + 1)}`;

// ---------- calcoli ----------

/** Totale per ogni giorno del mese: [{giorno, cent}] */
export function totaliGiornalieri(spese, anno, mese) {
  const giorni = new Date(anno, mese + 1, 0).getDate();
  const tot = Array.from({ length: giorni }, (_, i) => ({ giorno: i + 1, cent: 0 }));
  const pref = prefissoMese(anno, mese);
  for (const s of spese) {
    if (s.data.startsWith(pref)) tot[Number(s.data.slice(8, 10)) - 1].cent += s.importoCent;
  }
  return tot;
}

/** Totale degli ultimi 12 mesi, fino al mese indicato compreso: [{anno, mese, cent}] */
export function totaliMensili(spese, anno, mese, quanti = 12) {
  const out = [];
  for (let i = quanti - 1; i >= 0; i--) {
    const d = new Date(anno, mese - i, 1);
    out.push({ anno: d.getFullYear(), mese: d.getMonth(), cent: 0 });
  }
  const indice = new Map(out.map((m, i) => [prefissoMese(m.anno, m.mese), i]));
  for (const s of spese) {
    const i = indice.get(s.data.slice(0, 7));
    if (i !== undefined) out[i].cent += s.importoCent;
  }
  return out;
}

/**
 * Confronto per categoria tra il mese indicato e quello prima.
 * Con `finoAlGiorno` (mese in corso) si confronta lo stesso periodo: dal giorno 1 a quel giorno in entrambi i mesi.
 */
export function confrontoCategorie(spese, anno, mese, finoAlGiorno = null) {
  const prec = new Date(anno, mese - 1, 1);
  const pA = prefissoMese(anno, mese);
  const pP = prefissoMese(prec.getFullYear(), prec.getMonth());
  const righe = new Map();
  for (const s of spese) {
    if (finoAlGiorno && Number(s.data.slice(8, 10)) > finoAlGiorno) continue;
    const chiave = s.data.startsWith(pA) ? 'ora' : s.data.startsWith(pP) ? 'prima' : null;
    if (!chiave) continue;
    if (!righe.has(s.categoriaId)) righe.set(s.categoriaId, { categoriaId: s.categoriaId, ora: 0, prima: 0 });
    righe.get(s.categoriaId)[chiave] += s.importoCent;
  }
  return [...righe.values()]
    .map((r) => ({ ...r, differenza: r.ora - r.prima, percentuale: r.prima ? ((r.ora - r.prima) / r.prima) * 100 : null }))
    .sort((a, b) => Math.abs(b.differenza) - Math.abs(a.differenza));
}

// ---------- disegno ----------

const L = 340; // larghezza del disegno
const H = 150; // altezza
const SOPRA = 22;
const SOTTO = 22;

function scala(max) {
  const area = H - SOPRA - SOTTO;
  return (cent) => (max ? (cent / max) * area : 0);
}

/** Barre giorno per giorno. `oggiGiorno` evidenzia il giorno corrente se il mese è quello in corso. */
export function graficoGiornaliero(dati, { anno, mese, oggiGiorno = null }) {
  const max = Math.max(0, ...dati.map((d) => d.cent));
  const h = scala(max);
  const passo = L / dati.length;
  const larg = Math.max(passo - 3, 2);
  const totale = dati.reduce((t, d) => t + d.cent, 0);
  const giorniConSpese = dati.filter((d) => d.cent > 0).length;
  const piuAlto = dati.reduce((a, b) => (b.cent > a.cent ? b : a), dati[0]);

  const svg = el('svg', { viewBox: `0 0 ${L} ${H}`, role: 'img', class: 'grafico' });
  svg.setAttribute('aria-label', totale
    ? `Spese giorno per giorno a ${NOMI_MESI[mese]}: ${giorniConSpese} giorni con spese, il più alto il ${piuAlto.giorno} con ${euro(piuAlto.cent)}.`
    : `Nessuna spesa a ${NOMI_MESI[mese]}.`);

  const base = H - SOTTO;
  svg.appendChild(el('line', { x1: 0, x2: L, y1: base, y2: base, class: 'asse' }));
  if (max) {
    svg.appendChild(el('line', { x1: 0, x2: L, y1: SOPRA, y2: SOPRA, class: 'griglia' }));
    svg.appendChild(el('text', { x: 0, y: SOPRA - 6, class: 'etichetta-asse' }, `max ${euro(max)}`));
  }
  dati.forEach((d, i) => {
    const x = i * passo + (passo - larg) / 2;
    const alto = Math.max(h(d.cent), d.cent ? 2 : 0);
    const classi = ['barra-g'];
    if (d.giorno === oggiGiorno) classi.push('oggi');
    if (d.cent && d.cent === max) classi.push('massimo');
    if (alto) {
      const r = el('rect', { x, y: base - alto, width: larg, height: alto, rx: Math.min(2, larg / 2), class: classi.join(' ') });
      r.appendChild(el('title', {}, `${d.giorno} ${NOMI_MESI[mese]}: ${euro(d.cent)}`));
      svg.appendChild(r);
    }
    if ([1, 5, 10, 15, 20, 25, dati.length].includes(d.giorno) || d.giorno === oggiGiorno) {
      svg.appendChild(el('text', { x: i * passo + passo / 2, y: H - 6, 'text-anchor': 'middle',
        class: 'etichetta-asse' + (d.giorno === oggiGiorno ? ' forte' : '') }, String(d.giorno)));
    }
  });
  return svg;
}

/** Barre mese per mese; l'ultimo (il mese selezionato) è evidenziato. */
export function graficoMensile(dati) {
  const max = Math.max(0, ...dati.map((d) => d.cent));
  const h = scala(max);
  const passo = L / dati.length;
  const larg = passo - 8;
  const base = H - SOTTO;
  const svg = el('svg', { viewBox: `0 0 ${L} ${H}`, role: 'img', class: 'grafico' });
  svg.setAttribute('aria-label', 'Totale mese per mese: '
    + dati.map((d) => `${NOMI_MESI[d.mese]} ${d.anno} ${euro(d.cent)}`).join(', ') + '.');

  svg.appendChild(el('line', { x1: 0, x2: L, y1: base, y2: base, class: 'asse' }));
  dati.forEach((d, i) => {
    const ultimo = i === dati.length - 1;
    const x = i * passo + 4;
    const alto = Math.max(h(d.cent), d.cent ? 2 : 0);
    if (alto) {
      const r = el('rect', { x, y: base - alto, width: larg, height: alto, rx: 4, class: 'barra-m' + (ultimo ? ' selezionato' : '') });
      r.appendChild(el('title', {}, `${NOMI_MESI[d.mese]} ${d.anno}: ${euro(d.cent)}`));
      svg.appendChild(r);
    }
    if (ultimo || (d.cent === max && max)) {
      // il valore sopra la barra del mese selezionato e del mese più alto
      const testo = euro(d.cent).replace(/,00(?=\s*€)/, '');
      const xt = Math.min(Math.max(x + larg / 2, 30), L - 30);
      svg.appendChild(el('text', { x: xt, y: base - alto - 6, 'text-anchor': 'middle', class: 'valore' + (ultimo ? ' forte' : '') }, testo));
    }
    svg.appendChild(el('text', { x: x + larg / 2, y: H - 6, 'text-anchor': 'middle', class: 'etichetta-asse' + (ultimo ? ' forte' : '') },
      INIZIALI_MESI[d.mese]));
  });
  return svg;
}
